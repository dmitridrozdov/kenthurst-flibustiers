'use client'

import { useState } from 'react'
import { Match } from '@/lib/types'
import type { MatchChange } from '@/lib/ladder'
import styles from '../app/results/results.module.css'

type SetScore = { a: number; b: number; tiebreak?: number }

export function parseSets(score: string): SetScore[] {
  const sets: SetScore[] = []
  for (const raw of score.split(',')) {
    const tb = raw.match(/\((\d+)\)/)
    const clean = raw.trim().replace(/\(\d+\)/g, '').replace(/\s*draw\s*/gi, '')
    const parts = clean.split('-').map(Number)
    if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) continue
    sets.push({ a: parts[0], b: parts[1], tiebreak: tb ? Number(tb[1]) : undefined })
  }
  return sets
}

export function isDrawn(m: Match, sets: SetScore[]) {
  const a = sets.reduce((n, s) => n + s.a, 0)
  const b = sets.reduce((n, s) => n + s.b, 0)
  return /draw/i.test(m.score) || a === b
}

function formatDate(dateStr: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(dateStr).toLocaleDateString('en-AU', opts)
}

function matchKey(m: Match, i: number) {
  return m._id ?? m.id ?? `${m.date}-${i}`
}

type Changes = Record<string, Record<string, MatchChange>>

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(2)

// ── RATING CHANGES ────────────────────────────────────────────
function RatingChanges({ m, changes }: { m: Match; changes: Record<string, MatchChange> }) {
  const row = (name: string) => {
    const c = changes[name]
    if (!c) return null
    const dir = c.delta > 0 ? styles.up : c.delta < 0 ? styles.down : ''
    return (
      <div key={name} className={styles.change}>
        <dt className={styles.changeName}>{name}</dt>
        <dd className={styles.changeFromTo}>
          {c.before.toFixed(2)} <span aria-label="to">→</span> <span className={styles.changeAfter}>{c.after.toFixed(2)}</span>
        </dd>
        <dd className={`${styles.changeDelta} ${dir}`}>
          <span aria-hidden="true">{c.delta > 0 ? '▲' : c.delta < 0 ? '▼' : '•'}</span> {signed(c.delta)}
        </dd>
        {c.match !== undefined && (
          <dd className={styles.changeMatch} title="This player's rating for this match alone">
            played {c.match.toFixed(2)}
          </dd>
        )}
      </div>
    )
  }
  return (
    <dl className={styles.changes} aria-label="Rating changes">
      <div className={styles.changeTeam}>{[m.winner, m.partner1].map(row)}</div>
      <div className={styles.changeTeam}>{[m.loser, m.partner2].map(row)}</div>
    </dl>
  )
}

// ── SCOREBOARD CARD ───────────────────────────────────────────
export function MatchCard({ m, index, changes }: { m: Match; index: number; changes?: Record<string, MatchChange> }) {
  const sets = parseSets(m.score)
  const draw = isDrawn(m, sets)

  const team = (side: 'a' | 'b') => {
    const names = side === 'a' ? [m.winner, m.partner1] : [m.loser, m.partner2]
    const won = !draw && side === 'a'
    return (
      <div className={`${styles.team} ${won ? styles.teamWon : ''} ${draw ? styles.teamDraw : ''}`}>
        <span className={styles.teamMark} aria-hidden="true" />
        <span className={styles.teamNames}>
          {names[0]} <span className={styles.amp}>&amp;</span> {names[1]}
        </span>
        {sets.map((s, i) => {
          const mine = side === 'a' ? s.a : s.b
          const theirs = side === 'a' ? s.b : s.a
          // the tiebreak points belong to whoever lost the set
          const tb = s.tiebreak !== undefined && mine < theirs ? s.tiebreak : undefined
          return (
            <span key={i} className={`${styles.set} ${mine > theirs ? styles.setWon : ''}`}>
              {mine}
              {tb !== undefined && <sup className={styles.tiebreak}>{tb}</sup>}
            </span>
          )
        })}
      </div>
    )
  }

  return (
    <article
      className={styles.card}
      style={{ animationDelay: `${Math.min(index, 10) * 50}ms`, ['--sets' as string]: Math.max(sets.length, 1) }}
      aria-label={`${m.winner} and ${m.partner1} ${draw ? 'drew with' : 'beat'} ${m.loser} and ${m.partner2}, ${m.score}`}
    >
      <div className={styles.cardMeta}>
        <span className={`${styles.surface} ${styles[`surface${m.surface}`] ?? ''}`}>{m.surface}</span>
        {draw && <span className={styles.drawTag}>Draw</span>}
      </div>
      <div className={styles.board}>
        {team('a')}
        {team('b')}
      </div>
      {changes && <RatingChanges m={m} changes={changes} />}
    </article>
  )
}

function MatchDay({ date, matches, featured, changes }: { date: string; matches: Match[]; featured?: boolean; changes?: Changes }) {
  return (
    <section className={styles.day}>
      <header className={styles.dayHeader}>
        {featured && <span className={styles.dayKicker}>Latest match day</span>}
        <h2 className={featured ? styles.dayTitleFeatured : styles.dayTitle}>
          {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        </h2>
        <span className={styles.dayCount}>
          {matches.length} {matches.length === 1 ? 'match' : 'matches'}
        </span>
      </header>
      <div className={styles.grid}>
        {matches.map((m, i) => <MatchCard key={matchKey(m, i)} m={m} index={i} changes={m._id ? changes?.[m._id] : undefined} />)}
      </div>
    </section>
  )
}

export default function ResultsList({
  latest, previous, season, isCurrent = true, changes,
}: {
  latest: Match[]
  previous: Match[]
  season?: string
  isCurrent?: boolean
  changes?: Changes
}) {
  const [open, setOpen] = useState(false)

  const previousDays = Object.entries(
    previous.reduce((acc, m) => {
      ;(acc[m.date] ??= []).push(m)
      return acc
    }, {} as Record<string, Match[]>)
  ).sort(([a], [b]) => b.localeCompare(a))

  // month headings for the archive, e.g. "November 2026"
  let lastMonth = ''

  return (
    <>
      {latest.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>
            {isCurrent ? `No matches yet${season ? ` in ${season}` : ''}` : `No matches in ${season}`}
          </p>
          <p>{isCurrent ? 'Record the first result of the season and it will appear here.' : 'Nothing was recorded this season.'}</p>
        </div>
      ) : (
        <MatchDay date={latest[0].date} matches={latest} featured changes={changes} />
      )}

      {previousDays.length > 0 && (
        <div className={styles.archive}>
          <button
            className={styles.toggle}
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
          >
            <span>
              <span className={styles.toggleTitle}>Previous match days</span>
              <span className={styles.toggleCount}>
                {previousDays.length} days · {previous.length} matches
              </span>
            </span>
            <svg className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {open && (
            <div className={styles.archiveList}>
              {previousDays.map(([date, ms]) => {
                const month = formatDate(date, { month: 'long', year: 'numeric' })
                const showMonth = month !== lastMonth
                lastMonth = month
                return (
                  <div key={date}>
                    {showMonth && <h3 className={styles.month}>{month}</h3>}
                    <MatchDay date={date} matches={ms} changes={changes} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </>
  )
}
