'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { calculateRatings } from '@/lib/ratings'
import { Match, PlayerRating } from '@/lib/types'
import { initials, avatarColor } from '@/lib/avatar'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import CountUp from '@/components/CountUp'
import { useSeason } from '@/lib/season'
import SeasonPicker from '@/components/SeasonPicker'
import styles from './analytics.module.css'

const MAX_RATING = 16.5
const BASE_K = 0.15
const VETERAN_K = 0.10
const VETERAN_THRESHOLD = 20
const STARTING_RATING = 4.0

function parseGames(score: string) {
  let wg = 0, lg = 0
  for (const s of score.split(',')) {
    const parts = s.trim().replace(/\(\d+\)/g, '').replace(/\s*draw\s*/gi, '').split('-').map(Number)
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) { wg += parts[0]; lg += parts[1] }
  }
  return { wg, lg }
}

function perf(won: number, lost: number) {
  const total = won + lost
  if (total === 0) return STARTING_RATING
  return MAX_RATING * Math.pow(won / total, 1.2)
}

interface PlayerStats {
  name: string
  wins: number
  losses: number
  draws: number
  winRate: number
  gamesPlayed: number
  totalGamesWon: number
  totalGamesLost: number
  ratingHistory: { date: string; rating: number }[]
  partners: Record<string, { wins: number; losses: number }>
  opponents: Record<string, { wins: number; losses: number }>
  bestWin: { opponent: string; score: string; date: string } | null
  streak: { type: 'W' | 'L' | 'D'; count: number }
}

function buildPlayerStats(player: string, matches: Match[]): PlayerStats {
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date))

  const ratings: Record<string, number> = {}
  const gamesPlayed: Record<string, number> = {}
  const recentGames: Record<string, number> = {}

  const stats: PlayerStats = {
    name: player,
    wins: 0, losses: 0, draws: 0,
    winRate: 0, gamesPlayed: 0,
    totalGamesWon: 0, totalGamesLost: 0,
    ratingHistory: [],
    partners: {}, opponents: {},
    bestWin: null,
    streak: { type: 'W', count: 0 },
  }

  let streakType: 'W' | 'L' | 'D' | null = null
  let streakCount = 0
  let bestMargin = 0

  for (const m of sorted) {
    const all = [m.winner, m.partner1, m.loser, m.partner2]
    all.forEach(p => {
      if (!(p in ratings)) { ratings[p] = STARTING_RATING; gamesPlayed[p] = 0; recentGames[p] = 0 }
    })

    const { wg, lg } = parseGames(m.score)
    const draw = m.score.toLowerCase().includes('draw') || wg === lg
    const involves = all.includes(player)
    const isWinner = [m.winner, m.partner1].includes(player)

    if (involves) {
      const partner = isWinner
        ? (m.winner === player ? m.partner1 : m.winner)
        : (m.loser === player ? m.partner2 : m.loser)
      const opp1 = isWinner ? m.loser : m.winner
      const opp2 = isWinner ? m.partner2 : m.partner1

      if (!stats.partners[partner]) stats.partners[partner] = { wins: 0, losses: 0 }
      ;[opp1, opp2].forEach(o => {
        if (!stats.opponents[o]) stats.opponents[o] = { wins: 0, losses: 0 }
      })

      if (draw) {
        stats.draws++
        stats.totalGamesWon += isWinner ? wg : lg
        stats.totalGamesLost += isWinner ? lg : wg
        if (streakType === 'D') streakCount++
        else { streakType = 'D'; streakCount = 1 }
      } else if (isWinner) {
        stats.wins++
        stats.totalGamesWon += wg
        stats.totalGamesLost += lg
        stats.partners[partner].wins++
        ;[opp1, opp2].forEach(o => stats.opponents[o].wins++)
        const margin = wg - lg
        if (!stats.bestWin || margin > bestMargin) {
          stats.bestWin = { opponent: `${opp1} / ${opp2}`, score: m.score, date: m.date }
          bestMargin = margin
        }
        if (streakType === 'W') streakCount++
        else { streakType = 'W'; streakCount = 1 }
      } else {
        stats.losses++
        stats.totalGamesWon += lg
        stats.totalGamesLost += wg
        stats.partners[partner].losses++
        ;[opp1, opp2].forEach(o => stats.opponents[o].losses++)
        if (streakType === 'L') streakCount++
        else { streakType = 'L'; streakCount = 1 }
      }
      stats.gamesPlayed++
    }

    // update ratings state — must mirror ratings.ts exactly
    const mult = (p: string) => 1 + Math.min(0.30, recentGames[p] * 0.03)
    const k = (p: string) => gamesPlayed[p] >= VETERAN_THRESHOLD ? VETERAN_K : BASE_K
    const days = Math.floor((Date.now() - new Date(m.date).getTime()) / 86400000)
    const isRecent = days <= 60

    if (draw) {
      const tA = (ratings[m.winner] + ratings[m.partner1]) / 2
      const tB = (ratings[m.loser] + ratings[m.partner2]) / 2
      const mid = (tA + tB) / 2
      all.forEach(p => {
        ratings[p] = parseFloat((ratings[p] + k(p) * (mid - ratings[p])).toFixed(2))
        gamesPlayed[p]++
        if (isRecent) recentGames[p]++
      })
    } else {
      const wp = perf(wg, lg), lp = perf(lg, wg)
      ;[m.winner, m.partner1].forEach(p => {
        ratings[p] = parseFloat(Math.min(MAX_RATING, ratings[p] + k(p) * mult(p) * (wp - ratings[p])).toFixed(2))
        gamesPlayed[p]++
        if (isRecent) recentGames[p]++
      })
      ;[m.loser, m.partner2].forEach(p => {
        ratings[p] = parseFloat(Math.max(1.0, ratings[p] + k(p) * (1 / mult(p)) * (lp - ratings[p])).toFixed(2))
        gamesPlayed[p]++
        if (isRecent) recentGames[p]++
      })
    }

    if (involves) {
      stats.ratingHistory.push({ date: m.date, rating: ratings[player] })
    }
  }

  stats.winRate = stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0
  stats.streak = { type: streakType ?? 'W', count: streakCount }
  return stats
}

