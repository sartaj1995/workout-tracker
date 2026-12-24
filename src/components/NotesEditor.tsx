import { useMemo, useState } from 'react'
import { slugify } from '../data/parse'
import { plural } from '../lib/calc'
import { CLOSE, planNotesChange, type NotesChange } from '../lib/notesEdit'
import { MAIN } from '../lib/places'
import { effectiveNotes } from '../lib/storage'
import { useStore } from '../lib/store'
import type { ExerciseDef, Place } from '../lib/types'
import { Disclosure } from './Disclosure'
import { Icon } from './Icon'
import { Sheet } from './ui'

const NEW = '__new__'

/** The whole list stays reachable: "DB bench" shares no word with "Dumbbell press". */
const MATCH_GROUPS = [
  { label: 'Similar names', fits: (score: number) => score > 0 },
  { label: 'Everything else', fits: (score: number) => score === 0 },
]

const EXAMPLE = `Push
Dumbbell press - 20x12 20x10 20x9
OR
Chest press - 45x12 40x12
Lateral raise - db 10x15 10x13

Pull
Lat pulldown - 50x12 45x12`

/**
 * Editing your notes without a deploy.
 *
 * The notes are still one block of text rather than a form of exercise rows —
 * it's the shape you already write them in, and a form would be slower for the
 * thing this is actually for: adding a line at the gym.
 *
 * What a deploy used to provide, and this has to replace, is the pause before
 * it counts: a diff to look at, and the chance to notice something went wrong.
 * Hence the running summary underneath, and the review step on save.
 *
 * Also how a new place gets its exercises. That's the same edit against an
 * empty list, with nothing kept until the review is accepted.
 */
export function NotesEditor({
  onClose,
  draft,
  onSaved = onClose,
}: {
  onClose: () => void
  /** A place that doesn't exist yet. Saving is what adds it. */
  draft?: Place
  onSaved?: () => void
}) {
  const store = useStore()
  const place = draft ?? store.place
  const [text, setText] = useState(() => effectiveNotes(place))
  const [review, setReview] = useState<NotesChange | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const change = useMemo(
    () => planNotesChange(store.state, place, text),
    [store.state, place, text],
  )
  // Only the first place ships with notes there are to go back to.
  const edited = place.id === MAIN && place.notes !== undefined
  const dirty = draft !== undefined || text !== effectiveNotes(place)
  const planned = change.counts.reduce((n, c) => n + c.core + c.extra, 0)

  function save() {
    // Nothing appeared and nothing vanished: no rename is possible, so there's
    // nothing to ask about.
    if (change.added.length === 0 && change.removed.length === 0) {
      store.saveNotes(text, {})
      onClose()
      return
    }
    setReview(change)
  }

  return (
    <Sheet
      title={
        draft || store.state.places.length > 1 ? `Exercises at ${place.name}` : 'Your exercises'
      }
      onClose={onClose}
    >
      {draft?.notes ? (
        <p className="small" style={{ marginTop: 0 }}>
          Delete what {place.name} doesn't have, and change the numbers to what you use there.
          They're what you'll see the first time.
        </p>
      ) : null}
      <p className="small muted" style={{ marginTop: 0 }}>
        The same notes format as always. A day heading, then{' '}
        <code>Name - 80x9 75x8</code> for each exercise. Add <code>s</code> to the numbers for a
        timed hold (<code>110s</code>). In front of the sets, <code>db</code> means dumbbells and{' '}
        <code>plate</code> means a machine numbered by pin rather than kilos.
      </p>

      <textarea
        className="notes-input"
        value={text}
        placeholder={EXAMPLE}
        aria-label={`Exercises at ${place.name}`}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />

      <div className="notes-summary">
        {change.counts.map((c) => (
          <span key={c.day} className={c.core + c.extra ? '' : 'muted'}>
            {c.label} {c.core}
            {c.extra ? ` +${c.extra}` : ''}
          </span>
        ))}
      </div>

      {change.warnings.length ? (
        <div className="banner" style={{ alignItems: 'flex-start' }}>
          <Icon name="alert" size={16} />
          <span>
            {change.warnings.map((w, i) => (
              <span key={i} style={{ display: 'block', marginBottom: 2 }}>
                {w}
              </span>
            ))}
          </span>
        </div>
      ) : null}

      {planned === 0 && text.trim() ? (
        <p className="tiny muted">
          Nothing parsed. Check the day headings. Each has to be Push, Pull, Legs or Upper, or
          start with one, like <code>Pull: Workout 1</code>.
        </p>
      ) : null}

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button className="btn primary" disabled={!dirty || planned === 0} onClick={save}>
          Review changes
        </button>
      </div>

      {edited ? (
        <button
          className="btn block ghost"
          style={{ marginTop: 14 }}
          onClick={() => setConfirmReset(true)}
        >
          <Icon name="refresh" size={16} /> Go back to the notes in the app build
        </button>
      ) : null}

      {review ? (
        <ReviewChanges
          change={review}
          onAccept={(renames) => {
            if (draft) store.addPlace(draft, text, renames)
            else store.saveNotes(text, renames)
            setReview(null)
            onSaved()
          }}
          onBack={() => setReview(null)}
        />
      ) : null}

      {confirmReset ? (
        <Sheet title="Back to the built-in notes?" onClose={() => setConfirmReset(false)}>
          <p className="small muted" style={{ marginTop: 0 }}>
            Your edits are dropped and the exercises go back to the ones shipped with the app.
            Nothing you've logged is touched — anything that disappears is retired, keeping its
            history and its chart.
          </p>
          <div className="row">
            <button className="btn ghost" onClick={() => setConfirmReset(false)}>
              Keep my edits
            </button>
            <div className="spacer" />
            <button
              className="btn danger"
              onClick={() => {
                store.resetNotes()
                setConfirmReset(false)
                onClose()
              }}
            >
              Use the built-in notes
            </button>
          </div>
        </Sheet>
      ) : null}
    </Sheet>
  )
}

