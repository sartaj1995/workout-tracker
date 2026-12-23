import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cloneSet, emptySet, isLogged, isTouched, isoDay, score, timeOnDay, topScore } from './calc'
import { currentPlace, defsAcross, patchPlace, placeIdOf } from './places'
import { pickKey, resolveDay } from './plan'
import { StoreCtx, type Store } from './store'
import { loadState, rebuildPlace, saveState, startingSeeds } from './storage'
import type { AppState, ExerciseDef, Place, Session, WorkSet } from './types'

const uid = () => Math.random().toString(36).slice(2, 10)

/**
 * A fresh, empty set list shaped like last time's: same number of sets and the
 * same drop-set structure. Last time's numbers show as ghost placeholders, so
 * checking a set off without typing logs exactly what you did before.
 */
function startingSets(place: Place, def: ExerciseDef): WorkSet[] {
  const seed = place.seeds[def.id]
  const count = seed?.length || def.targetSets
  return Array.from({ length: count }, (_, i) => ({
    ...emptySet(),
    drops: (seed?.[i]?.drops ?? []).map(() => ({ weight: null, reps: null })),
  }))
}

/**
 * Newest first.
 *
 * Not cosmetic. Home reads "last trained" with `sessions.find(s => s.day === d)`
 * and the rotation ranks days by it, so a session whose date moved has to be
 * re-sorted or the home screen quietly reports the wrong thing.
 */
const byNewest = (list: Session[]): Session[] =>
  [...list].sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt))

/**
 * Point each named exercise's prefill at the newest session that still holds
 * it, at one place.
 *
 * A seed is only ever "whatever the latest session here said", so correcting a
 * saved number has to move it — otherwise next week's ghosts still show the
 * mistake, and accepting them writes it straight back in. Limited to the
 * exercises an edit could have touched.
 *
 * Other places never answer for this one. A dumbbell you press at one gym may
 * not exist on the next one's rack.
 */
function reseed(state: AppState, ids: string[], placeId: string): AppState {
  const newestFirst = byNewest(state.sessions.filter((s) => placeIdOf(s) === placeId))

  return patchPlace(state, placeId, (place) => {
    const seeds = { ...place.seeds }
    let fromNotes: Record<string, WorkSet[]> | null = null

    for (const id of new Set(ids)) {
      const entry = newestFirst
        .find((s) => s.entries.some((e) => e.exerciseId === id))
        ?.entries.find((e) => e.exerciseId === id)
      if (entry) {
        seeds[id] = entry.sets.map(cloneSet)
        continue
      }
      // Nothing left in history for it. Fall back to the starting numbers in
      // the notes, so deleting a workout logged by mistake genuinely undoes it
      // rather than leaving its numbers behind as next session's ghosts.
      fromNotes ??= startingSeeds(place)
      if (fromNotes[id]) seeds[id] = fromNotes[id]
      else delete seeds[id]
    }
    return { ...place, seeds }
  })
}

const idsIn = (session: Session) => session.entries.map((e) => e.exerciseId)

/**
 * Put a place's edited notes into force.
 *
 * Everything on it is re-seeded, so a starting number you correct before ever
 * training there shows up. It would otherwise lose to the one it replaced.
 */