function buildPairStats(matches: Match[]) {
  const pairs: Record<string, { wins: number; losses: number; draws: number; matches: Match[] }> = {}

  for (const m of matches) {
    const pairKey = [m.winner, m.partner1].sort().join(' / ')
    const loseKey = [m.loser, m.partner2].sort().join(' / ')
    const { wg, lg } = parseGames(m.score)
    const draw = m.score.toLowerCase().includes('draw') || wg === lg

    if (!pairs[pairKey]) pairs[pairKey] = { wins: 0, losses: 0, draws: 0, matches: [] }
    if (!pairs[loseKey]) pairs[loseKey] = { wins: 0, losses: 0, draws: 0, matches: [] }

    if (draw) {
      pairs[pairKey].draws++
      pairs[loseKey].draws++
    } else {
      pairs[pairKey].wins++
      pairs[loseKey].losses++
    }
    pairs[pairKey].matches.push(m)
    if (pairKey !== loseKey) pairs[loseKey].matches.push(m)
  }

  return Object.entries(pairs)
    .map(([pair, s]) => ({
      pair, ...s,
      total: s.wins + s.losses + s.draws,
      winRate: s.wins + s.losses > 0 ? Math.round(s.wins / (s.wins + s.losses) * 100) : 0,
    }))
    .filter(p => p.total >= 1)
    .sort((a, b) => b.total - a.total)
}

// per-match deltas on the player's own latest match day
function getDayBoxes(ratingHistory: { date: string; rating: number }[]): { delta: number }[] {
  if (ratingHistory.length === 0) return []

  const latestDate = ratingHistory[ratingHistory.length - 1].date
  const todayEntries = ratingHistory.filter(h => h.date === latestDate)
  const prevEntry = [...ratingHistory].reverse().find(h => h.date !== latestDate)
  const prevRating = prevEntry?.rating ?? STARTING_RATING

  const boxes: { delta: number }[] = []
  let prev = prevRating
  for (const h of todayEntries) {
    boxes.push({ delta: parseFloat((h.rating - prev).toFixed(2)) })
    prev = h.rating
  }

  return boxes.reverse()
}

