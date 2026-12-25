export type DayId = 'push' | 'pull' | 'legs' | 'upper'

/** How a set is measured. Drives which input fields the UI shows. */
export type Metric =
  | 'weight_reps'  // 80x9
  | 'reps'         // pull-ups, free squats
  | 'time'         // hanging, wall sit
  | 'weight_time'  // farmer carry: 20kg x 60s

/** Whether the number on the stack is kilos or a plate index. */
export type Unit = 'kg' | 'plate'

export interface Drop {
  weight: number | null
  reps: number | null
}

export interface WorkSet {
  weight: number | null
  reps: number | null
  seconds: number | null
  drops: Drop[]
  done: boolean
}

export interface ExerciseDef {
  id: string
  name: string
  day: DayId
  /** Optional/extra work, shown in a collapsed section at the bottom. */
  optional: boolean
  /** Exercises sharing a choiceId are "this OR that" alternatives. */
  choiceId?: string
  metric: Metric
  unit: Unit
  /** Marked "db" in the notes. Read it through `usesDumbbells`. */
  dumbbell?: boolean
  /** Setup reminders: seat height, pin position, progression targets. */
  note?: string
  targetSets: number
  /**
   * The logged weight is what's in one hand, and both sides get worked — two
   * dumbbells, or one arm at a time with both arms logged as a single set.
   * Only workload cares: it doubles, because that's what you actually moved.
   */
  perSide?: boolean
  /**
   * Dropped from the notes but kept in the catalog, so past sessions and
   * charts that reference it still render. Never offered in a new workout.
   */
  retired?: boolean
}

export interface LoggedExercise {
  exerciseId: string
  sets: WorkSet[]
}

export interface Session {
  id: string
  day: DayId
  /**
   * Where it happened. Missing on everything logged before places existed,
   * which all happened at the first one — read it through `placeIdOf`.
   */
  placeId?: string
  startedAt: number
  finishedAt?: number
  entries: LoggedExercise[]
  /**
   * How it went, in your words — slept badly, shoulder twinged, felt strong.
   * Distinct from an exercise's note, which is a standing setup reminder;
   * this one belongs to the day and explains a dip in a chart months later.
   */
  note?: string
}

/**
 * Something you did that isn't one of the tracked gym days — squash, a run.
 * Deliberately not a Session: there are no exercises, sets or progression to
 * record, and modelling it as one would drag it into the progress charts.
 */
export interface Activity {
  id: string
  name: string
  /** When it happened, which isn't always when it was logged. */
  at: number
  minutes?: number
}

/** Preferences that are about you, so they travel with you. */
export interface Prefs {
  restSeconds: number
  soundOn: boolean
  vibrateOn: boolean
  /** Hold the screen awake while a workout is running. */
  keepScreenOn: boolean
  /** Hit this many reps on a set and the app suggests adding weight. */
  repCeiling: number
  /**
   * Seconds between tapping a hold's stopwatch and it starting to count — the
   * time it takes to get onto the bar. 0 starts it immediately.
   */
  holdCountdown: number
  /**
   * Seconds knocked off the end of a hold for getting back to the phone,
   * which a tap-to-stop always includes. 0 records the full span.
   */
  holdTrim: number
}

/** One line of a day's plan: which exercise, and whether it's optional there. */
export interface DayPlanEntry {
  id: string
  optional: boolean
}

/** What's on the racks. Facts about a room, so each place has its own. */
export interface Gear {
  barWeight: number
  /** Plate pairs available, heaviest first (kg, per side). */
  plates: number[]
  /** Smallest weight jump you can actually make, in kg. */
  weightStep: number
  /** Heaviest dumbbell on the rack, in kg. Missing means it's never been a limit. */
  maxDumbbell?: number
  /** Gap between one dumbbell and the next, where it isn't `weightStep`. */
  dumbbellStep?: number
}

/**
 * Somewhere you train: its exercises, its equipment, and what you last lifted
 * there.
 *
 * A place scopes the plan; you own the history. Sessions, the streak and the
 * rotation live outside it, because training in another city is still
 * training. What's in here is only what stops being true when you walk into a
 * different building.
 */
export interface Place {
  /** Prefixes the ids of exercises that exist only here, so it never changes. */
  id: string
  name: string
  /** Hidden from the switcher. Everything logged there stays. */
  archived?: boolean
  gear: Gear
  /** Fingerprint of the notes the catalog was built from. */
  notesHash: string
  /**
   * Notes edited inside the app. Once this exists it is the source of truth —
   * the copy shipped in the build stays as the starting point, and Settings
   * can put you back on it. Only the first place keeps following the build, so
   * every other one always has this.
   */
  notes?: string
  /**
   * Slug of a name -> the id the exercise keeps, recorded when you rename one.
   * Ids are slugs, so without this a rename reads as a delete plus an add and
   * takes the history with it.
   *
   * Sharing an exercise with another place is the same entry pointing at an id
   * that place minted.
   */
  renames?: Record<string, string>
  /**
   * The running order of each day, built from the notes. Held separately from
   * the catalog because one exercise can appear on more than one day.
   *
   * A day with no heading in the notes has no key, which is how a gym with two
   * workouts avoids showing a third that will never be filled in.
   */
  dayPlan: Record<string, DayPlanEntry[]>
  /** What this place calls its days, where that isn't Push, Pull and so on. */
  dayNames?: Partial<Record<DayId, string>>
  catalog: ExerciseDef[]
  /**
   * Last performed sets per exercise *here*, used to prefill the next session.
   * Per place even for a shared exercise: it answers "what do I load next",
   * and the answer can't be a dumbbell this rack doesn't have.
   */
  seeds: Record<string, WorkSet[]>
  /** Remembers which side of an OR pair was picked last. */
  choicePicks: Record<string, string>
}

export interface AppState {
  version: number
  /** Never empty. The first is the one that existed before there were several. */
  places: Place[]
  /** Where you are now. A running workout always belongs to this place. */
  placeId: string
  /**
   * Gyms from the build that have already been added, by id. Kept separately
   * from `places` so that one you remove stays removed.
   */
  starters: string[]
  sessions: Session[]
  activities: Activity[]
  active: Session | null
  prefs: Prefs
}
