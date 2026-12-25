import { STARTER_GYMS, type StarterGym } from '../data/gyms'
import { RAW_NOTES } from '../data/notes'
import { parseNotes, slugify } from '../data/parse'
import { MAIN, placeIdOf, scopeOf } from './places'
import type { AppState, ExerciseDef, Gear, Place, Prefs, WorkSet } from './types'

const KEY = 'workout-tracker/v1'

/**
 * The state exactly as it was before it was first split into places.
 *
 * That step rewrites the only copy of someone's history, on a phone nobody can
 * debug. Nothing reads this; it's there so a mistake could be undone.
 */
const BEFORE_PLACES = 'workout-tracker/v1-before-places'

/**
 * Cheap fingerprint of the notes file. When it changes the catalog is rebuilt
 * on the next load, so editing notes.ts and redeploying is enough — no need to
 * remember to hit "Reload exercises from notes".
 */
function hashNotes(text: string): string {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

export const DEFAULT_PREFS: Prefs = {
  restSeconds: 90,
  soundOn: true,
  vibrateOn: true,
  keepScreenOn: true,
  repCeiling: 10,
  holdCountdown: 5,
  holdTrim: 2,
}

export const DEFAULT_GEAR: Gear = {
  barWeight: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  weightStep: 2.5,
}

/**
 * The notes actually in force: yours once you've edited them, otherwise the
 * ones shipped in the build.
 */
export function effectiveNotes(place: Pick<Place, 'notes'>): string {
  return place.notes ?? RAW_NOTES
}

const parsePlace = (place: Pick<Place, 'id' | 'notes' | 'renames'>) =>
  parseNotes(effectiveNotes(place), place.renames ?? {}, scopeOf(place.id))

/** The numbers a place's notes start you on, before anything is logged there. */
export const startingSeeds = (place: Place): Record<string, WorkSet[]> => parsePlace(place).seeds

/**
 * A place with no exercises yet. The caller gives it notes and rebuilds it.
 *
 * A bar and plates are much the same from one gym to the next, so `gear` can
 * come from another place. How far the dumbbells go never is, so that can't.
 */
export function emptyPlace(name: string, gear: Gear = DEFAULT_GEAR): Place {
  // The random tail keeps ids distinct when a name is reused, and gives one to
  // a name with no Latin letters in it to make a slug from.
  const tail = Math.random().toString(36).slice(2, 6)
  return {
    id: `${slugify(name) || 'place'}-${tail}`,
    name,
    gear: { barWeight: gear.barWeight, plates: [...gear.plates], weightStep: gear.weightStep },
    notesHash: '',
    notes: '',
    dayPlan: {},
    catalog: [],
    seeds: {},
    choicePicks: {},
  }
}

function mainPlace(): Place {
  const { defs, seeds, dayPlan, dayNames } = parseNotes()
  return {
    ...emptyPlace('Main gym'),
    id: MAIN,
    notes: undefined,
    notesHash: hashNotes(RAW_NOTES),
    dayPlan,
    dayNames,
    catalog: defs,
    seeds,
  }
}

function starterPlace(gym: StarterGym, places: Place[]): Place {
  const main = places.find((p) => p.id === MAIN)
  // The first place's notes may have been edited since, so only share with an
  // exercise that's really there.
  const shared = Object.entries(gym.shared).filter(([, id]) =>
    main?.catalog.some((d) => d.id === id),
  )
  const base = emptyPlace(gym.name)
  return rebuildPlace(
    {
      ...base,
      id: gym.id,
      gear: { ...base.gear, ...gym.gear },
      notes: gym.notes.trim(),
      renames: Object.fromEntries(shared),
    },
    places,
  )
}

/**
 * Add any gym from the build this phone hasn't been given yet.
 *
 * `had` is what makes it once per gym rather than once per load: without it,
 * one you removed would be back the next time the app opened.
 */
function withStarters(places: Place[], had: string[] = []): Pick<AppState, 'places' | 'starters'> {
  const missing = STARTER_GYMS.filter(
    (g) => !had.includes(g.id) && !places.some((p) => p.id === g.id),
  )
  return {
    places: [...places, ...missing.map((g) => starterPlace(g, places))],
    starters: [...new Set([...had, ...STARTER_GYMS.map((g) => g.id)])],
  }
}

/**
 * A place's notes, written so they mean the same thing somewhere else.
 *
 * Which machines are numbered by plate can come from OVERRIDES, which is keyed
 * to the first place's ids. Copied as they stand, "5x9" would turn from plate 5
 * into five kilos on the way over.
 */
export function portableNotes(place: Place): string {
  const plates = new Set(
    place.catalog.filter((d) => d.unit === 'plate').map((d) => slugify(d.name)),
  )
  return effectiveNotes(place)
    .trim()
    .split('\n')
    .map((line) => {
      const at = line.indexOf(' - ')
      if (at === -1 || !plates.has(slugify(line.slice(0, at)))) return line
      const sets = line.slice(at + 3).trim()
      return /^plate\s/i.test(sets) ? line : `${line.slice(0, at)} - plate ${sets}`
    })
    .join('\n')
}

export function freshState(): AppState {
  return {
    version: 2,
    ...withStarters([mainPlace()]),
    placeId: MAIN,
    sessions: [],
    activities: [],
    active: null,
    prefs: { ...DEFAULT_PREFS },
  }
}

/** Saved before places existed, when the one plan sat at the top level. */
type OnePlaceState = Partial<Omit<Place, 'id' | 'name' | 'gear' | 'archived'>> & {
  prefs?: Partial<Prefs & Gear>
}

function placeFromOldState(old: OnePlaceState): Place {
  const base = mainPlace()
  return {
    ...base,
    gear: {
      barWeight: old.prefs?.barWeight ?? base.gear.barWeight,
      plates: old.prefs?.plates ?? base.gear.plates,
      weightStep: old.prefs?.weightStep ?? base.gear.weightStep,
    },
    notes: old.notes,
    renames: old.renames,
    notesHash: old.notesHash ?? base.notesHash,
    dayPlan: old.dayPlan ?? base.dayPlan,
    catalog: old.catalog?.length ? old.catalog : base.catalog,
    seeds: { ...base.seeds, ...(old.seeds ?? {}) },
    // Picks used to be keyed by pair alone. Those keys mean nothing now, so
    // drop them rather than carry dead entries forever.
    choicePicks: Object.fromEntries(
      Object.entries(old.choicePicks ?? {}).filter(([k]) => k.includes('|')),
    ),
  }
}

/** Anything ever saved or exported, brought up to the current shape. */
function hydrate(parsed: Partial<AppState> & OnePlaceState): AppState {
  const saved = parsed.places?.length ? parsed.places : [placeFromOldState(parsed)]
  // Rebuild when the notes in force have moved on — which is a redeploy of
  // notes.ts if you've never edited them, and nothing at all once you have.
  const current = saved.map((p) =>
    p.notesHash === hashNotes(effectiveNotes(p)) ? p : rebuildPlace(p, saved),
  )
  const { places, starters } = withStarters(current, parsed.starters)
  const active = parsed.active ?? null
  // A running workout decides where you are; the two must never disagree.
  const wanted = active ? placeIdOf(active) : parsed.placeId
  const prefs: Partial<Prefs> = parsed.prefs ?? {}

  return {
    version: 2,
    places,
    starters,
    placeId: places.find((p) => p.id === wanted)?.id ?? places[0].id,
    sessions: parsed.sessions ?? [],
    activities: parsed.activities ?? [],
    active,
    // Key by key, so equipment that used to live in here doesn't ride along.
    prefs: Object.fromEntries(
      Object.entries(DEFAULT_PREFS).map(([k, v]) => [k, prefs[k as keyof Prefs] ?? v]),
    ) as unknown as Prefs,
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return freshState()
    const parsed = JSON.parse(raw) as Partial<AppState>
    if (!parsed.places) keepOriginal(raw)
    return hydrate(parsed)
  } catch {
    return freshState()
  }
}

function keepOriginal(raw: string): void {
  try {
    if (!localStorage.getItem(BEFORE_PLACES)) localStorage.setItem(BEFORE_PLACES, raw)
  } catch {
    // No room for a second copy. The first is still there and still loads.
  }
}

/** Erasing everything has to mean the safety copy too. */
export function forgetOriginal(): void {
  localStorage.removeItem(BEFORE_PLACES)
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked (private mode). Nothing useful to do here.
  }
}