// ── HELPERS ───────────────────────────────────────────────────
type Point = { date: string; rating: number }

function fmtDate(d: string, long = false) {
  return new Date(d).toLocaleDateString('en-AU', long
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { day: 'numeric', month: 'short' })
}

function signed(n: number) {
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`
}

const PLACE_CLASS = [styles.place1, styles.place2, styles.place3]

function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const av = avatarColor(name)
  return (
    <span
      className={styles.avatar}
      style={{ background: av.bg, color: av.color, width: size, height: size, fontSize: Math.max(10, size * 0.28) }}
    >
      {initials(name)}
    </span>
  )
}

/** Width of an element in CSS pixels, kept up to date as it resizes. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

function smoothPath(pts: { x: number; y: number }[]) {
  return pts.reduce((d, p, i) => {
    if (i === 0) return `M ${p.x} ${p.y}`
    const prev = pts[i - 1]
    const cx = (prev.x + p.x) / 2
    return `${d} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`
  }, '')
}

// ── SPARKLINE (player cards) ──────────────────────────────────
function Sparkline({ history, uid }: { history: Point[]; uid: string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  if (history.length < 2) return <div className={styles.sparkEmpty}>Rating trend appears after two matches</div>

  const W = Math.max(width, 1)
  const H = 64
  const PAD = 6
  const ratings = history.map(h => h.rating)
  const min = Math.min(...ratings) - 0.3
  const max = Math.max(...ratings) + 0.3
  const range = max - min || 1
  const pts = history.map((h, i) => ({
    x: PAD + (i / (history.length - 1)) * (W - PAD * 2),
    y: PAD + (1 - (h.rating - min) / range) * (H - PAD * 2),
  }))
  const line = smoothPath(pts)
  const last = pts[pts.length - 1]
  const gradId = `spark_${uid.replace(/\W+/g, '_')}`

  return (
    <div ref={ref} className={styles.spark}>
      {width > 0 && (
        <svg width={W} height={H} aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e8cc6e" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#e8cc6e" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L ${last.x} ${H} L ${pts[0].x} ${H} Z`} fill={`url(#${gradId})`} />
          <path d={line} className={styles.sparkLine} />
          <circle cx={last.x} cy={last.y} r="5" className={styles.sparkRing} />
          <circle cx={last.x} cy={last.y} r="3" className={styles.sparkDot} />
        </svg>
      )}
    </div>
  )
}