/**
 * The step a deploy used to be.
 *
 * Every arrival is asked about, because an exercise arriving at the same time
 * as one disappears is far more often a rename than a coincidence — and a
 * rename answered wrong strands a history on a name you can't see any more.
 *
 * With more than one place there's a second way to already be tracking it: the
 * same lift, somewhere else. Only you know whether "Chest press" over there is
 * the same machine, so that's asked here too, as the same question.
 */
function ReviewChanges({
  change,
  onAccept,
  onBack,
}: {
  change: NotesChange
  /** Given the new names that keep an id they already have. */
  onAccept: (renames: Record<string, string>) => void
  onBack: () => void
}) {
  const [links, setLinks] = useState<Record<string, string>>(() => ({ ...change.suggested }))

  const takenBy = (id: string) => Object.entries(links).find(([, v]) => v === id)?.[0] ?? null
  const linkOf = (a: ExerciseDef) => (links[a.id] && links[a.id] !== NEW ? links[a.id] : null)

  const retiring = change.removed.filter((r) => !takenBy(r.def.id))
  const renamed = change.added.filter((a) => change.removed.some((r) => r.def.id === linkOf(a)))
  const shared = change.added.filter((a) => linkOf(a) && !renamed.includes(a))

  const anyElsewhere = change.added.some((a) => change.elsewhere[a.id].length > 0)
  // Most of a new place's exercises match nothing, and thirty rows with
  // nothing to decide would bury the three that matter.
  const worthAsking = (a: ExerciseDef) =>
    change.removed.length > 0 || (change.elsewhere[a.id][0]?.score ?? 0) >= CLOSE
  const asked = change.added.filter(worthAsking)
  const rest = change.added.filter((a) => !worthAsking(a))

  const row = (a: ExerciseDef) => {
    const matches = change.elsewhere[a.id]
    // One history can't belong to two exercises on the same list.
    const spoken = (id: string) => {
      const by = takenBy(id)
      return by !== null && by !== a.id
    }
    return (
      <div className="rename-row" key={a.id}>
        <label className="rename-row__name" htmlFor={`link-${a.id}`}>
          {a.name}
        </label>
        <select
          id={`link-${a.id}`}
          value={links[a.id] ?? NEW}
          onChange={(e) => setLinks((prev) => ({ ...prev, [a.id]: e.target.value }))}
        >
          <option value={NEW}>
            {matches.length ? 'New here — its own history' : 'Something new — start from zero'}
          </option>
          {change.removed.map((r) => (
            <option key={r.def.id} value={r.def.id} disabled={spoken(r.def.id)}>
              Renamed from {r.def.name}
              {r.sessions ? ` · ${plural(r.sessions, 'workout')}` : ''}
            </option>
          ))}
          {MATCH_GROUPS.map(({ label, fits }) => {
            const group = matches.filter((m) => fits(m.score))
            return group.length ? (
              <optgroup key={label} label={label}>
                {group.map((m) => (
                  <option key={m.def.id} value={m.def.id} disabled={spoken(m.def.id)}>
                    Same as {m.def.name} · {m.at.join(', ')}
                  </option>
                ))}
              </optgroup>
            ) : null
          })}
        </select>
      </div>
    )
  }

  function apply() {
    const renames: Record<string, string> = {}
    for (const a of change.added) {
      const to = linkOf(a)
      if (to) renames[slugify(a.name)] = to
    }
    onAccept(renames)
  }

  return (
    <Sheet title="Before this counts" onClose={onBack}>
      {anyElsewhere ? (
        <p className="small muted" style={{ marginTop: 0 }}>
          Some of these may be lifts you already track somewhere else. Pick <em>Same as</em> when
          the weight means the same thing in both places, like dumbbells or your own bodyweight.
          Leave machines and cables as new: 50 on one stack isn't 50 on another.
        </p>
      ) : null}

      {asked.length ? (
        <>
          <p className="section-title" style={{ marginTop: 0 }}>
            {change.removed.length ? 'New in your notes' : 'Same lift, or a different one?'}
          </p>
          {asked.map(row)}
          {change.removed.length ? (
            <p className="tiny muted">
              Pick the old name and everything logged under it comes with the new one — history,
              chart, best, and how it's measured. Get this wrong and the old numbers stay stranded
              on a name you can't see any more.
            </p>
          ) : null}
        </>
      ) : null}

      {rest.length ? (
        <Disclosure
          label={`${plural(rest.length, 'new exercise')}${asked.length ? ', nothing similar elsewhere' : ''}`}
          defaultOpen={asked.length === 0}
        >
          {rest.map(row)}
        </Disclosure>
      ) : null}

      {renamed.length ? (
        <div className="banner" style={{ borderColor: 'var(--success)', color: 'var(--success)' }}>
          <Icon name="check" size={16} />
          <span>
            {renamed.length === 1
              ? '1 exercise keeps its history under the new name.'
              : `${renamed.length} exercises keep their history under their new names.`}
          </span>
        </div>
      ) : null}

      {shared.length ? (
        <div className="banner" style={{ borderColor: 'var(--success)', color: 'var(--success)' }}>
          <Icon name="check" size={16} />
          <span>
            {shared.length === 1
              ? '1 exercise shares its history with another place.'
              : `${shared.length} exercises share their history with another place.`}
          </span>
        </div>
      ) : null}

      {retiring.length ? (
        <>
          <p className="section-title">No longer in your notes</p>
          <div className="list-card">
            {retiring.map((r) => (
              <div className="preview-item" key={r.def.id}>
                <span className="preview-item__num">
                  <Icon name="alert" size={13} />
                </span>
                <span className="preview-item__body">
                  <span className="preview-item__name">{r.def.name}</span>
                  <span className="preview-item__sets">
                    {r.sessions
                      ? `${plural(r.sessions, 'workout')} kept — retired, not deleted`
                      : 'Never logged — nothing to keep'}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <p className="tiny muted">
            Retired exercises stop being offered in new workouts. Their history and charts stay,
            and putting the name back brings them straight back.
          </p>
        </>
      ) : null}

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onBack}>
          Back to editing
        </button>
        <div className="spacer" />
        <button className="btn primary" onClick={apply}>
          Save notes
        </button>
      </div>
    </Sheet>
  )
}
