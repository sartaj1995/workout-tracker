import { useState } from 'react'
import { plural, relativeDay } from '../lib/calc'
import { dayLabel, isUnused, placeIdOf } from '../lib/places'
import { emptyPlace, portableNotes } from '../lib/storage'
import { useStore } from '../lib/store'
import type { Place } from '../lib/types'
import { Disclosure } from './Disclosure'
import { Icon } from './Icon'
import { NotesEditor } from './NotesEditor'
import { Sheet } from './ui'

/**
 * Where you are, and the way to change it.
 *
 * On the Train screen rather than a question at launch: you're at the same
 * place for days at a time, and the app gets reopened between sets. It only
 * has to be seen, not answered.
 */
export function PlaceButton({ onClick }: { onClick: () => void }) {
  const { place } = useStore()
  return (
    <button className="place-btn" onClick={onClick} aria-label={`Training at ${place.name}. Change place`}>
      <Icon name="mapPin" size={15} />
      <span className="place-btn__name">{place.name}</span>
      <Icon name="chevronDown" size={15} />
    </button>
  )
}

export function PlaceSheet({ onClose }: { onClose: () => void }) {
  const store = useStore()
  const { places, active, sessions } = store.state
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Place | null>(null)
  const [leaving, setLeaving] = useState<Place | null>(null)

  const open = places.filter((p) => !p.archived)
  const archived = places.filter((p) => p.archived)
  const activeLabel = active ? dayLabel(store.place, active.day) : null
  const logged = active?.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0) ?? 0

  function go(place: Place) {
    if (place.id !== store.place.id) {
      if (active) {
        setLeaving(place)
        return
      }
      store.switchPlace(place.id)
    }
    onClose()
  }

  const meta = (place: Place) => {
    const here = sessions.filter((s) => placeIdOf(s) === place.id)
    return here.length
      ? `${plural(here.length, 'workout')} · last ${relativeDay(here[0].startedAt)}`
      : 'Nothing logged yet'
  }

  const row = (place: Place) => {
    const here = place.id === store.place.id
    return (
      <div className={`place-row${here ? ' place-row--here' : ''}`} key={place.id}>
        <button
          className="place-row__go"
          aria-current={here ? 'true' : undefined}
          onClick={() => (place.archived ? setEditing(place) : go(place))}
        >
          <Icon name={here ? 'check' : 'mapPin'} size={17} />
          <span className="place-row__body">
            <span className="place-row__name">{place.name}</span>
            <span className="place-row__meta">{meta(place)}</span>
          </span>
        </button>
        <button
          className="place-row__edit"
          aria-label={`Rename or archive ${place.name}`}
          onClick={() => setEditing(place)}
        >
          <Icon name="pencil" size={16} />
        </button>
      </div>
    )
  }

  return (
    <Sheet title="Where are you training?" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Each place has its own exercises, equipment and last-time numbers. Your streak and what's up
        next carry on wherever you are.
      </p>

      <div className="list-card">{open.map(row)}</div>

      <button className="btn block" onClick={() => setAdding(true)}>
        <Icon name="plus" size={17} /> Add a place
      </button>

      {archived.length ? (
        <Disclosure label="Archived">
          <div className="list-card">{archived.map(row)}</div>
        </Disclosure>
      ) : null}

      {adding ? (
        <AddPlace
          onClose={() => setAdding(false)}
          // With a workout open you haven't moved, so stay and show it listed.
          onAdded={active ? () => setAdding(false) : onClose}
        />
      ) : null}
      {editing ? <EditPlace place={editing} onClose={() => setEditing(null)} /> : null}

      {leaving ? (
        <Sheet title={`Discard the ${activeLabel} workout?`} onClose={() => setLeaving(null)}>
          <p className="small muted" style={{ marginTop: 0 }}>
            It was started at {store.place.name} and has {plural(logged, 'set')} logged. Switching to{' '}
            {leaving.name} throws that away. To keep it, finish it first.
          </p>
          <div className="row">
            <button className="btn ghost" onClick={() => setLeaving(null)}>
              Stay here
            </button>
            <div className="spacer" />
            <button
              className="btn danger"
              onClick={() => {
                store.switchPlace(leaving.id)
                onClose()
              }}
            >
              Discard and switch
            </button>
          </div>
        </Sheet>
      ) : null}
    </Sheet>
  )
}