// ── FULL RATING CHART (player detail) ─────────────────────────
function RatingChart({ history }: { history: Point[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)

  if (history.length < 2) {
    return <div className={styles.chartEmpty}>The rating chart appears after two matches.</div>
  }

  const W = Math.max(width, 1)
  const H = 240
  const PAD = { top: 16, right: 16, bottom: 30, left: 44 }
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom

  const ratings = history.map(h => h.rating)
  const lo = Math.floor((Math.min(...ratings) - 0.25) * 2) / 2
  const hi = Math.ceil((Math.max(...ratings) + 0.25) * 2) / 2
  const range = hi - lo || 1
  const step = range > 4 ? 1 : 0.5
  const ticks: number[] = []
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(parseFloat(t.toFixed(2)))

  const x = (i: number) => PAD.left + (i / (history.length - 1)) * innerW
  const y = (r: number) => PAD.top + (1 - (r - lo) / range) * innerH
  const pts = history.map((h, i) => ({ x: x(i), y: y(h.rating) }))
  const line = smoothPath(pts)

  // a few evenly spaced date labels that won't collide
  const labelCount = Math.max(2, Math.min(6, Math.floor(innerW / 90)))
  const labelIdx = Array.from(new Set(
    Array.from({ length: labelCount }, (_, k) => Math.round((k / (labelCount - 1)) * (history.length - 1)))
  ))

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const i = Math.round(((px - PAD.left) / innerW) * (history.length - 1))
    setHover(Math.max(0, Math.min(history.length - 1, i)))
  }

  const h = hover !== null ? history[hover] : null
  const prev = hover !== null && hover > 0 ? history[hover - 1].rating : STARTING_RATING
  const tipLeft = hover !== null ? Math.min(Math.max(pts[hover].x, 70), W - 70) : 0

  return (
    <div ref={ref} className={styles.chartWrap}>
      {width > 0 && (
        <svg
          width={W}
          height={H}
          className={styles.chart}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={`Rating over ${history.length} matches, from ${history[0].rating.toFixed(2)} to ${history[history.length - 1].rating.toFixed(2)}`}
        >
          <defs>
            <linearGradient id="detailGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e8cc6e" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#e8cc6e" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map(t => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={styles.gridLine} />
              <text x={PAD.left - 10} y={y(t) + 4} textAnchor="end" className={styles.axisText}>{t.toFixed(1)}</text>
            </g>
          ))}

          {labelIdx.map(i => (
            <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === history.length - 1 ? 'end' : 'middle'} className={styles.axisText}>
              {fmtDate(history[i].date)}
            </text>
          ))}

          <path d={`${line} L ${pts[pts.length - 1].x} ${PAD.top + innerH} L ${pts[0].x} ${PAD.top + innerH} Z`} fill="url(#detailGrad)" />
          <path d={line} className={styles.chartLine} />

          {hover !== null && (
            <>
              <line x1={pts[hover].x} x2={pts[hover].x} y1={PAD.top} y2={PAD.top + innerH} className={styles.crosshair} />
              <circle cx={pts[hover].x} cy={pts[hover].y} r="6" className={styles.hoverRing} />
              <circle cx={pts[hover].x} cy={pts[hover].y} r="4" className={styles.hoverDot} />
            </>
          )}
          {hover === null && (
            <>
              <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="6" className={styles.hoverRing} />
              <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="4" className={styles.hoverDot} />
            </>
          )}
        </svg>
      )}

      {h && (
        <div className={styles.tooltip} style={{ left: tipLeft }}>
          <span className={styles.tooltipDate}>{fmtDate(h.date, true)}</span>
          <span className={styles.tooltipValue}>{h.rating.toFixed(2)}</span>
          <span className={h.rating - prev >= 0 ? styles.pos : styles.neg}>{signed(h.rating - prev)}</span>
        </div>
      )}
    </div>
  )
}

function DayChips({ boxes }: { boxes: { delta: number }[] }) {
  if (boxes.length === 0) return null
  return (
    <div className={styles.chips} aria-label="Rating change per match on the latest match day">
      {boxes.map((b, i) => (
        <span key={i} className={`${styles.chip} ${b.delta >= 0 ? styles.chipUp : styles.chipDown}`}>
          {signed(b.delta)}
        </span>
      ))}
    </div>
  )
}

function RecordBar({ wins, losses, draws }: { wins: number; losses: number; draws: number }) {
  const total = wins + losses + draws || 1
  return (
    <div className={styles.recordBar} aria-hidden="true">
      {wins > 0 && <span className={styles.recordWin} style={{ flexGrow: wins / total }} />}
      {draws > 0 && <span className={styles.recordDraw} style={{ flexGrow: draws / total }} />}
      {losses > 0 && <span className={styles.recordLoss} style={{ flexGrow: losses / total }} />}
    </div>
  )
}

// ── HERO ──────────────────────────────────────────────────────
function Hero({ children, eyebrow, picker }: { children?: React.ReactNode; eyebrow?: string; picker?: React.ReactNode }) {
  return (
    <header className={styles.hero}>
      <div className={styles.floodlight} aria-hidden="true" />
      <div className={styles.heroInner}>
        <div className={styles.eyebrowRow}>
          <p className={styles.eyebrow}>{eyebrow ?? 'Club analytics'}</p>
          {picker}
        </div>
        <h1 className={styles.title}>
          By the <em>Numbers</em>
        </h1>
        {children}
      </div>
    </header>
  )
}