/**
 * Rebuild a place's catalog from its notes: pick up new exercises and
 * structural changes while keeping every set you've logged and every note
 * you've added.
 *
 * Exercises no longer in the notes are retired rather than deleted, so old
 * sessions and progress charts that reference them still render — they just
 * stop being offered in new workouts.
 */
export function rebuildPlace(place: Place, all: Place[]): Place {
  const { defs, seeds, dayPlan, dayNames } = parsePlace(place)
  const existing = new Map(place.catalog.map((d) => [d.id, d]))
  const elsewhere = all.filter((p) => p.id !== place.id).flatMap((p) => p.catalog)
  // Whether both sides get worked is true of the movement, not the machine, so
  // a namesake somewhere else has already answered it.
  const perSide = (d: ExerciseDef) =>
    (
      elsewhere.find((e) => e.id === d.id) ??
      elsewhere.find((e) => slugify(e.name) === slugify(d.name))
    )?.perSide

  const catalog: ExerciseDef[] = defs.map((d) => {
    const prev = existing.get(d.id)
    // Both of these are set in the app rather than in the notes, so they have
    // to survive every rebuild or they'd be silently lost the next time the
    // notes are edited.
    return prev
      ? { ...d, note: prev.note ?? d.note, perSide: prev.perSide ?? d.perSide }
      : { ...d, perSide: perSide(d) }
  })
  const dropped = place.catalog
    .filter((d) => !defs.some((n) => n.id === d.id))
    .map((d) => ({ ...d, retired: true }))
  return {
    ...place,
    notesHash: hashNotes(effectiveNotes(place)),
    dayPlan,
    dayNames,
    catalog: [...catalog, ...dropped],
    seeds: { ...seeds, ...place.seeds },
    // Notes are the source of truth for which side of an OR pair leads, so an
    // in-app swap must not outlive the edit that changed the order.
    choicePicks: {},
  }
}

export function downloadBackup(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `workout-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function readBackup(file: File): Promise<AppState> {
  return readBackupText(await file.text())
}

/**
 * Shared by file import and the Drive restore.
 *
 * A backup carries its own notes, so restoring one restores those too, and one
 * taken before a notes edit still lands on the current exercises.
 */
export function readBackupText(text: string): AppState {
  const parsed = JSON.parse(text) as Partial<AppState>
  if (!parsed || !Array.isArray(parsed.sessions)) throw new Error('Not a workout backup file')
  return hydrate(parsed)
}
