'use client'

import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { calculateRatings } from '@/lib/ratings'
import { Match, PlayerRating } from '@/lib/types'
import Nav from '@/components/Nav'
import CountUp from '@/components/CountUp'
import styles from './page.module.css'

const MAX_RATING = 16.5
const BASE_K = 0.15
const VETERAN_K = 0.10
const VETERAN_THRESHOLD = 20
const STARTING_RATING = 4.0

function initials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
}

const AVATAR_COLORS = [
  { bg: 'rgba(201,168,76,0.18)', color: '#c9a84c' },
  { bg: 'rgba(74,130,184,0.18)', color: '#4a82b8' },
  { bg: 'rgba(107,189,94,0.18)', color: '#6bbd5e' },
  { bg: 'rgba(200,90,58,0.18)', color: '#c85a3a' },
  { bg: 'rgba(160,110,210,0.18)', color: '#a87ad8' },
  { bg: 'rgba(80,185,165,0.18)', color: '#4db8a8' },
]

function avatarColor(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % AVATAR_COLORS.length
  return AVATAR_COLORS[h]
}

function buildHistory(player: string, matches: Match[]) {
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date))
  const history: { win: boolean; pts: number }[] = []

  const ratings: Record<string, number> = {}
  const recentGames: Record<string, number> = {}
  const gamesPlayed: Record<string, number> = {}

  for (const m of sorted) {
    const all = [m.winner, m.partner1, m.loser, m.partner2]
    all.forEach((p) => {
      if (!(p in ratings)) {
        ratings[p] = STARTING_RATING
        recentGames[p] = 0
        gamesPlayed[p] = 0
      }
    })

    let wg = 0, lg = 0
    for (const s of m.score.split(',')) {
      const parts = s.trim().replace(/\(\d+\)/g, '').replace(/\s*draw\s*/gi, '').split('-').map(Number)
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        wg += parts[0]
        lg += parts[1]
      }
    }

    const isDraw = m.score.toLowerCase().includes('draw') || wg === lg
    const involved = all.includes(player)
    const before = ratings[player]

    // update ratings for all players to keep state correct for future matches
    const total = wg + lg || 1

    if (isDraw) {
      const teamAAvg = (ratings[m.winner] + ratings[m.partner1]) / 2
      const teamBAvg = (ratings[m.loser] + ratings[m.partner2]) / 2
      const midpoint = (teamAAvg + teamBAvg) / 2

      ;[m.winner, m.partner1, m.loser, m.partner2].forEach((p) => {
        const k = gamesPlayed[p] >= VETERAN_THRESHOLD ? VETERAN_K : BASE_K
        ratings[p] = parseFloat((ratings[p] + k * (midpoint - ratings[p])).toFixed(2))
        gamesPlayed[p]++
        const days = Math.floor((Date.now() - new Date(m.date).getTime()) / 86400000)
        if (days <= 60) recentGames[p]++
      })
    } else {
      const winPerf = MAX_RATING * Math.pow(wg / total, 1.2)
      const losePerf = MAX_RATING * Math.pow(lg / total, 1.2)

      ;[m.winner, m.partner1].forEach((p) => {
        const mult = 1 + Math.min(0.30, recentGames[p] * 0.03)
        const k = gamesPlayed[p] >= VETERAN_THRESHOLD ? VETERAN_K : BASE_K
        ratings[p] = parseFloat(Math.min(MAX_RATING, ratings[p] + k * mult * (winPerf - ratings[p])).toFixed(2))
        gamesPlayed[p]++
        const days = Math.floor((Date.now() - new Date(m.date).getTime()) / 86400000)
        if (days <= 60) recentGames[p]++
      })

      ;[m.loser, m.partner2].forEach((p) => {
        const mult = 1 + Math.min(0.30, recentGames[p] * 0.03)
        const k = gamesPlayed[p] >= VETERAN_THRESHOLD ? VETERAN_K : BASE_K
        ratings[p] = parseFloat(Math.max(1.0, ratings[p] + k * (1 / mult) * (losePerf - ratings[p])).toFixed(2))
        gamesPlayed[p]++
        const days = Math.floor((Date.now() - new Date(m.date).getTime()) / 86400000)
        if (days <= 60) recentGames[p]++
      })
    }

    // actual rating delta: a narrow win can lower a rating, a close loss can raise it
    if (involved) {
      const delta = parseFloat((ratings[player] - before).toFixed(2))
      history.push({ win: delta >= 0, pts: Math.abs(delta) })
    }
  }

  return history.slice(-10)
}

