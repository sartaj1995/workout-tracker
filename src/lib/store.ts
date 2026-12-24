import { createContext, useContext } from 'react'
import type {
  Activity,
  AppState,
  DayId,
  ExerciseDef,
  Gear,
  Place,
  Prefs,
  Session,
  WorkSet,
} from './types'

export interface Store {
  state: AppState
  /** Where you are: the exercises, equipment and last-time numbers in force. */
  place: Place
  /** Every exercise at every place, for anything that renders history. */
  defs: Record<string, ExerciseDef>
  update: (fn: (s: AppState) => AppState) => void
  startSession: (day: DayId) => void
  discardSession: () => void
  /** `day` (yyyy-mm-dd) records it against a past date instead of now. */
  finishSession: (note?: string, day?: string) => void
  /** Replace a saved workout with an edited copy of it, and re-seed from it. */
  saveSession: (session: Session) => void
  deleteSession: (id: string) => void
  /** Undo a delete — restores the workout and the prefills it was feeding. */
  restoreSession: (session: Session) => void
  patchSet: (exerciseId: string, index: number, patch: Partial<WorkSet>) => void
  addSet: (exerciseId: string) => void
  removeSet: (exerciseId: string, index: number) => void
  addDrop: (exerciseId: string, index: number) => void
  patchDrop: (exerciseId: string, index: number, di: number, patch: Partial<WorkSet>) => void
  removeDrop: (exerciseId: string, index: number, di: number) => void
  /**
   * Take up `newId` from an OR pair on `day`. Swaps in place when the side on
   * show is still untouched; otherwise the new one joins it, so both get
   * logged and nothing already entered is lost.
   */
  pickChoice: (day: DayId, choiceId: string, newId: string) => void
  addExercise: (exerciseId: string) => void
  removeExercise: (exerciseId: string) => void
  addActivity: (name: string, at: number, minutes?: number) => void
  /** Correct one in place — the name, the day or the minutes. */
  updateActivity: (id: string, patch: Omit<Activity, 'id'>) => void
  removeActivity: (id: string) => void
  /** Undo a delete, keeping the original id so it's the same row coming back. */
  restoreActivity: (activity: Activity) => void
  setNote: (exerciseId: string, note: string) => void
  /** Mark an exercise as counting double towards workload. */
  setPerSide: (exerciseId: string, on: boolean) => void
  setPrefs: (patch: Partial<Prefs>) => void
  /** Bar, plates and weight jump, at the place you're at. */
  setGear: (patch: Partial<Gear>) => void
  /** Discards a running workout, so ask first. */
  switchPlace: (id: string) => void
  /** `renames` also carries which exercises are shared with another place. */
  addPlace: (place: Place, text: string, renames: Record<string, string>) => void
  renamePlace: (id: string, name: string) => void
  /** Neither this nor removePlace does anything to the place you're at. */
  setPlaceArchived: (id: string, archived: boolean) => void
  /** Only for one nothing was logged at — see `isUnused`. */
  removePlace: (id: string) => void
  reloadNotes: () => void
  /** Adopt edited notes. `renames` maps a new name's slug to the id it keeps. */
  saveNotes: (text: string, renames: Record<string, string>) => void
  resetNotes: () => void
  replaceState: (next: AppState) => void
  /** Across every place: a best is yours, wherever you set it. */
  bestEver: (exerciseId: string) => number
  /**
   * One point per session, oldest first. `note` is what you wrote that day.
   * Give a place to leave out what you did elsewhere.
   */
  historyFor: (
    exerciseId: string,
    placeId?: string,
  ) => { at: number; top: number; sets: WorkSet[]; note?: string; placeId: string }[]
}

export const StoreCtx = createContext<Store | null>(null)

export function useStore(): Store {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
