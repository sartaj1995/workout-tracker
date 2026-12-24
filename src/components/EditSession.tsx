import { useState } from 'react'
import { emptySet, formatDate, isoDay, plural, timeOnDay, unitLabel } from '../lib/calc'
import { entriesAt, placeIdOf } from '../lib/places'
import { useStore } from '../lib/store'
import type { ExerciseDef, Session, WorkSet } from '../lib/types'
import { Icon } from './Icon'
import { NumberField, Sheet } from './ui'

/**
 * Correcting a saved workout.
 *
 * One exercise at a time rather than the whole session at once: the reason to
 * come back here is almost always a single wrong number, and a sheet holding
 * every exercise of a session would be a wall of inputs to hunt through.
 *
 * Each sheet edits a draft and hands the whole session back on Save, so
 * Cancel is simply never calling it.
 */
export function EditExercise({
  session,
  def,
  onClose,
}: {
  session: Session
  def: ExerciseDef
  onClose: () => void
}) {
  const store = useStore()
  const entry = session.entries.find((e) => e.exerciseId === def.id)
  const [sets, setSets] = useState<WorkSet[]>(() =>
    (entry?.sets ?? []).map((s) => ({ ...s, drops: s.drops.map((d) => ({ ...d })) })),
  )
  const [confirmDrop, setConfirmDrop] = useState(false)

  const unit = unitLabel(def)
  const showWeight = def.metric === 'weight_reps' || def.metric === 'weight_time'
  const showReps = def.metric === 'weight_reps' || def.metric === 'reps'
  const showSecs = def.metric === 'time' || def.metric === 'weight_time'

  const patch = (i: number, p: Partial<WorkSet>) =>
    setSets((prev) => prev.map((s, j) => (j === i ? { ...s, ...p } : s)))

  const patchDrop = (i: number, di: number, p: { weight?: number | null; reps?: number | null }) =>
    setSets((prev) =>
      prev.map((s, j) =>
        j === i ? { ...s, drops: s.drops.map((d, k) => (k === di ? { ...d, ...p } : d)) } : s,
      ),
    )

  /** Hand the session back with this exercise's sets swapped in. */
  const commit = (next: WorkSet[]) => {
    store.saveSession({
      ...session,
      entries: session.entries.map((e) => (e.exerciseId === def.id ? { ...e, sets: next } : e)),
    })
    onClose()
  }

  return (
    <Sheet title={def.name} onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Fix a number you mistyped, or add the set you forgot to tick off. Clearing a set's numbers
        removes it.
      </p>

      <div className="sets" style={{ padding: 0 }}>
        {sets.map((set, i) => (
          <div key={i}>
            <div className="set-row">
              <span className="idx">{i + 1}</span>
              {showWeight ? (
                <NumberField
                  value={set.weight}
                  onChange={(v) => patch(i, { weight: v })}
                  caption={unit}
                />
              ) : null}
              {showWeight && (showReps || showSecs) ? <span className="times">×</span> : null}
              {showReps ? (
                <NumberField value={set.reps} onChange={(v) => patch(i, { reps: v })} caption="reps" step={1} />
              ) : null}
              {showSecs ? (
                <NumberField
                  value={set.seconds}
                  onChange={(v) => patch(i, { seconds: v })}
                  caption="secs"
                  step={1}
                />
              ) : null}
              <button
                className="check"
                aria-label={`Remove set ${i + 1}`}
                onClick={() => setSets((prev) => prev.filter((_, j) => j !== i))}
              >
                <Icon name="x" size={18} />
              </button>
            </div>

            {set.drops.map((drop, di) => (
              <div className="drop-row" key={di}>
                <span className="tag">DROP</span>
                <NumberField value={drop.weight} onChange={(v) => patchDrop(i, di, { weight: v })} />
                <span className="times">×</span>
                <NumberField
                  value={drop.reps}
                  onChange={(v) => patchDrop(i, di, { reps: v })}
                  step={1}
                />
                <button
                  className="check"
                  aria-label="Remove drop set"
                  onClick={() =>
                    setSets((prev) =>
                      prev.map((s, j) =>
                        j === i ? { ...s, drops: s.drops.filter((_, k) => k !== di) } : s,
                      ),
                    )
                  }
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="ex-actions" style={{ paddingLeft: 0 }}>
        <button
          className="chip"
          onClick={() => setSets((prev) => [...prev, { ...emptySet(), done: true }])}
        >
          <Icon name="plus" size={14} /> set
        </button>
        {def.metric === 'weight_reps' && sets.length ? (
          <button
            className="chip"
            onClick={() =>
              setSets((prev) =>
                prev.map((s, j) =>
                  j === prev.length - 1
                    ? { ...s, drops: [...s.drops, { weight: s.weight, reps: null }] }
                    : s,
                ),
              )
            }
          >
            <Icon name="plus" size={14} /> drop set
          </button>
        ) : null}
        <button className="chip" onClick={() => setConfirmDrop(true)}>
          <Icon name="x" size={14} /> remove from this workout
        </button>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button className="btn primary" onClick={() => commit(sets)}>
          Save
        </button>
      </div>

      {confirmDrop ? (
        <Sheet title={`Remove ${def.name}?`} onClose={() => setConfirmDrop(false)}>
          <p className="small muted" style={{ marginTop: 0 }}>
            It comes out of this workout only — the exercise stays in your plan, and every other
            session that has it is untouched.
          </p>
          <div className="row">
            <button className="btn ghost" onClick={() => setConfirmDrop(false)}>
              Keep it
            </button>
            <div className="spacer" />
            <button className="btn danger" onClick={() => commit([])}>
              Remove
            </button>
          </div>
        </Sheet>
      ) : null}
    </Sheet>
  )
}

/**
 * Correcting which day a workout happened on.
 *
 * Both timestamps move together by whole days, so a duration that was actually
 * measured survives the correction — unlike a reconstructed workout, which
 * never had one. Getting this wrong is quiet: the streak, the eight-week grid,
 * "last trained" and which day comes up next all read from these.
 */
export function EditSessionDate({
  session,
  onClose,
}: {
  session: Session
  onClose: () => void
}) {
  const store = useStore()
  const [day, setDay] = useState(() => isoDay(session.startedAt))
  const moved = day !== isoDay(session.startedAt)

  return (
    <Sheet title="Which day was this?" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Currently {formatDate(session.startedAt)}. Moving it changes your streak, the eight-week
        grid and which session comes up next — everything logged in it stays exactly as it is.
      </p>

      <div className="setting">
        <label htmlFor="session-day">Date</label>
        <input
          id="session-day"
          type="date"
          style={{ width: 150 }}
          value={day}
          max={isoDay(Date.now())}
          onChange={(e) => setDay(e.target.value || isoDay(session.startedAt))}
        />
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button
          className="btn primary"
          disabled={!moved}
          onClick={() => {
            const started = timeOnDay(day)
            store.saveSession({
              ...session,
              startedAt: started,
              // Shift the end by the same amount so a real duration survives.
              finishedAt:
                session.finishedAt === undefined
                  ? undefined
                  : started + (session.finishedAt - session.startedAt),
            })
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  )
}

/**
 * Correcting where a workout happened, for the day you forgot to switch.
 *
 * Says what will change before it does, because the two halves behave
 * differently: an exercise the other place also has moves onto that one's
 * history, and one it doesn't have can only stay as it is.
 */
export function EditSessionPlace({
  session,
  onClose,
}: {
  session: Session
  onClose: () => void
}) {
  const store = useStore()
  const from = placeIdOf(session)
  const [to, setTo] = useState(from)
  const target = store.state.places.find((p) => p.id === to)

  const entries = target ? entriesAt(session.entries, store.defs, target) : session.entries
  const known = new Set(target?.catalog.map((d) => d.id))
  const strays = entries.filter((e) => !known.has(e.exerciseId))

  return (
    <Sheet title="Where was this?" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        The sets stay exactly as they are. Exercises both places have move across, and last-time
        numbers are worked out again at each.
      </p>

      <div className="setting">
        <label htmlFor="session-place">Place</label>
        <select
          id="session-place"
          className="setting-select"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        >
          {store.state.places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {to !== from && strays.length ? (
        <p className="tiny muted">
          {target?.name} doesn't have {strays.map((e) => store.defs[e.exerciseId]?.name).join(', ')}.{' '}
          {plural(strays.length, 'exercise')} will stay under the old place's history.
        </p>
      ) : null}

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button
          className="btn primary"
          disabled={to === from}
          onClick={() => {
            store.saveSession({ ...session, placeId: to, entries })
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  )
}

/** The day's own note — how it went, rather than how to set a machine up. */
export function EditSessionNote({ session, onClose }: { session: Session; onClose: () => void }) {
  const store = useStore()
  const [draft, setDraft] = useState(session.note ?? '')

  return (
    <Sheet title="How did it go?" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Anything that explains these numbers later — how you slept, what hurt, what you'd change
        next time.
      </p>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Shoulder felt off on the last two sets. Slept badly."
        autoFocus
      />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button
          className="btn primary"
          onClick={() => {
            store.saveSession({ ...session, note: draft.trim() || undefined })
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  )
}

export function ConfirmDeleteSession({
  session,
  label,
  onClose,
  onDeleted,
}: {
  session: Session
  label: string
  onClose: () => void
  /** Handed the deleted session so the caller can offer to put it back. */
  onDeleted: (session: Session) => void
}) {
  const store = useStore()
  const sets = session.entries.reduce((n, e) => n + e.sets.length, 0)

  return (
    <Sheet title={`Delete this ${label} workout?`} onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        {sets} logged {sets === 1 ? 'set goes' : 'sets go'} with it, and the charts lose these points.
        You'll get a moment to undo afterwards; past that, only a backup brings it back.
      </p>
      <div className="row">
        <button className="btn ghost" onClick={onClose}>
          Keep it
        </button>
        <div className="spacer" />
        <button
          className="btn danger"
          onClick={() => {
            store.deleteSession(session.id)
            onClose()
            onDeleted(session)
          }}
        >
          Delete workout
        </button>
      </div>
    </Sheet>
  )
}