// ── PAGE ──────────────────────────────────────────────────────
type Tab = 'players' | 'pairs'

function readUrl(): { tab: Tab; player: string | null } {
  const q = new URLSearchParams(window.location.search)
  return { tab: q.get('tab') === 'pairs' ? 'pairs' : 'players', player: q.get('player') }
}

export default function AnalyticsPage() {
  const players = useQuery(api.players.list)
  const { season, current, seasons, isCurrent, setSeason } = useSeason()
  const matches = useQuery(api.matches.listBySeason, season ? { season } : 'skip')
  const [tab, setTab] = useState<Tab>('players')
  const [selected, setSelected] = useState<string | null>(null)
  const [pairSort, setPairSort] = useState<'played' | 'winrate'>('played')
  // true once we've pushed our own history entry, so "All players" can step back
  const pushed = useRef(false)

  // the selected player and tab live in the URL, so the phone's back button
  // returns to the list and a player's page can be shared
  useEffect(() => {
    const sync = () => {
      const { tab, player } = readUrl()
      setTab(tab)
      setSelected(player)
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  function navigate(next: { tab: Tab; player: string | null }) {
    // start from the current address so the season choice is kept
    const q = new URLSearchParams(window.location.search)
    q.delete('tab')
    q.delete('player')
    if (next.tab === 'pairs') q.set('tab', 'pairs')
    if (next.player) q.set('player', next.player)
    const qs = q.toString()
    window.history.pushState(null, '', qs ? `?${qs}` : window.location.pathname)
    pushed.current = true
    setTab(next.tab)
    setSelected(next.player)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!players || !matches || !season) return (
    <>
      <Nav />
      <main aria-busy="true">
        <Hero />
        <div className={styles.section}>
          <div className={styles.grid}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className={`${styles.skel} ${styles.skelCard}`} />)}
          </div>
        </div>
      </main>
    </>
  )

  const allRatings = calculateRatings(players, matches)
  const active = allRatings.filter(r => r.gamesPlayed > 0)

  // same ranking rule as the home page ladder
  const maxGames = Math.max(...allRatings.map(r => r.gamesPlayed), 0)
  const threshold = maxGames * 0.2
  const rankOf: Record<string, number> = {}
  allRatings
    .filter(r => r.gamesPlayed > 0 && r.gamesPlayed >= threshold)
    .forEach((r, i) => { rankOf[r.name] = i + 1 })

  const statsOf: Record<string, PlayerStats> = {}
  active.forEach(r => { statsOf[r.name] = buildPlayerStats(r.name, matches) })

  const pairStats = buildPairStats(matches)
  const sortedPairs = pairSort === 'played'
    ? pairStats
    : pairStats.filter(p => p.total >= 3).sort((a, b) => b.winRate - a.winRate || b.total - a.total)

  const selectedRating = active.find(r => r.name === selected)
  const selectedStats = selected && selectedRating ? statsOf[selected] : null

  return (
    <>
      <Nav />
      <main>
        <Hero
          eyebrow={`Club analytics · ${season} season`}
          picker={<SeasonPicker seasons={seasons} season={season} current={current} onChange={(s) => {
            // a different season goes back to the player list
            const q = new URLSearchParams(window.location.search)
            q.delete('player')
            window.history.replaceState(null, '', q.toString() ? `?${q}` : window.location.pathname)
            setSelected(null)
            setSeason(s)
          }} />}
        >
          <dl className={styles.stats}>
            <div><dt>Active players</dt><dd><CountUp value={active.length} /></dd></div>
            <div><dt>Pairings</dt><dd><CountUp value={pairStats.length} delay={100} /></dd></div>
            <div><dt>Matches</dt><dd><CountUp value={matches.length} delay={200} /></dd></div>
          </dl>
        </Hero>

        <div className={styles.section}>
          {!selectedStats && (
            <div className={styles.toolbar}>
              <div className={styles.tabs} role="tablist" aria-label="Analytics view">
                <button
                  role="tab"
                  aria-selected={tab === 'players'}
                  className={`${styles.tab} ${tab === 'players' ? styles.tabActive : ''}`}
                  onClick={() => navigate({ tab: 'players', player: null })}
                >
                  Players
                </button>
                <button
                  role="tab"
                  aria-selected={tab === 'pairs'}
                  className={`${styles.tab} ${tab === 'pairs' ? styles.tabActive : ''}`}
                  onClick={() => navigate({ tab: 'pairs', player: null })}
                >
                  Pairs
                </button>
              </div>
              {tab === 'pairs' && (
                <div className={styles.sortGroup} role="group" aria-label="Sort pairs">
                  <button className={`${styles.sortBtn} ${pairSort === 'played' ? styles.sortOn : ''}`} onClick={() => setPairSort('played')}>Most played</button>
                  <button className={`${styles.sortBtn} ${pairSort === 'winrate' ? styles.sortOn : ''}`} onClick={() => setPairSort('winrate')}>Best win rate</button>
                </div>
              )}
            </div>
          )}

          {/* ── PLAYER GRID ── */}
          {tab === 'players' && !selectedStats && (
            <div className={styles.grid}>
              {active.map((r, i) => {
                const stats = statsOf[r.name]
                const rank = rankOf[r.name]
                const podium = rank !== undefined && rank <= 3 ? PLACE_CLASS[rank - 1] : ''
                return (
                  <button
                    key={r.name}
                    className={`${styles.playerCard} ${podium ? `${styles.podium} ${podium}` : ''}`}
                    style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
                    onClick={() => navigate({ tab: 'players', player: r.name })}
                  >
                    <div className={styles.cardTop}>
                      <Avatar name={r.name} />
                      <div className={styles.cardWho}>
                        <span className={styles.cardName}>{r.name}</span>
                        <span className={styles.cardRating}>
                          {r.rating.toFixed(2)}
                          <span className={r.ratingChange >= 0 ? styles.pos : styles.neg}>{signed(r.ratingChange)}</span>
                        </span>
                      </div>
                      {rank !== undefined
                        ? <span className={styles.rank}>{rank}</span>
                        : <span className={styles.provTag}>Provisional</span>}
                    </div>
                    <Sparkline history={stats.ratingHistory} uid={r.name} />
                    <DayChips boxes={getDayBoxes(stats.ratingHistory)} />
                    <div className={styles.cardStats}>
                      <span><b>{stats.wins}</b> W</span>
                      <span><b>{stats.losses}</b> L</span>
                      {stats.draws > 0 && <span><b>{stats.draws}</b> D</span>}
                      <span className={styles.cardStatsRight}><b>{stats.winRate}%</b> wins</span>
                    </div>
                    <RecordBar wins={stats.wins} losses={stats.losses} draws={stats.draws} />
                  </button>
                )
              })}
              {active.length === 0 && (
                <div className={styles.empty}>
                  {isCurrent ? `No matches yet in ${season}. Stats appear after the first match.` : `No matches in ${season}.`}
                </div>
              )}
            </div>
          )}

          {/* ── PLAYER DETAIL ── */}
          {tab === 'players' && selectedStats && selectedRating && (
            <PlayerDetail
              rating={selectedRating}
              stats={selectedStats}
              rank={rankOf[selectedRating.name]}
              onBack={() => pushed.current ? window.history.back() : navigate({ tab: 'players', player: null })}
              onOpen={(name) => statsOf[name] && navigate({ tab: 'players', player: name })}
            />
          )}

          {/* ── PAIRS ── */}
          {tab === 'pairs' && (
            <div className={styles.grid}>
              {sortedPairs.map((p, i) => {
                const [p1, p2] = p.pair.split(' / ')
                return (
                  <article key={p.pair} className={styles.pairCard} style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
                    <div className={styles.cardTop}>
                      <span className={styles.pairAvatars}>
                        <Avatar name={p1} size={36} />
                        <Avatar name={p2} size={36} />
                      </span>
                      <span className={styles.pairNames}>
                        {p1} <span className={styles.amp}>&amp;</span> {p2}
                      </span>
                    </div>
                    <div className={styles.pairFigures}>
                      <span className={styles.pairRate}>{p.winRate}<small>%</small></span>
                      <span className={styles.pairRecord}>
                        {p.wins}–{p.losses}{p.draws > 0 ? `–${p.draws}` : ''}
                        <small>{p.total} {p.total === 1 ? 'match' : 'matches'}</small>
                      </span>
                    </div>
                    <RecordBar wins={p.wins} losses={p.losses} draws={p.draws} />
                  </article>
                )
              })}
              {sortedPairs.length === 0 && (
                <div className={styles.empty}>
                  {pairSort === 'winrate'
                    ? 'No pair has played 3 matches together yet.'
                    : 'No pairs yet. Record a match to get started.'}
                </div>
              )}
            </div>
          )}
          {tab === 'pairs' && pairSort === 'winrate' && sortedPairs.length > 0 && (
            <p className={styles.note}>Pairs with at least 3 matches together. Win rate leaves out draws.</p>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}

// ── PLAYER DETAIL ─────────────────────────────────────────────
function PlayerDetail({
  rating, stats, rank, onBack, onOpen,
}: {
  rating: PlayerRating
  stats: PlayerStats
  rank?: number
  onBack: () => void
  onOpen: (name: string) => void
}) {
  const podium = rank !== undefined && rank <= 3 ? PLACE_CLASS[rank - 1] : ''
  const gamesTotal = stats.totalGamesWon + stats.totalGamesLost
  const gamesPct = gamesTotal > 0 ? Math.round((stats.totalGamesWon / gamesTotal) * 100) : 0
  const streakLabel = { W: 'win', L: 'loss', D: 'draw' }[stats.streak.type]

  const partners = Object.entries(stats.partners)
    .map(([name, r]) => ({ name, ...r, total: r.wins + r.losses }))
    .sort((a, b) => b.total - a.total || b.wins - a.wins)
  const opponents = Object.entries(stats.opponents)
    .map(([name, r]) => ({ name, ...r, total: r.wins + r.losses }))
    .filter(o => o.total > 0)
    .sort((a, b) => b.total - a.total || b.wins - a.wins)
    .slice(0, 6)

  return (
    <div className={styles.detail}>
      <button className={styles.back} onClick={onBack}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        All players
      </button>

      <header className={`${styles.detailHeader} ${podium}`}>
        <Avatar name={rating.name} size={64} />
        <div className={styles.detailWho}>
          <h2 className={styles.detailName}>{rating.name}</h2>
          <p className={styles.detailMeta}>
            {rank !== undefined ? <span className={podium ? styles.detailRankPodium : ''}>No. {rank} on the ladder</span> : 'Provisional'}
            <span>{stats.gamesPlayed} matches</span>
          </p>
        </div>
        <div className={styles.detailRatingBox}>
          <span className={styles.detailRating}>{rating.rating.toFixed(2)}</span>
          <span className={rating.ratingChange >= 0 ? styles.pos : styles.neg}>{signed(rating.ratingChange)} latest match day</span>
        </div>
      </header>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle}>Rating over time</h3>
          {stats.streak.count > 1 && (
            <span className={`${styles.streak} ${stats.streak.type === 'W' ? styles.streakW : stats.streak.type === 'L' ? styles.streakL : styles.streakD}`}>
              {stats.streak.count}-match {streakLabel} streak
            </span>
          )}
        </div>
        <RatingChart history={stats.ratingHistory} />
        <DayChips boxes={getDayBoxes(stats.ratingHistory)} />
        {stats.ratingHistory.length > 0 && (
          <details className={styles.tableToggle}>
            <summary>Show as a table</summary>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead><tr><th>Date</th><th>Rating</th><th>Change</th></tr></thead>
                <tbody>
                  {[...stats.ratingHistory].reverse().map((h, i, arr) => {
                    const prev = arr[i + 1]?.rating ?? STARTING_RATING
                    return (
                      <tr key={i}>
                        <td>{fmtDate(h.date, true)}</td>
                        <td>{h.rating.toFixed(2)}</td>
                        <td className={h.rating - prev >= 0 ? styles.pos : styles.neg}>{signed(h.rating - prev)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>

      <div className={styles.detailGrid}>
        <section className={styles.panel}>
          <h3 className={styles.panelTitle}>Record</h3>
          <div className={styles.bigFigures}>
            <span><b className={styles.pos}>{stats.wins}</b> won</span>
            <span><b className={styles.neg}>{stats.losses}</b> lost</span>
            {stats.draws > 0 && <span><b>{stats.draws}</b> drawn</span>}
          </div>
          <RecordBar wins={stats.wins} losses={stats.losses} draws={stats.draws} />
          <p className={styles.panelNote}>{stats.winRate}% of matches won</p>
        </section>

        <section className={styles.panel}>
          <h3 className={styles.panelTitle}>Games</h3>
          <div className={styles.bigFigures}>
            <span><b className={styles.gold}>{stats.totalGamesWon}</b> won</span>
            <span><b>{stats.totalGamesLost}</b> lost</span>
          </div>
          <div className={styles.recordBar} aria-hidden="true">
            {stats.totalGamesWon > 0 && <span className={styles.recordGold} style={{ flexGrow: stats.totalGamesWon }} />}
            {stats.totalGamesLost > 0 && <span className={styles.recordDraw} style={{ flexGrow: stats.totalGamesLost }} />}
          </div>
          <p className={styles.panelNote}>{gamesTotal > 0 ? `${gamesPct}% of games won` : 'No games yet'}</p>
        </section>
      </div>

      <div className={styles.detailGrid}>
        <section className={styles.panel}>
          <h3 className={styles.panelTitle}>Partners</h3>
          <ul className={styles.people}>
            {partners.map(p => {
              const wr = p.total > 0 ? Math.round((p.wins / p.total) * 100) : 0
              return (
                <li key={p.name}>
                  <button className={styles.person} onClick={() => onOpen(p.name)}>
                    <Avatar name={p.name} size={30} />
                    <span className={styles.personName}>{p.name}</span>
                    <span className={styles.personRecord}>{p.wins}–{p.losses}</span>
                    <span className={styles.miniBar} aria-hidden="true"><span style={{ width: `${wr}%` }} /></span>
                    <span className={styles.personPct}>{p.total > 0 ? `${wr}%` : '—'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section className={styles.panel}>
          <h3 className={styles.panelTitle}>Head to head</h3>
          {opponents.length === 0 ? (
            <p className={styles.panelNote}>No decided matches yet.</p>
          ) : (
            <ul className={styles.people}>
              {opponents.map(o => {
                const wr = Math.round((o.wins / o.total) * 100)
                return (
                  <li key={o.name}>
                    <button className={styles.person} onClick={() => onOpen(o.name)}>
                      <Avatar name={o.name} size={30} />
                      <span className={styles.personName}>{o.name}</span>
                      <span className={styles.personRecord}>{o.wins}–{o.losses}</span>
                      <span className={styles.miniBar} aria-hidden="true"><span style={{ width: `${wr}%` }} /></span>
                      <span className={styles.personPct}>{wr}%</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className={styles.panelNote}>Record against each opponent, most-played first.</p>
        </section>
      </div>

      {stats.bestWin && (
        <section className={`${styles.panel} ${styles.bestWin}`}>
          <h3 className={styles.panelTitle}>Biggest win</h3>
          <p className={styles.bestWinScore}>{stats.bestWin.score}</p>
          <p className={styles.bestWinOpp}>against {stats.bestWin.opponent.replace(' / ', ' & ')}</p>
          <p className={styles.bestWinDate}>{fmtDate(stats.bestWin.date, true)}</p>
        </section>
      )}
    </div>
  )
}
