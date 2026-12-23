import { DAYS, slugify } from '../data/parse'
import { usesDumbbells } from './calc'
import type { AppState, DayId, ExerciseDef, LoggedExercise, Place, Session } from './types'

/**
 * The place that existed before there were several.
 *
 * Its exercise ids carry no prefix and its sessions no `placeId`, so nothing
 * saved before places existed had to be rewritten to belong to it.
 */
export const MAIN = 'main'

export const placeIdOf = (session: Session): string => session.placeId ?? MAIN

/** What goes in front of an exercise id minted at this place. */
export const scopeOf = (placeId: string): string => (placeId === MAIN ? '' : `${placeId}:`)

export const currentPlace = (state: AppState): Place =>
  state.places.find((p) => p.id === state.placeId) ?? state.places[0]

/** Where a workout happened, if that place is still around. */
export const placeOf = (state: AppState, session: Session): Place | undefined =>
  state.places.find((p) => p.id === placeIdOf(session))

/** What a day is called at a place: its own name for it, or the usual one. */
export const dayLabel = (place: Place | undefined, day: DayId): string =>
  place?.dayNames?.[day] ?? DAYS.find((d) => d.id === day)?.label ?? day

/** Every day, with the ones this place's notes list first and in that order. */
export function daysAt(place: Pick<Place, 'dayPlan'>): typeof DAYS {
  const listed = Object.keys(place.dayPlan)
  const rank = (id: DayId) => (id in place.dayPlan ? listed.indexOf(id) : DAYS.length)
  return [...DAYS].sort((a, b) => rank(a.id) - rank(b.id))
}

/**
 * A name boiled down for comparing, ignoring plurals and word order, so
 * "Triceps (cable) pushdown" finds "Tricep pushdown (cable)".
 *
 * Only ever for spotting a likely match. Ids still come from `slugify`, which
 * everything already saved was filed under.
 */
export const nameKey = (name: string): string =>
  slugify(name)
    .split('-')
    .map((word) => word.replace(/([^s])s$/, '$1'))
    .sort()
    .join('-')

export function patchPlace(state: AppState, id: string, fn: (place: Place) => Place): AppState {
  return { ...state, places: state.places.map((p) => (p.id === id ? fn(p) : p)) }
}

/**
 * Every exercise anywhere, by id.
 *
 * History needs this rather than one place's list: last month's workouts still
 * have to render after you've moved on. An exercise shared between places is
 * described the way `first` has it, since that's where you are.
 */
export function defsAcross(places: Place[], first: Place): Record<string, ExerciseDef> {
  return Object.fromEntries(
    [...places.filter((p) => p.id !== first.id), first].flatMap((p) =>
      p.catalog.map((d) => [d.id, d] as const),
    ),
  )
}

/**
 * Whether two exercises with the same name can be assumed to be the same lift.
 *
 * Shared means one history, one chart and one best across both places, which
 * is right when the weight means the same thing in each: a dumbbell, or you.
 * Both have to be, because a name alone doesn't say. "Rear delt fly" can be
 * dumbbells in one gym and a machine in the next.
 *
 * This only decides what is pre-selected. The review screen shows every match
 * before anything is saved.
 */
export function sharesByDefault(a: ExerciseDef, b: ExerciseDef): boolean {
  const travels = (d: ExerciseDef) =>
    usesDumbbells(d) || d.metric === 'reps' || d.metric === 'time'
  return travels(a) && travels(b)
}

/**
 * A session's exercises, as another place would have recorded them.
 *
 * For the workout logged with the wrong place selected. Each exercise becomes
 * its namesake over there where one exists, because that's the machine you
 * were actually on. One with no namesake keeps its id: the sets happened, and
 * they'd rather be under the wrong heading than gone.
 */
export function entriesAt(
  entries: LoggedExercise[],
  defs: Record<string, ExerciseDef>,
  to: Place,
): LoggedExercise[] {
  const known = new Set(to.catalog.map((d) => d.id))
  const byName = new Map(to.catalog.map((d) => [nameKey(d.name), d]))
  const taken = new Set(entries.map((e) => e.exerciseId))

  return entries.map((entry) => {
    const def = defs[entry.exerciseId]
    if (!def || known.has(entry.exerciseId)) return entry
    const twin = byName.get(nameKey(def.name))
    // Measured differently, the numbers would be read as something they're not.
    if (!twin || twin.metric !== def.metric || twin.unit !== def.unit) return entry
    // Both can already be in there if they were logged side by side.
    if (taken.has(twin.id)) return entry
    taken.add(twin.id)
    return { ...entry, exerciseId: twin.id }
  })
}

/**
 * Whether nothing logged depends on this place, so removing it loses nothing.
 *
 * Checking its sessions isn't enough. A workout moved elsewhere can still hold
 * an exercise only this place describes.
 */
export function isUnused(state: AppState, place: Place): boolean {
  if (place.id === MAIN) return false
  const scope = scopeOf(place.id)
  return !state.sessions.some(
    (s) => placeIdOf(s) === place.id || s.entries.some((e) => e.exerciseId.startsWith(scope)),
  )
}