function adoptNotes(state: AppState, id: string, patch: Partial<Place>): AppState {
  const next = patchPlace(state, id, (p) => rebuildPlace({ ...p, ...patch }, state.places))
  const place = next.places.find((p) => p.id === id)
  return place ? reseed(next, place.catalog.map((d) => d.id), id) : next
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(loadState)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    saveState(state)
  }, [state])

  const store = useMemo<Store>(() => {
    const update = (fn: (s: AppState) => AppState) => setState(fn)

    const inActive = (exerciseId: string, fn: (sets: WorkSet[]) => WorkSet[]) =>
      update((s) => {
        if (!s.active) return s
        return {
          ...s,
          active: {
            ...s.active,
            entries: s.active.entries.map((e) =>
              e.exerciseId === exerciseId ? { ...e, sets: fn(e.sets) } : e,
            ),
          },
        }
      })

    const place = currentPlace(state)
    const defs = defsAcross(state.places, place)

    return {
      state,
      place,
      defs,
      update,

      startSession: (day) =>
        update((s) => {
          const here = currentPlace(s)
          const entries = resolveDay(here, day, false).map((def) => ({
            exerciseId: def.id,
            sets: startingSets(here, def),
          }))
          const session: Session = {
            id: uid(),
            day,
            placeId: here.id,
            startedAt: Date.now(),
            entries,
          }
          return { ...s, active: session }
        }),

      discardSession: () => update((s) => ({ ...s, active: null })),

      /**
       * `day` reconstructs a workout you did but didn't log — you tap it in
       * from memory now and say which day it was.
       *
       * A reconstructed one keeps no duration. The minutes it took to type in
       * aren't the minutes it took to do, and "Duration 2:14" against a real
       * session is worse than admitting the time is unknown.
       */
      finishSession: (note, day) =>
        update((s) => {
          if (!s.active) return s
          const entries = s.active.entries
            .map((e) => ({ ...e, sets: e.sets.filter((set) => isLogged(set, defs[e.exerciseId])) }))
            .filter((e) => e.sets.length > 0)
          if (entries.length === 0) return { ...s, active: null }

          const backdated = day !== undefined && day !== isoDay(Date.now())
          const done: Session = {
            ...s.active,
            entries,
            startedAt: day ? timeOnDay(day) : s.active.startedAt,
            finishedAt: backdated ? undefined : Date.now(),
            note: note?.trim() || undefined,
          }
          // Through reseed rather than straight assignment: a session logged
          // for last Tuesday must not become the prefill when this Friday's is
          // already on record.
          const sessions = byNewest([done, ...s.sessions])
          return reseed({ ...s, active: null, sessions }, idsIn(done), placeIdOf(done))
        }),

      /**
       * Commit an edited copy of a saved workout.
       *
       * Takes the whole session rather than a patch per field: the editor
       * works on a draft, so Cancel is simply not calling this, and one
       * cleaning pass covers however much was changed. Sets left without a
       * number are dropped exactly as they are when a workout is first saved,
       * and a session emptied of everything is a session being deleted.
       */
      saveSession: (edited) =>
        update((s) => {
          const before = s.sessions.find((x) => x.id === edited.id)
          if (!before) return s
          const entries = edited.entries
            .map((e) => ({ ...e, sets: e.sets.filter((set) => isLogged(set, defs[e.exerciseId])) }))
            .filter((e) => e.sets.length > 0)
          const touched = [...idsIn(before), ...entries.map((e) => e.exerciseId)]
          const sessions = byNewest(
            entries.length === 0
              ? s.sessions.filter((x) => x.id !== edited.id)
              : s.sessions.map((x) => (x.id === edited.id ? { ...edited, entries } : x)),
          )
          // Moving a workout between places changes "last time" at both ends.
          return [...new Set([placeIdOf(before), placeIdOf(edited)])].reduce(
            (acc, id) => reseed(acc, touched, id),
            { ...s, sessions },
          )
        }),

      /**
       * Put a deleted workout back exactly as it was.
       *
       * The inverse of deleteSession, down to running the same reseed: a
       * delete can move a prefill (the newest session holding an exercise may
       * have been the one that went), so putting the session back has to move
       * it again. Restoring the row without that would leave the workout
       * visible in History and the ghosts on the next session still wrong.
       */
      restoreSession: (session) =>
        update((s) => {
          if (s.sessions.some((x) => x.id === session.id)) return s
          const sessions = byNewest([session, ...s.sessions])
          return reseed({ ...s, sessions }, idsIn(session), placeIdOf(session))
        }),

      deleteSession: (id) =>
        update((s) => {
          const gone = s.sessions.find((x) => x.id === id)
          if (!gone) return s
          const sessions = s.sessions.filter((x) => x.id !== id)
          return reseed({ ...s, sessions }, idsIn(gone), placeIdOf(gone))
        }),

      patchSet: (exerciseId, index, patch) =>
        inActive(exerciseId, (sets) => sets.map((s, i) => (i === index ? { ...s, ...patch } : s))),

      addSet: (exerciseId) => inActive(exerciseId, (sets) => [...sets, emptySet()]),

      removeSet: (exerciseId, index) => inActive(exerciseId, (sets) => sets.filter((_, i) => i !== index)),

      addDrop: (exerciseId, index) =>
        inActive(exerciseId, (sets) =>
          sets.map((s, i) => {
            if (i !== index) return s
            const last = s.drops[s.drops.length - 1]
            const from = last ?? { weight: s.weight, reps: s.reps }
            return { ...s, drops: [...s.drops, { weight: from.weight, reps: null }] }
          }),
        ),

      patchDrop: (exerciseId, index, di, patch) =>
        inActive(exerciseId, (sets) =>
          sets.map((s, i) =>
            i === index ? { ...s, drops: s.drops.map((d, j) => (j === di ? { ...d, ...patch } : d)) } : s,
          ),
        ),

      removeDrop: (exerciseId, index, di) =>
        inActive(exerciseId, (sets) =>
          sets.map((s, i) => (i === index ? { ...s, drops: s.drops.filter((_, j) => j !== di) } : s)),
        ),

      /**
       * Take up one side of an OR pair.
       *
       * If the side currently on the card is untouched, this is a plain swap.
       * If it already has work in it, the new one is added *alongside* rather
       * than over the top: throwing away logged sets to look at the
       * alternative is never what was meant, and doing both halves of a pair
       * in one session is a perfectly ordinary thing to want.
       */
      pickChoice: (day, choiceId, newId) =>
        update((s) => {
          const next = patchPlace(s, currentPlace(s).id, (p) => ({
            ...p,
            choicePicks: { ...p.choicePicks, [pickKey(day, choiceId)]: newId },
          }))
          const here = currentPlace(next)
          // Only touch the running session if the pick was made on its own day.
          if (!s.active || s.active.day !== day) return next
          const def = here.catalog.find((d) => d.id === newId)
          if (!def) return next

          const entries = s.active.entries
          if (entries.some((e) => e.exerciseId === newId)) return next

          const members = new Set(
            here.catalog.filter((d) => d.choiceId === choiceId).map((d) => d.id),
          )
          const at = entries.findIndex((e) => members.has(e.exerciseId))
          if (at === -1) return next

          const entry = { exerciseId: newId, sets: startingSets(here, def) }
          const replace = !isTouched(entries[at].sets)
          const nextEntries = [...entries]
          nextEntries.splice(at + (replace ? 0 : 1), replace ? 1 : 0, entry)
          return { ...next, active: { ...s.active, entries: nextEntries } }
        }),

      addExercise: (exerciseId) =>
        update((s) => {
          if (!s.active || s.active.entries.some((e) => e.exerciseId === exerciseId)) return s
          const here = currentPlace(s)
          const def = here.catalog.find((d) => d.id === exerciseId)
          if (!def) return s
          const entry = { exerciseId, sets: startingSets(here, def) }

          // Put a skipped exercise back where the plan had it; extras go last.
          const plan = resolveDay(here, s.active.day, false).map((d) => d.id)
          const rank = plan.indexOf(exerciseId)
          const entries = [...s.active.entries]
          if (rank !== -1) {
            const at = entries.findIndex((e) => {
              const r = plan.indexOf(e.exerciseId)
              return r === -1 || r > rank
            })
            entries.splice(at === -1 ? entries.length : at, 0, entry)
          } else {
            entries.push(entry)
          }
          return { ...s, active: { ...s.active, entries } }
        }),

      removeExercise: (exerciseId) =>
        update((s) =>
          s.active
            ? {
                ...s,
                active: { ...s.active, entries: s.active.entries.filter((e) => e.exerciseId !== exerciseId) },
              }
            : s,
        ),

      addActivity: (name, at, minutes) =>
        update((s) => ({
          ...s,
          activities: [{ id: uid(), name, at, minutes }, ...s.activities].sort(
            (a, b) => b.at - a.at,
          ),
        })),

      updateActivity: (id, patch) =>
        update((s) => ({
          ...s,
          // Re-sorted because the day is one of the things you can correct, and
          // newest-first is the order addActivity establishes.
          activities: s.activities
            .map((a) => (a.id === id ? { ...a, ...patch } : a))
            .sort((a, b) => b.at - a.at),
        })),

      /** The inverse of removeActivity, down to keeping the id. */
      restoreActivity: (activity) =>
        update((s) =>
          s.activities.some((a) => a.id === activity.id)
            ? s
            : { ...s, activities: [activity, ...s.activities].sort((a, b) => b.at - a.at) },
        ),

      removeActivity: (id) =>
        update((s) => ({ ...s, activities: s.activities.filter((a) => a.id !== id) })),

      // Only here, even for a shared exercise: it's the seat height and the
      // pin position, and those are the room's.
      setNote: (exerciseId, note) =>
        update((s) =>
          patchPlace(s, currentPlace(s).id, (p) => ({
            ...p,
            catalog: p.catalog.map((d) =>
              d.id === exerciseId ? { ...d, note: note.trim() || undefined } : d,
            ),
          })),
        ),

      // Everywhere at once. The same exercise can't count double in one city
      // and single in another, or its workload would change with the flight.
      setPerSide: (exerciseId, on) =>
        update((s) => ({
          ...s,
          places: s.places.map((p) => ({
            ...p,
            catalog: p.catalog.map((d) => (d.id === exerciseId ? { ...d, perSide: on } : d)),
          })),
        })),

      setPrefs: (patch) => update((s) => ({ ...s, prefs: { ...s.prefs, ...patch } })),

      setGear: (patch) =>
        update((s) =>
          patchPlace(s, currentPlace(s).id, (p) => ({ ...p, gear: { ...p.gear, ...patch } })),
        ),

      /**
       * Go and train somewhere else.
       *
       * A running workout belongs to the place it was started at, so it can't
       * come along. The switcher asks before calling this with one open.
       */
      switchPlace: (id) =>
        update((s) =>
          s.placeId === id || !s.places.some((p) => p.id === id)
            ? s
            : { ...s, placeId: id, active: null },
        ),

      /** Adding a place takes you there, unless a workout is open where you are. */
      addPlace: (place, text, renames) =>
        update((s) => {
          const added = adoptNotes({ ...s, places: [...s.places, place] }, place.id, {
            notes: text,
            renames,
          })
          return s.active ? added : { ...added, placeId: place.id }
        }),

      renamePlace: (id, name) => update((s) => patchPlace(s, id, (p) => ({ ...p, name }))),

      setPlaceArchived: (id, archived) =>
        update((s) => (s.placeId === id ? s : patchPlace(s, id, (p) => ({ ...p, archived })))),

      removePlace: (id) =>
        update((s) =>
          s.placeId === id ? s : { ...s, places: s.places.filter((p) => p.id !== id) },
        ),

      reloadNotes: () => update((s) => adoptNotes(s, currentPlace(s).id, {})),

      /**
       * Take on an edited copy of the notes.
       *
       * `renames` carries the answers to "is this the same exercise under a
       * new name?", which is the only part of an edit that can't be undone by
       * editing again — everything else is recoverable, but history left
       * behind on an id you can no longer see is not.
       */
      saveNotes: (text, renames) =>
        update((s) => {
          const here = currentPlace(s)
          return adoptNotes(s, here.id, {
            notes: text,
            renames: { ...(here.renames ?? {}), ...renames },
          })
        }),

      /** Back to the notes shipped in the build, keeping everything logged. */
      resetNotes: () => update((s) => adoptNotes(s, currentPlace(s).id, { notes: undefined })),

      replaceState: (next) => setState(next),

      bestEver: (exerciseId) => {
        const def = defs[exerciseId]
        if (!def) return 0
        let best = 0
        for (const s of state.sessions) {
          const entry = s.entries.find((e) => e.exerciseId === exerciseId)
          if (entry) best = Math.max(best, topScore(entry.sets, def))
        }
        return best
      },

      historyFor: (exerciseId, placeId) => {
        const def = defs[exerciseId]
        if (!def) return []
        return state.sessions
          .filter((s) => placeId === undefined || placeIdOf(s) === placeId)
          .filter((s) => s.entries.some((e) => e.exerciseId === exerciseId))
          .map((s) => {
            const entry = s.entries.find((e) => e.exerciseId === exerciseId)
            const sets = entry ? entry.sets : []
            return {
              at: s.finishedAt ?? s.startedAt,
              top: Math.max(...sets.map((x) => score(x, def)), 0),
              sets,
              note: s.note,
              placeId: placeIdOf(s),
            }
          })
          .sort((a, b) => a.at - b.at)
      },
    }
  }, [state])

  return <StoreCtx.Provider value={store}>{children}</StoreCtx.Provider>
}
