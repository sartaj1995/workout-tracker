import { useState } from 'react'
import { plural, relativeDay, startOfDay } from '../lib/calc'
import { dayLabel, daysAt, placeIdOf, placeOf } from '../lib/places'
import { resolveDay } from '../lib/plan'
import { useStore } from '../lib/store'
import type { DayId, Session } from '../lib/types'
import type { DAYS } from '../data/parse'
import { DAY_COLOR, DAY_SHORT } from '../lib/theme'
import { BackupNudge } from './BackupNudge'
import { Disclosure } from './Disclosure'
import { Icon } from './Icon'
import { LogActivity } from './LogActivity'

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function Home({
  onOpenDay,
  onResume,
}: {
  onOpenDay: (day: DayId) => void
  onResume: () => void
}) {
  const store = useStore()
  const { sessions, activities, active } = store.state
  const [logging, setLogging] = useState(false)

  // Wherever it was. The rotation follows you between places: a Push day in
  // one city still makes Pull the one that's due in the next.
  const lastOf = (day: DayId) => sessions.find((s) => s.day === day)
  const awayAt = (session: Session) =>
    placeIdOf(session) === store.place.id
      ? null
      : placeOf(store.state, session)?.name

  // The rotation leads with whichever day you've left longest. Substitute days
  // sit outside it entirely: they never claim the slot, and leaving one alone
  // never makes it overdue. A day with no exercises has nothing to train.
  // One with no heading in this place's notes isn't a day here at all.
  const days = daysAt(store.place).filter((d) => d.id in store.place.dayPlan)
  const rotation = days.filter((d) => d.rotation)
  const substitutes = days.filter((d) => !d.rotation)
  const ready = rotation.filter((d) => resolveDay(store.place, d.id, false).length > 0)
  const due = [...ready].sort((a, b) => (lastOf(a.id)?.startedAt ?? 0) - (lastOf(b.id)?.startedAt ?? 0))[0]
  const showNext = sessions.length > 0 && !active

  // Everything you did counts towards the week and the streak, whether or not
  // it was one of the tracked gym days.
  const allTraining = [...sessions.map((s) => s.startedAt), ...activities.map((a) => a.at)]
  const thisWeek = allTraining.filter((at) => at > Date.now() - 7 * 86400000).length
  const streak = countStreak(allTraining)

  // Last seven days, oldest first, so today sits on the right.
  const week = Array.from({ length: 7 }, (_, i) => {
    const at = startOfDay(Date.now() - (6 - i) * 86400000)
    const session = sessions.find((s) => startOfDay(s.startedAt) === at)
    const activity = activities.find((a) => startOfDay(a.at) === at)
    return {
      at,
      day: session?.day ?? null,
      label: session ? dayLabel(placeOf(store.state, session), session.day) : null,
      activity: session ? null : (activity ?? null),
    }
  })

  const dayCard = (d: (typeof DAYS)[number]) => {
    const last = lastOf(d.id)
    const away = last ? awayAt(last) : null
    const count = resolveDay(store.place, d.id, false).length
    const extras = resolveDay(store.place, d.id, true).length
    const isNext = showNext && due?.id === d.id
    const empty = count === 0 && extras === 0
    return (
      <button
        key={d.id}
        className={`day-card${isNext ? ' day-card--next' : ''}`}
        style={{ '--dc': DAY_COLOR[d.id] } as React.CSSProperties}
        onClick={() => onOpenDay(d.id)}
      >
        <span className="day-card__rail" />
        <span className="day-card__body">
          {isNext ? (
            <span className="badge">
              <Icon name="flame" size={12} /> Up next
            </span>
          ) : null}
          <span className="day-card__name">{dayLabel(store.place, d.id)}</span>
          <span className="day-card__meta">
            {empty ? 'Not set up yet' : plural(count, 'exercise')}
            {!empty && extras ? ` · ${extras} extra` : ''}
          </span>
          <span className="day-card__last">
            {empty
              ? `Nothing for ${store.place.name} yet`
              : last
                ? `Last trained ${relativeDay(last.startedAt)}${away ? ` · ${away}` : ''}`
                : 'Not trained yet'}
          </span>
        </span>
        <span className="day-card__go">
          <Icon name="chevronRight" size={22} />
        </span>
      </button>
    )
  }

  return (
    <div className="screen">
      <BackupNudge />

      {active ? (
        <button className="resume" onClick={onResume}>
          <span className="resume__dot" />
          <span className="resume__body">
            <span className="resume__title">
              {dayLabel(store.place, active.day)} workout in progress
            </span>
            <span className="resume__meta">
              {plural(
                active.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0),
                'set',
              )}{' '}
              logged · started {relativeDay(active.startedAt)}
            </span>
          </span>
          <Icon name="chevronRight" />
        </button>
      ) : null}

      <p className="section-title">Choose your session</p>
      <div className="day-grid">{rotation.map(dayCard)}</div>

      {/* Reached for occasionally, so it stays folded away rather than pushing
          the week and the stats below the fold every time. */}
      {substitutes.length ? (
        <Disclosure label="Short on time">
          <div className="day-grid">{substitutes.map(dayCard)}</div>
          <p className="tiny muted" style={{ marginTop: 'var(--s-2)', marginBottom: 0 }}>
            Swap one of these in for a rotation day. It doesn't change what's up next.
          </p>
        </Disclosure>
      ) : null}

      <p className="section-title">This week</p>
      <div className="week-strip">
        {week.map((d) => {
          const isToday = d.at === startOfDay(Date.now())
          const { label } = d
          return (
            <div
              key={d.at}
              className={`week-day${d.day || d.activity ? ' week-day--done' : ''}${isToday ? ' week-day--today' : ''}`}
              style={
                d.day
                  ? ({ '--dc': DAY_COLOR[d.day] } as React.CSSProperties)
                  : d.activity
                    ? ({ '--dc': 'var(--activity)' } as React.CSSProperties)
                    : undefined
              }
              title={
                label
                  ? `${label} on ${new Date(d.at).toDateString()}`
                  : d.activity
                    ? `${d.activity.name} on ${new Date(d.at).toDateString()}`
                    : 'Rest day'
              }
            >
              <span className="week-day__label">{WEEKDAY[new Date(d.at).getDay()]}</span>
              <span
                className="week-day__mark"
                aria-label={label ? `${label} day` : d.activity ? d.activity.name : 'Rest day'}
              >
                {d.day ? DAY_SHORT[d.day] : d.activity ? d.activity.name.slice(0, 2) : ''}
              </span>
            </div>
          )
        })}
      </div>

      {/* Sits under the week strip, where the gap you're filling is visible. */}
      <button
        className="btn block ghost"
        style={{ marginBottom: 'var(--s-3)' }}
        onClick={() => setLogging(true)}
      >
        <Icon name="plus" size={17} /> Log another activity
      </button>

      <div className="stat-grid">
        <div className="stat">
          <b>{allTraining.length}</b>
          <span>sessions</span>
        </div>
        <div className="stat">
          <b>{thisWeek}</b>
          <span>this week</span>
        </div>
        <div className="stat">
          <b>{streak}</b>
          <span>week streak</span>
        </div>
      </div>

      {logging ? <LogActivity onClose={() => setLogging(false)} /> : null}

      {sessions.length === 0 ? (
        <p className="empty">
          Your notes are already loaded. Open a day to look through it — nothing starts recording
          until you tap Start workout.
        </p>
      ) : null}
    </div>
  )
}

/** Consecutive weeks (counting back from this one) with at least one workout. */
function countStreak(times: number[]): number {
  if (times.length === 0) return 0
  const weekOf = (ts: number) => Math.floor(startOfDay(ts) / (7 * 86400000))
  const weeks = new Set(times.map(weekOf))
  let week = weekOf(Date.now())
  if (!weeks.has(week)) week -= 1
  let streak = 0
  while (weeks.has(week)) {
    streak += 1
    week -= 1
  }
  return streak
}