type Form = { win: boolean; pts: number }[]

const PLACE_CLASS = [styles.place1, styles.place2, styles.place3]

function signed(n: number) {
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`
}

// ── COURT ─────────────────────────────────────────────────────
// A doubles court to scale (1 unit = 2cm), drawn in line by line on load.
function Court() {
  const lines = [
    'M0 0 H1188 V549 H0 Z', // doubles boundary
    'M0 68.5 H1188', // singles sideline
    'M0 480.5 H1188', // singles sideline
    'M274 68.5 V480.5', // service line
    'M914 68.5 V480.5', // service line
    'M274 274.5 H914', // centre service line
    'M0 274.5 H16', // centre mark
    'M1172 274.5 H1188', // centre mark
  ]
  return (
    <svg className={styles.court} viewBox="-60 -60 1308 669" aria-hidden="true">
      {lines.map((d, i) => (
        <path
          key={i}
          d={d}
          pathLength={1}
          className={styles.courtLine}
          style={{ animationDelay: `${0.15 + i * 0.12}s` }}
        />
      ))}
      <path d="M594 -30 V579" pathLength={1} className={styles.courtNet} />
    </svg>
  )
}

// ── LADDER ROW ────────────────────────────────────────────────
function PlayerRow({
  r,
  index,
  rank,
  form,
  variant,
}: {
  r: PlayerRating
  index: number
  rank?: number
  form?: Form
  variant: 'ranked' | 'provisional' | 'unstarted'
}) {
  const av = avatarColor(r.name)
  const podium = rank !== undefined && rank <= 3 ? PLACE_CLASS[rank - 1] : ''
  return (
    <li
      className={`${styles.row} ${podium ? `${styles.podium} ${podium}` : ''} ${variant !== 'ranked' ? styles.rowMuted : ''}`}
      style={{ animationDelay: `${Math.min(index, 14) * 45}ms` }}
    >
      <div className={styles.rank}>{rank ?? '—'}</div>
      <div className={styles.avatar} style={{ background: av.bg, color: av.color }}>
        {initials(r.name)}
      </div>
      <div className={styles.playerInfo}>
        <div className={styles.playerName}>{r.name}</div>
        {form && form.length > 0 && (
          <div className={styles.form} aria-label="Last 10 rating changes, most recent first">
            {[...form].reverse().map((h, i) => (
              <span
                key={i}
                className={`${styles.formChip} ${h.win ? styles.formUp : styles.formDown}`}
                title={`${h.win ? '+' : '−'}${h.pts.toFixed(2)}`}
              >
                {h.win ? '+' : '−'}{h.pts.toFixed(2)}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className={styles.ratingCol}>
        <div className={styles.rating}>{variant === 'unstarted' ? '4.00' : r.rating.toFixed(2)}</div>
        {variant !== 'unstarted' && (
          <div className={`${styles.delta} ${r.ratingChange >= 0 ? styles.pos : styles.neg}`}>
            {signed(r.ratingChange)}
          </div>
        )}
      </div>
      <div className={styles.games}>{variant === 'unstarted' ? '' : r.gamesPlayed}</div>
    </li>
  )
}

function LadderHead({ left, right }: { left: string; right: string }) {
  return (
    <div className={styles.ladderHead}>
      <span>{left}</span>
      <span className={styles.ladderHeadRight}>
        <span>Rating</span>
        <span className={styles.games}>{right}</span>
      </span>
    </div>
  )
}

// ── LOADING ───────────────────────────────────────────────────
function LoadingState() {
  return (
    <>
      <Nav />
      <main aria-busy="true">
        <div className={styles.hero}>
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <div className={`${styles.skel} ${styles.skelEyebrow}`} />
              <div className={`${styles.skel} ${styles.skelTitle}`} />
              <div className={`${styles.skel} ${styles.skelLine}`} />
            </div>
            <div className={`${styles.skel} ${styles.skelCard}`} />
          </div>
        </div>
        <div className={styles.section}>
          <div className={styles.ladder}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={styles.skelRow}>
                <div className={`${styles.skel} ${styles.skelAvatar}`} />
                <div className={`${styles.skel} ${styles.skelName}`} />
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  )
}

// ── PAGE ──────────────────────────────────────────────────────
export default function HomePage() {
  const players = useQuery(api.players.list)
  const matches = useQuery(api.matches.list)

  if (players === undefined || matches === undefined) return <LoadingState />

  const allRatings = calculateRatings(players, matches)
  const maxGames = Math.max(...allRatings.map(r => r.gamesPlayed), 0)
  const threshold = maxGames * 0.2

  const ratings = allRatings.filter(r => r.gamesPlayed >= threshold && r.gamesPlayed > 0)
  const provisional = allRatings.filter(r => r.gamesPlayed > 0 && r.gamesPlayed < threshold)
  const unstarted = allRatings.filter(r => r.gamesPlayed === 0)

  const history: Record<string, Form> = {}
  players.forEach((p) => { history[p] = buildHistory(p, matches) })

  const thisMonth = matches.filter((m) => {
    const d = new Date(m.date)
    const now = new Date()
    return now.getTime() - d.getTime() < 30 * 24 * 3600 * 1000
  }).length

  const [leader, second, third] = ratings

  return (
    <>
      <Nav />
      <main>
        {/* HERO */}
        <header className={styles.hero}>
          <div className={styles.floodlight} aria-hidden="true" />
          <Court />
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>Kenthurst · New South Wales</p>
              <h1 className={styles.heroTitle}>
                The <em>Flibustiers</em>
              </h1>
              <p className={styles.heroKicker}>Doubles Rankings</p>
              <p className={styles.heroSub}>
                UTR-style doubles ratings with an activity bonus. Play more, climb faster.
              </p>
              <dl className={styles.heroStats}>
                <div>
                  <dt>Players</dt>
                  <dd><CountUp value={players.length} /></dd>
                </div>
                <div>
                  <dt>Matches</dt>
                  <dd><CountUp value={matches.length} delay={100} /></dd>
                </div>
                <div>
                  <dt>Last 30 days</dt>
                  <dd><CountUp value={thisMonth} delay={200} /></dd>
                </div>
              </dl>
            </div>

            {leader && (
              <aside className={styles.champion} aria-label="Current number one">
                <div className={styles.championGlow} aria-hidden="true" />
                <p className={styles.championLabel}>
                  <span className={styles.championMedal} aria-hidden="true">1</span>
                  Current No. 1
                </p>
                <p className={styles.championName}>{leader.name}</p>
                <p className={styles.championRating}>
                  <CountUp value={leader.rating} decimals={2} duration={1600} delay={300} />
                </p>
                <p className={styles.championMeta}>
                  {leader.gamesPlayed} games
                  <span className={leader.ratingChange >= 0 ? styles.pos : styles.neg}>
                    {signed(leader.ratingChange)} latest match day
                  </span>
                </p>
                {(second || third) && (
                  <ol className={styles.chasers} start={2}>
                    {[second, third].filter(Boolean).map((p, i) => (
                      <li key={p.name} className={PLACE_CLASS[i + 1]}>
                        <span className={styles.chaserPlace}>{i + 2}</span>
                        <span className={styles.chaserName}>{p.name}</span>
                        <span className={styles.chaserRating}>{p.rating.toFixed(2)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </aside>
            )}
          </div>
        </header>

        {/* LADDER */}
        <section className={styles.section} aria-labelledby="ladder-title">
          <div className={styles.sectionHeader}>
            <h2 id="ladder-title" className={styles.sectionTitle}>Doubles Ladder</h2>
            <span className={styles.sectionBadge}>UTR-style · Activity bonus</span>
          </div>

          <div className={styles.ladder}>
            <LadderHead left="Player · Form" right="Games" />
            <ol className={styles.rows}>
              {ratings.map((r, i) => (
                <PlayerRow key={r.name} r={r} index={i} rank={i + 1} form={history[r.name]} variant="ranked" />
              ))}
            </ol>
          </div>

          {provisional.length > 0 && (
            <>
              <div className={styles.subHeader}>
                <h3 className={styles.subTitle}>Provisional</h3>
                <p className={styles.subNote}>Fewer than {Math.ceil(threshold)} games played, not yet ranked</p>
              </div>
              <div className={styles.ladder}>
                <LadderHead left="Player · Form" right="Games" />
                <ul className={styles.rows}>
                  {provisional.map((r, i) => (
                    <PlayerRow key={r.name} r={r} index={i} form={history[r.name]} variant="provisional" />
                  ))}
                </ul>
              </div>
            </>
          )}

          {unstarted.length > 0 && (
            <>
              <div className={styles.subHeader}>
                <h3 className={styles.subTitle}>Yet to play</h3>
                <p className={styles.subNote}>Everyone starts at 4.00</p>
              </div>
              <div className={styles.ladder}>
                <ul className={styles.rows}>
                  {unstarted.map((r, i) => (
                    <PlayerRow key={r.name} r={r} index={i} variant="unstarted" />
                  ))}
                </ul>
              </div>
            </>
          )}

          {/* EXPLAINER */}
          <details className={styles.explainer}>
            <summary className={styles.explainerSummary}>
              <span className={styles.explainerTitle}>How ratings are calculated</span>
              <svg className={styles.explainerChevron} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <div className={styles.explainerBody}>
              <p className={styles.explainerText}>
                A UTR-inspired system with an activity bonus that rewards players who show up
                consistently. Your partner&apos;s rating and your own recent activity both influence
                how fast you gain or lose points.
              </p>
              <pre className={styles.formula}>{`Scale        = 1.0 – 16.5  (UTR-style, starting rating 4.0)
Performance  = 16.5 × (gamesWon / totalGames)^1.2
New Rating   = OldRating + K × ActivityMult × (Performance − OldRating)
ActivityMult = 1.0 + min(0.30, matchesLast60Days × 0.03)  →  wins boosted, losses softened
K            = 0.15 (0.10 after 20 games for stability)
Draw         = both pairs move toward midpoint of team averages`}</pre>
              <div className={styles.factorsGrid}>
                <div className={styles.factorCard}>
                  <div className={styles.factorName}>UTR Scale</div>
                  <div className={styles.factorDesc}>Ratings run 1.0 – 16.5. Everyone starts at 4.0. Top club players typically settle between 6 and 10.</div>
                </div>
                <div className={styles.factorCard}>
                  <div className={styles.factorName}>Performance Score</div>
                  <div className={styles.factorDesc}>Based on games won vs lost across all sets. 6-0 is far more rewarding than 7-5. Exponent of 1.2 amplifies dominant wins.</div>
                </div>
                <div className={styles.factorCard}>
                  <div className={styles.factorName}>Activity Bonus</div>
                  <div className={styles.factorDesc}>+3% per match in last 60 days, capped at +30%. Boosts wins and softens losses — regulars benefit most.</div>
                </div>
                <div className={styles.factorCard}>
                  <div className={styles.factorName}>Doubles Split</div>
                  <div className={styles.factorDesc}>Both partners move toward the same performance score. Draws move both pairs toward their combined average.</div>
                </div>
              </div>
            </div>
          </details>
        </section>
      </main>
      <footer className={styles.footer}>
        © 2026 <em>The Kenthurst Flibustiers</em> · Kenthurst, NSW · Play hard, play fair
      </footer>
    </>
  )
}
