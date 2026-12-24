import { parseNotes } from '../data/parse'
import { daysAt, nameKey, placeIdOf, scopeOf, sharesByDefault } from './places'
import { resolveDay } from './plan'
import type { AppState, ExerciseDef, Place } from './types'

export interface RemovedExercise {
  def: ExerciseDef
  /** How many saved workouts reference it — what's at stake if it's wrong. */
  sessions: number
}

/** An exercise at some other place that an added one might really be. */
export interface Match {
  def: ExerciseDef
  /** The same exercise as each of those places describes it, `def` included. */
  versions: ExerciseDef[]
  /** Names of the places that have it. */
  at: string[]
  /** 0 to 1, by the words in the names. */
  score: number
}

export interface NotesChange {
  /** Exercises the app has never seen before under this id. */
  added: ExerciseDef[]
  removed: RemovedExercise[]
  warnings: string[]
  /** For each added exercise, what it could share a history with, closest first. */
  elsewhere: Record<string, Match[]>
  /**
   * Best guess at what each added exercise already is: a rename of one that
   * was removed, or one you track under the same name somewhere else.
   */
  suggested: Record<string, string>
  /**
   * Exercises per day after the edit, counted the way the rest of the app
   * counts them — OR groups collapsed to the one you'd actually do — so this
   * can be checked against the home screen at a glance.
   */
  counts: { day: string; label: string; core: number; extra: number }[]
}

/** Alike enough to be worth a question. */
export const CLOSE = 0.4

/**
 * How alike two names are, by the words they share.
 *
 * Rough on purpose. It only decides what to *pre-select* on a screen that then
 * asks you to confirm, so a near miss costs a tap and a wrong confident answer
 * would cost a history.
 */
function similarity(a: string, b: string): number {
  const A = new Set(nameKey(a).split('-').filter(Boolean))
  const B = new Set(nameKey(b).split('-').filter(Boolean))
  if (A.size === 0 || B.size === 0) return 0
  const shared = [...A].filter((x) => B.has(x)).length
  return shared / Math.max(A.size, B.size)
}

/**
 * What saving these notes would do, worked out before anything is written.
 *
 * The point of the whole exercise is the rename case. Ids are slugs of names,
 * so tidying "Chest sup row" into "Chest supported row" reads to the app as
 * one exercise disappearing and an unrelated one arriving — the history, the
 * chart, the best and the stall count all stay behind on a name you can no
 * longer see. Anything that both appears and disappears in the same edit is
 * therefore worth asking about rather than assuming.
 */
export function planNotesChange(state: AppState, place: Place, text: string): NotesChange {
  const { defs, dayPlan, dayNames, warnings } = parseNotes(text, place.renames ?? {}, scopeOf(place.id))
  const known = new Set(place.catalog.map((d) => d.id))
  const live = place.catalog.filter((d) => !d.retired)
  const here = state.sessions.filter((s) => placeIdOf(s) === place.id)

  // Coming back after being retired isn't an arrival — the history is still
  // attached to that id, and merging simply un-retires it.
  const added = defs.filter((d) => !known.has(d.id))
  const removed: RemovedExercise[] = live
    .filter((d) => !defs.some((n) => n.id === d.id))
    .map((def) => ({
      def,
      sessions: here.filter((s) => s.entries.some((e) => e.exerciseId === def.id)).length,
    }))

  const suggested: Record<string, string> = {}
  for (const a of added) {
    let bestId = ''
    let bestScore = 0
    for (const r of removed) {
      const score = similarity(a.name, r.def.name)
      if (score > bestScore) {
        bestScore = score
        bestId = r.def.id
      }
    }
    if (bestScore >= CLOSE) suggested[a.id] = bestId
  }

  const others = elsewhereFrom(state, place, new Set([...known, ...defs.map((d) => d.id)]))
  const elsewhere: Record<string, Match[]> = {}
  for (const a of added) {
    elsewhere[a.id] = others
      // Numbers measured differently can't sit on one chart, whatever the name.
      .filter((o) => o.def.metric === a.metric && o.def.unit === a.unit)
      .map((o) => ({ ...o, score: Math.max(...o.versions.map((v) => similarity(a.name, v.name))) }))
      .sort((x, y) => y.score - x.score)

    // Only ever an exact namesake. A near miss is worth offering, but not worth
    // assuming: sharing by mistake mixes two histories that can't be unmixed.
    const twin = elsewhere[a.id].find((m) =>
      m.versions.some((v) => similarity(a.name, v.name) === 1 && sharesByDefault(a, v)),
    )
    if (twin && !suggested[a.id]) suggested[a.id] = twin.def.id
  }

  // Picks are empty because the notes decide which side of a pair leads until
  // you swap one in the app.
  const planned = { dayPlan, catalog: defs, choicePicks: {} }
  const counts = daysAt(planned).map((d) => ({
    day: d.id,
    label: dayNames[d.id] ?? d.label,
    core: resolveDay(planned, d.id, false).length,
    extra: resolveDay(planned, d.id, true).length,
  }))

  return { added, removed, warnings, elsewhere, suggested, counts }
}

/** Exercises at other places that aren't already on this one's list. */
function elsewhereFrom(state: AppState, place: Place, mine: Set<string>): Omit<Match, 'score'>[] {
  const found = new Map<string, Omit<Match, 'score'>>()
  for (const p of state.places) {
    if (p.id === place.id) continue
    for (const def of p.catalog) {
      if (mine.has(def.id)) continue
      const seen = found.get(def.id)
      if (seen) {
        seen.at.push(p.name)
        seen.versions.push(def)
      } else found.set(def.id, { def, versions: [def], at: [p.name] })
    }
  }
  return [...found.values()]
}
