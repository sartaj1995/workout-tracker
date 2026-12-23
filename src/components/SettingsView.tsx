import { useRef, useState } from 'react'
import { plateBreakdown, plural } from '../lib/calc'
import { useStore } from '../lib/store'
import { countRows, downloadCsv } from '../lib/csv'
import { MAIN } from '../lib/places'
import { downloadBackup, forgetOriginal, freshState, readBackup } from '../lib/storage'
import { DriveCard } from './DriveCard'
import { NotesEditor } from './NotesEditor'
import { PerSideEditor } from './PerSideEditor'
import { Icon } from './Icon'
import { NumberField, Toggle } from './ui'

export function SettingsView({
  onTestAlert,
  onPlaces,
}: {
  onTestAlert: () => void
  onPlaces: () => void
}) {
  const store = useStore()
  const { prefs } = store.state
  const { gear } = store.place
  // Only worth saying which place a setting is for once there's more than one.
  const atPlace = store.state.places.length > 1 ? ` · ${store.place.name}` : ''
  const fileRef = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<number | null>(60)
  const [status, setStatus] = useState<string | null>(null)
  const [editingNotes, setEditingNotes] = useState(false)
  const [editingPerSide, setEditingPerSide] = useState(false)

  const breakdown = target === null ? null : plateBreakdown(target, gear.barWeight, gear.plates)

  return (
    <div className="screen">
      <div className="section-title">Where you train</div>
      <div className="card">
        <button className="btn block" onClick={onPlaces}>
          <Icon name="mapPin" size={17} /> {store.place.name}
        </button>
        <button className="btn block" style={{ marginTop: 8 }} onClick={() => setEditingNotes(true)}>
          <Icon name="pencil" size={17} /> Edit exercises
        </button>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Exercises, equipment and last-time numbers belong to the place. Everything else here goes
          with you.
        </p>
      </div>

      <div className="section-title">Rest timer</div>
      <div className="card">
        <div className="setting">
          <label htmlFor="rest">
            Default rest
            <small>Starts automatically when you check a set off</small>
          </label>
          <input
            id="rest"
            type="number"
            inputMode="numeric"
            value={prefs.restSeconds}
            onChange={(e) => store.setPrefs({ restSeconds: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="setting">
          <label htmlFor="sound">Beep when rest ends</label>
          <Toggle on={prefs.soundOn} onChange={(v) => store.setPrefs({ soundOn: v })} />
        </div>
        <div className="setting">
          <label htmlFor="vib">Vibrate when rest ends</label>
          <Toggle on={prefs.vibrateOn} onChange={(v) => store.setPrefs({ vibrateOn: v })} />
        </div>
        <div className="setting">
          <label>
            Keep screen on
            <small>
              While a workout is open. A locked screen is why an alert gets missed — the page
              freezes and the sound never plays.
            </small>
          </label>
          <Toggle on={prefs.keepScreenOn} onChange={(v) => store.setPrefs({ keepScreenOn: v })} />
        </div>
        <button className="btn block" style={{ marginTop: 4 }} onClick={onTestAlert}>
          <Icon name="timer" size={17} /> Play the alert now
        </button>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Turn your volume up and check you'd hear this across a gym.
        </p>
      </div>

      <div className="section-title">Timed holds</div>
      <div className="card">
        <div className="setting">
          <label htmlFor="hold-countdown">
            Get-ready countdown
            <small>Seconds to get onto the bar before it starts counting</small>
          </label>
          <input
            id="hold-countdown"
            type="number"
            inputMode="numeric"
            value={prefs.holdCountdown}
            onChange={(e) =>
              store.setPrefs({ holdCountdown: Math.max(0, Number(e.target.value) || 0) })
            }
          />
        </div>
        <div className="setting">
          <label htmlFor="hold-trim">
            Time to reach the phone
            <small>Seconds knocked off the end, for the walk back to stop it</small>
          </label>
          <input
            id="hold-trim"
            type="number"
            inputMode="numeric"
            value={prefs.holdTrim}
            onChange={(e) => store.setPrefs({ holdTrim: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Either can be 0 to turn it off. The last three seconds of the countdown tick, then a
          higher tone means go — with a buzz too, if vibration is on.
        </p>
      </div>

      <div className="section-title">Progression</div>
      <div className="card">
        <div className="setting">
          <label>
            Rep ceiling
            <small>Clear this many reps and the app suggests going heavier</small>
          </label>
          <input
            type="number"
            inputMode="numeric"
            value={prefs.repCeiling}
            onChange={(e) => store.setPrefs({ repCeiling: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="setting">
          <label>
            Weight jump
            <small>Smallest increase you can actually make (kg){atPlace}</small>
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="0.5"
            value={gear.weightStep}
            onChange={(e) => store.setGear({ weightStep: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="setting">
          <label htmlFor="max-dumbbell">
            Heaviest dumbbell
            <small>Once you're on it, the app suggests more reps instead (kg){atPlace}</small>
          </label>
          <input
            id="max-dumbbell"
            type="number"
            inputMode="decimal"
            step="0.5"
            placeholder="none"
            value={gear.maxDumbbell ?? ''}
            onChange={(e) =>
              store.setGear({ maxDumbbell: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </div>
        <div className="setting">
          <label htmlFor="dumbbell-step">
            Dumbbell jump
            <small>From one pair to the next, if it isn't the weight jump (kg){atPlace}</small>
          </label>
          <input
            id="dumbbell-step"
            type="number"
            inputMode="decimal"
            step="0.5"
            placeholder={String(gear.weightStep)}
            value={gear.dumbbellStep ?? ''}
            onChange={(e) =>
              store.setGear({ dumbbellStep: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </div>
      </div>

      <div className="section-title">Plate calculator{atPlace}</div>
      <div className="card">
        <div className="setting">
          <label>
            Target total
            <small>Bar {gear.barWeight} kg · plates {gear.plates.join(', ')}</small>
          </label>
          <div style={{ width: 110 }}>
            <NumberField value={target} onChange={setTarget} caption="kg" />
          </div>
        </div>
        {breakdown === null ? (
          <div className="small muted">Can't be made with these plates.</div>
        ) : breakdown.length === 0 ? (
          <div className="small muted">Empty bar.</div>
        ) : (
          <>
            <div className="small muted">Per side:</div>
            <div className="plate-vis">
              {breakdown.map((b) => (
                <span key={b.plate}>
                  {b.count} × {b.plate}
                </span>
              ))}
            </div>
          </>
        )}
        <div className="setting" style={{ marginTop: 6 }}>
          <label>Bar weight</label>
          <input
            type="number"
            inputMode="decimal"
            step="0.5"
            value={gear.barWeight}
            onChange={(e) => store.setGear({ barWeight: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="setting">
          <label>
            Plates
            <small>Comma separated, per side</small>
          </label>
          <input
            // Uncontrolled, so switching place has to replace it outright or
            // the old one's plates would be saved onto the new one.
            key={store.place.id}
            type="text"
            style={{ width: 150 }}
            defaultValue={gear.plates.join(', ')}
            onBlur={(e) =>
              store.setGear({
                plates: e.target.value
                  .split(',')
                  .map((v) => Number(v.trim()))
                  .filter((n) => Number.isFinite(n) && n > 0),
              })
            }
          />
        </div>
      </div>

      <DriveCard />

      <div className="section-title">Your data</div>
      <div className="card">
        <p className="small muted" style={{ marginTop: 0 }}>
          Everything lives on this phone only. Back it up now and then — clearing your browser data
          wipes it.
        </p>
        <button className="btn block" onClick={() => downloadBackup(store.state)}>
          <Icon name="download" size={17} /> Export backup
        </button>
        <button className="btn block" style={{ marginTop: 8 }} onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={17} /> Import backup
        </button>
        <button
          className="btn block"
          style={{ marginTop: 8 }}
          disabled={store.state.sessions.length === 0}
          onClick={() => {
            downloadCsv(store.state)
            setStatus(
              `Exported ${countRows(store.state)} rows from ${store.state.sessions.length} workouts.`,
            )
          }}
        >
          <Icon name="layers" size={17} /> Export sets as CSV
        </button>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          One row per set for a spreadsheet — every workout, oldest first. The JSON backup above is
          the one to keep; this one is for looking at.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              store.replaceState(await readBackup(file))
              setStatus('Backup restored.')
            } catch {
              setStatus("That file didn't look like a workout backup.")
            }
            e.target.value = ''
          }}
        />
        <button
          className="btn block"
          style={{ marginTop: 8 }}
          onClick={() => setEditingPerSide(true)}
        >
          <Icon name="layers" size={17} /> Which exercises count twice
        </button>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Dumbbell and one-arm work moves twice what you write down. Tell Workload which is which.
        </p>
        {store.place.id === MAIN && store.place.notes !== undefined ? (
          <p className="tiny muted" style={{ marginBottom: 0 }}>
            You're on notes you edited in the app. Deploying a new{' '}
            <code>notes.ts</code> won't change them — Edit exercises can put you back on it.
          </p>
        ) : null}
        <button
          className="btn block"
          style={{ marginTop: 8 }}
          onClick={() => {
            store.reloadNotes()
            setStatus('Reloaded exercises from notes. Your logged sets are untouched.')
          }}
        >
          <Icon name="refresh" size={17} /> Reload exercises from notes
        </button>
        <button
          className="btn block danger"
          style={{ marginTop: 8 }}
          onClick={() => {
            if (
              confirm(
                'Erase every saved workout and every place, and start over? Export a backup first.',
              )
            ) {
              forgetOriginal()
              store.replaceState(freshState())
              setStatus('Everything reset.')
            }
          }}
        >
          <Icon name="trash" size={17} /> Erase all data
        </button>
        {status ? (
          <p className="small" style={{ color: 'var(--success)' }}>
            {status}
          </p>
        ) : null}
      </div>

      <p className="tiny muted" style={{ textAlign: 'center' }}>
        {plural(store.place.catalog.length, 'exercise')}
        {store.state.places.length > 1 ? ` at ${store.place.name}` : ''} · {store.state.sessions.length} saved workouts
      </p>

      {editingNotes ? <NotesEditor onClose={() => setEditingNotes(false)} /> : null}
      {editingPerSide ? <PerSideEditor onClose={() => setEditingPerSide(false)} /> : null}
    </div>
  )
}
