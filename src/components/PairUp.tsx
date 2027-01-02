'use client'

import { useEffect, useMemo, useState } from 'react'
import { Match } from '@/lib/types'
import { suggestPairs } from '@/lib/pairs'
import { sydneyDay } from '@/lib/courts'
import styles from './PairUp.module.css'

type Picks = { added: string[]; removed: string[] }

function balance(diff: number) {
  if (diff < 0.1) return 'Dead even'
  if (diff < 0.3) return 'Close'
  if (diff < 0.6) return 'Slight edge'
  return 'Uneven'
}

/**
 * Balanced pairs for whoever is here today. Players who have already played
 * today are ticked automatically; anyone else can be tapped in or out.
 */
export default function PairUp({
  players, ratings, matches,
}: {
  players: string[]
  ratings: Record<string, number>
  matches: Match[]
}) {
  const today = sydneyDay()
  const storageKey = `pairup:${today}`
  const todays = useMemo(() => matches.filter((m) => m.date === today), [matches, today])
  const playedToday = useMemo(
    () => new Set(todays.flatMap((m) => [m.winner, m.partner1, m.loser, m.partner2])),
    [todays],
  )

  const [picks, setPicks] = useState<Picks>({ added: [], removed: [] })
  const [courts, setCourts] = useState(3)
  const [seed, setSeed] = useState(0)
  const [option, setOption] = useState(0)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) setPicks(JSON.parse(saved))
    } catch {}
  }, [storageKey])

  const save = (next: Picks) => {
    setPicks(next)
    setOption(0)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch {}
  }

  const present = players.filter(
    (p) => (playedToday.has(p) || picks.added.includes(p)) && !picks.removed.includes(p),
  )
  const isHere = (p: string) => present.includes(p)

  const toggle = (p: string) => {
    const added = picks.added.filter((x) => x !== p)
    const removed = picks.removed.filter((x) => x !== p)
    if (isHere(p)) removed.push(p)
    else added.push(p)
    save({ added, removed })
  }

  const rating = (p: string) => ratings[p] ?? 4
  const maxCourts = Math.min(3, Math.floor(present.length / 4))
  const courtsUsed = Math.max(1, Math.min(courts, maxCourts))

  const options = useMemo(
    () => suggestPairs(present, rating, todays, courtsUsed, seed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [present.join(','), JSON.stringify(ratings), todays, courtsUsed, seed],
  )
  const pick = options[option % Math.max(options.length, 1)]

  const shuffle = () => {
    if (option + 1 < options.length) setOption(option + 1)
    else { setOption(0); setSeed(seed + 1) }
  }

  const byRating = [...players].sort((x, y) => rating(y) - rating(x) || x.localeCompare(y))

  return (
    <section className={styles.section} aria-labelledby="pairup-title">
      <div className={styles.header}>
        <h2 id="pairup-title" className={styles.title}>Balanced <em>pairs</em></h2>
        <span className={styles.badge}>Today</span>
      </div>
      <p className={styles.intro}>
        {todays.length > 0
          ? `Using ratings as they stand after today's ${todays.length} ${todays.length === 1 ? 'match' : 'matches'}. Everyone who has played today is ticked; tap anyone who has left or just arrived.`
          : "Tap who's here. Pairs use the current ladder ratings; once today's first matches are recorded, the ratings update and today's players are ticked automatically."}
      </p>

      <div className={styles.card}>
        <div className={styles.pickerHead}>
          <span className={styles.label}>Who&apos;s here</span>
          <span className={styles.count}>{present.length} {present.length === 1 ? 'player' : 'players'}</span>
        </div>
        <div className={styles.chips}>
          {byRating.map((p) => (
            <button
              key={p}
              type="button"
              className={`${styles.chip} ${isHere(p) ? styles.chipOn : ''}`}
              aria-pressed={isHere(p)}
              onClick={() => toggle(p)}
            >
              {p}
              <span className={styles.chipRating}>{rating(p).toFixed(2)}</span>
            </button>
          ))}
        </div>

        {maxCourts > 1 && (
          <div className={styles.courtsRow}>
            <span className={styles.label}>Courts</span>
            <div className={styles.segmented} role="group" aria-label="Number of courts">
              {Array.from({ length: maxCourts }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n === courtsUsed ? styles.segOn : ''}
                  aria-pressed={n === courtsUsed}
                  onClick={() => { setCourts(n); setOption(0) }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {present.length < 4 ? (
        <p className={styles.empty}>Pick at least 4 players to get a suggestion.</p>
      ) : pick ? (
        <>
          <div className={styles.courts}>
            {pick.courts.map((c, i) => (
              <article key={i} className={styles.court}>
                <div className={styles.courtHead}>
                  <span className={styles.courtName}>Court {i + 1}</span>
                  <span className={`${styles.balance} ${c.diff < 0.3 ? styles.balanceGood : ''}`}>
                    {balance(c.diff)} · {c.diff.toFixed(2)}
                  </span>
                </div>
                {[{ team: c.a, r: c.ra }, { team: c.b, r: c.rb }].map(({ team, r }, j) => (
                  <div key={j} className={styles.team}>
                    <span className={styles.names}>
                      {team[0]} <span className={styles.amp}>&amp;</span> {team[1]}
                    </span>
                    <span className={styles.teamRating}>{r.toFixed(2)}</span>
                  </div>
                ))}
              </article>
            ))}
          </div>
          <div className={styles.footer}>
            <p className={styles.sitting}>
              {pick.sitting.length > 0
                ? <>Sitting out: <strong>{pick.sitting.join(', ')}</strong></>
                : 'Everyone plays'}
            </p>
            <button type="button" className={styles.shuffle} onClick={shuffle}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Another option
            </button>
          </div>
        </>
      ) : null}
    </section>
  )
}
