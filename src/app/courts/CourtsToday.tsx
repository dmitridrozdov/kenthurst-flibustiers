'use client'

import { useEffect, useState } from 'react'
import {
  CourtDay, Court, Venue, clock, feedUrls, freeWindows, parseCourtDay, sydneyDay, sydneyMinutes, toMin,
} from '@/lib/courts'
import styles from './CourtsToday.module.css'

const REFRESH_MS = 5 * 60 * 1000

async function loadCourts(venueId: number): Promise<CourtDay> {
  // normally from our own Sydney route, which shares one copy every 15 minutes
  try {
    const res = await fetch(`/api/courts?venue=${venueId}`, { cache: 'no-store' })
    if (res.ok) return await res.json()
  } catch {}
  // fallback: read the public feed straight from the browser, keeping only the times
  const day = sydneyDay()
  const urls = feedUrls(venueId, day)
  const [b, h] = await Promise.all([fetch(urls.bookings), fetch(urls.hours)])
  if (!b.ok || !h.ok) throw new Error('Booking site unavailable')
  return parseCourtDay(venueId, day, await b.json(), await h.json())
}

const shortName = (c: Court) => c.name.replace(/^Tennis\s+/i, '')

export default function CourtsToday({ venue }: { venue: Venue }) {
  const [data, setData] = useState<CourtDay | null>(null)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(() => sydneyMinutes())

  useEffect(() => {
    let alive = true
    const load = () =>
      loadCourts(venue.id)
        .then(d => { if (alive) { setData(d); setFailed(false) } })
        .catch(() => { if (alive) setFailed(true) })
    load()
    const refresh = setInterval(load, REFRESH_MS)
    const tick = setInterval(() => setNow(sydneyMinutes()), 30 * 1000)
    return () => { alive = false; clearInterval(refresh); clearInterval(tick) }
  }, [venue.id])

  if (!data) {
    return (
      <section className={styles.card} aria-busy={!failed} aria-label={`${venue.name} court bookings today`}>
        <Header venue={venue} title={failed ? 'Bookings unavailable right now' : 'Checking the courts…'} />
        {failed ? (
          <p className={styles.note}>
            The Hills Shire booking site didn&apos;t answer. <a href={venue.page} target="_blank" rel="noopener noreferrer">See bookings there ↗</a>
          </p>
        ) : (
          <div className={styles.skeleton} />
        )}
      </section>
    )
  }

  const open = data.courts.filter(c => c.open && c.close)
  const dayStart = Math.min(...open.map(c => toMin(c.open!)), 7 * 60)
  const dayEnd = Math.max(...open.map(c => toMin(c.close!)), 22 * 60)
  const span = dayEnd - dayStart
  const pct = (m: number) => `${((Math.min(Math.max(m, dayStart), dayEnd) - dayStart) / span) * 100}%`
  const isToday = data.day === sydneyDay()
  const nowIn = isToday && now >= dayStart && now <= dayEnd

  // headline: what's free right now, or when the courts open
  const freeNow = open.filter(c =>
    toMin(c.open!) <= now && now < toMin(c.close!) &&
    !c.slots.some(s => toMin(s.start) <= now && now < toMin(s.end)),
  )
  const upcoming = open
    .flatMap(c => freeWindows(c).map(w => ({ court: c, from: Math.max(w.from, now), to: w.to })))
    .filter(w => w.to - w.from >= 30)
    .sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from))

  let title: string
  let sub: string | null = null
  if (open.length === 0) title = 'Courts closed today'
  else if (now < dayStart) {
    title = `Courts open at ${clock(dayStart)}`
    sub = `${open.filter(c => c.slots.length === 0).length} of ${open.length} courts have no bookings yet today`
  } else if (now >= dayEnd) title = 'Courts closed for the night'
  else {
    title = `${freeNow.length} of ${open.length} courts free now`
    const next = upcoming[0]
    if (next) {
      sub = next.from <= now
        ? `${shortName(next.court)} is free until ${clock(next.to)}`
        : `Next free: ${shortName(next.court)} from ${clock(next.from)} to ${clock(next.to)}`
    } else sub = 'Fully booked for the rest of today'
  }

  // hour labels that fit: every 3 hours, always including opening and closing
  const ticks: number[] = []
  for (let m = Math.ceil(dayStart / 60) * 60; m <= dayEnd; m += 60) ticks.push(m)

  return (
    <section className={styles.card} aria-label={`${venue.name} court bookings today`}>
      <Header venue={venue} title={title} sub={sub} />

      <div className={styles.chart} role="img" aria-label={`${title}. ${sub ?? ''}`}>
        <div className={styles.axis} aria-hidden="true">
          {ticks.map(m => (
            <span
              key={m}
              className={`${styles.tick} ${((m - dayStart) % 180 === 0 || m === dayEnd) && !(nowIn && Math.abs(m - now) < 50) ? styles.tickLabel : ''}`}
              style={{ left: pct(m) }}
            >
              <span>{clock(m)}</span>
            </span>
          ))}
        </div>

        <ul className={styles.rows}>
          {data.courts.map((c, i) => {
            const closed = !c.open || !c.close
            const busyNow = !closed && c.slots.some(s => toMin(s.start) <= now && now < toMin(s.end))
            return (
              <li key={c.id} className={styles.row} style={{ animationDelay: `${i * 50}ms` }}>
                <span className={styles.court}>
                  <span className={`${styles.dot} ${closed ? styles.dotClosed : busyNow ? styles.dotBusy : styles.dotFree}`} aria-hidden="true" />
                  {shortName(c)}
                </span>
                <span className={`${styles.track} ${closed ? styles.trackClosed : ''}`}>
                  {!closed && (
                    <>
                      <span className={styles.openSpan} style={{ left: pct(toMin(c.open!)), right: `calc(100% - ${pct(toMin(c.close!))})` }} />
                      {c.slots.map((s, j) => (
                        <span
                          key={j}
                          className={`${styles.block} ${s.kind === 'closed' ? styles.blockClosed : ''} ${isToday && toMin(s.end) <= now ? styles.blockPast : ''}`}
                          style={{ left: pct(toMin(s.start)), width: `calc(${pct(toMin(s.end))} - ${pct(toMin(s.start))})` }}
                          title={`${shortName(c)}: ${s.kind === 'closed' ? 'unavailable' : 'booked'} ${clock(toMin(s.start))}–${clock(toMin(s.end))}`}
                        />
                      ))}
                    </>
                  )}
                  {nowIn && <span className={styles.past} style={{ width: pct(now) }} aria-hidden="true" />}
                </span>
              </li>
            )
          })}
        </ul>

        {nowIn && (
          <div className={styles.nowLayer} aria-hidden="true">
            <span className={styles.nowLine} style={{ left: pct(now) }}>
              <span className={styles.nowTag}>now</span>
            </span>
          </div>
        )}
      </div>

      <div className={styles.foot}>
        <ul className={styles.legend}>
          <li><span className={`${styles.swatch} ${styles.swatchFree}`} /> Free</li>
          <li><span className={`${styles.swatch} ${styles.swatchBooked}`} /> Booked</li>
          {nowIn && <li><span className={`${styles.swatch} ${styles.swatchNow}`} /> Now</li>}
        </ul>
        <a className={styles.book} href={venue.page} target="_blank" rel="noopener noreferrer">
          Book on Hills Shire ↗
        </a>
      </div>

      <details className={styles.list}>
        <summary>Free times by court</summary>
        <ul>
          {data.courts.map(c => {
            const windows = freeWindows(c)
              .map(w => ({ from: isToday ? Math.max(w.from, now) : w.from, to: w.to }))
              .filter(w => w.to - w.from >= 30)
            return (
              <li key={c.id}>
                <b>{shortName(c)}</b>{' '}
                {!c.open ? 'closed today' : windows.length === 0 ? 'no free time left today' : windows.map(w => `${clock(w.from)}–${clock(w.to)}`).join(', ')}
              </li>
            )
          })}
        </ul>
      </details>
    </section>
  )
}

function Header({ venue, title, sub }: { venue: Venue; title: string; sub?: string | null }) {
  return (
    <header className={styles.head}>
      <p className={styles.eyebrow}>{venue.name} · today</p>
      <h2 className={styles.title}>{title}</h2>
      {sub && <p className={styles.sub}>{sub}</p>}
    </header>
  )
}