const BLANK = ''

/**
 * Naming a new place and choosing what its exercises start from.
 *
 * The exercises themselves are written in the same notes editor as everywhere
 * else, which also asks which of them you already track.
 */
function AddPlace({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const store = useStore()
  const [name, setName] = useState('')
  const [from, setFrom] = useState(store.place.id)
  const [draft, setDraft] = useState<Place | null>(null)

  const trimmed = name.trim()
  const clash = store.state.places.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())

  function next() {
    const source = store.state.places.find((p) => p.id === from)
    setDraft({
      ...emptyPlace(trimmed, source?.gear),
      notes: source ? portableNotes(source) : '',
    })
  }

  return (
    <Sheet title="Add a place" onClose={onClose}>
      <div className="setting">
        <label htmlFor="place-name">
          Name
          {clash ? <small>You already have one called that</small> : null}
        </label>
        <input
          id="place-name"
          type="text"
          style={{ width: 200 }}
          value={name}
          placeholder="Hotel gym"
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="setting">
        <label htmlFor="place-from">
          Exercises
          <small>You can change them on the next screen</small>
        </label>
        <select
          id="place-from"
          className="setting-select"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        >
          {store.state.places.map((p) => (
            <option key={p.id} value={p.id}>
              Copy {p.name}
            </option>
          ))}
          <option value={BLANK}>Start empty</option>
        </select>
      </div>

      <div className="row" style={{ marginTop: 'var(--s-4)' }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button className="btn primary" disabled={!trimmed || clash} onClick={next}>
          Next
        </button>
      </div>

      {draft ? (
        <NotesEditor draft={draft} onClose={() => setDraft(null)} onSaved={onAdded} />
      ) : null}
    </Sheet>
  )
}

function EditPlace({ place, onClose }: { place: Place; onClose: () => void }) {
  const store = useStore()
  const [name, setName] = useState(place.name)
  const here = place.id === store.place.id
  const removable = !here && isUnused(store.state, place)

  const trimmed = name.trim()
  const clash = store.state.places.some(
    (p) => p.id !== place.id && p.name.toLowerCase() === trimmed.toLowerCase(),
  )

  return (
    <Sheet title={place.name} onClose={onClose}>
      <div className="setting">
        <label htmlFor="place-rename">
          Name
          {clash ? <small>You already have one called that</small> : null}
        </label>
        <input
          id="place-rename"
          type="text"
          style={{ width: 200 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {here ? (
        <p className="tiny muted">You're training here now. Switch somewhere else to archive it.</p>
      ) : (
        <>
          <button
            className="btn block"
            style={{ marginTop: 'var(--s-3)' }}
            onClick={() => {
              store.setPlaceArchived(place.id, !place.archived)
              onClose()
            }}
          >
            <Icon name={place.archived ? 'refresh' : 'layers'} size={17} />{' '}
            {place.archived ? 'Bring it back' : 'Archive'}
          </button>
          {place.archived ? null : (
            <p className="tiny muted">
              Takes it off the list. Every workout logged there stays, and you can bring it back.
            </p>
          )}
        </>
      )}

      {removable ? (
        <button
          className="btn block ghost danger"
          style={{ marginTop: 'var(--s-2)' }}
          onClick={() => {
            store.removePlace(place.id)
            onClose()
          }}
        >
          <Icon name="trash" size={17} /> Remove — nothing was logged here
        </button>
      ) : null}

      <div className="row" style={{ marginTop: 'var(--s-4)' }}>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <div className="spacer" />
        <button
          className="btn primary"
          disabled={!trimmed || clash || trimmed === place.name}
          onClick={() => {
            store.renamePlace(place.id, trimmed)
            onClose()
          }}
        >
          Save name
        </button>
      </div>
    </Sheet>
  )
}
