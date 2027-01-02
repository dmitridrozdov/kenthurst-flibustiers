'use client'

import { PlayerRating } from '@/lib/types'
import { UTR, splitLadder } from '@/lib/ladder'
import { useLadders } from '@/lib/useLadders'
import Nav from '@/components/Nav'
import CountUp from '@/components/CountUp'
import Footer from '@/components/Footer'
import PairUp from '@/components/PairUp'
import { initials, avatarColor } from '@/lib/avatar'
import SeasonPicker from '@/components/SeasonPicker'
import Link from 'next/link'
import styles from './page.module.css'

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
          <div className={styles.form} aria-label="Rating change from each match on the latest match day">
            {form.map((h, i) => (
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
        <div className={styles.rating}>{r.rating.toFixed(2)}</div>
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
  const { players, matches: allMatches, ladderFor, season, current, seasons, previous, isCurrent, setSeason } = useLadders()

  if (!players || !allMatches || !ladderFor || !season) return <LoadingState />

  const matches = allMatches.filter(m => m.season === season)
  const ladder = ladderFor(season)
  const { ranked: ratings, provisional, unstarted, threshold } = splitLadder(ladder.ratings)

  // the boxes show each match's rating change on the latest match day only
  const history: Record<string, Form> = {}
  for (const [name, points] of Object.entries(ladder.history)) {
    history[name] = points
      .filter(p => p.date === ladder.latestDate)
      .map(p => ({ win: p.delta >= 0, pts: Math.abs(p.delta) }))
  }
  const latestLabel = ladder.latestDate
    ? new Date(ladder.latestDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
    : null

  const thisMonth = matches.filter((m) => {
    const d = new Date(m.date)
    const now = new Date()
    return now.getTime() - d.getTime() < 30 * 24 * 3600 * 1000
  }).length

  const [leader, second, third] = ratings
  const matchDays = new Set(matches.map(m => m.date)).size

  // when a new season has no matches yet, show last season's champion instead
  const lastChampion = isCurrent && previous && matches.length === 0
    ? splitLadder(ladderFor(previous).ratings).ranked[0]
    : undefined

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
              <div className={styles.eyebrowRow}>
                <p className={styles.eyebrow}>{season} season · Kenthurst, NSW</p>
                <SeasonPicker seasons={seasons} season={season} current={current} onChange={setSeason} />
              </div>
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
                {isCurrent ? (
                  <div>
                    <dt>Last 30 days</dt>
                    <dd><CountUp value={thisMonth} delay={200} /></dd>
                  </div>
                ) : (
                  <div>
                    <dt>Match days</dt>
                    <dd><CountUp value={matchDays} delay={200} /></dd>
                  </div>
                )}
              </dl>
            </div>

            {leader && (
              <aside className={styles.champion} aria-label={isCurrent ? 'Current number one' : `${season} champion`}>
                <p className={styles.championLabel}>
                  <span className={styles.championMedal} aria-hidden="true">1</span>
                  {isCurrent ? 'Current No. 1' : `${season} champion`}
                </p>
                <p className={styles.championName}>{leader.name}</p>
                <p className={styles.championRating}>
                  <CountUp value={leader.rating} decimals={2} duration={1600} delay={300} />
                </p>
                <p className={styles.championMeta}>
                  {leader.gamesPlayed} games
                  {isCurrent && (
                    <span className={leader.ratingChange >= 0 ? styles.pos : styles.neg}>
                      {signed(leader.ratingChange)} latest match day
                    </span>
                  )}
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

            {!leader && lastChampion && previous && (
              <aside className={styles.champion} aria-label={`${previous} champion`}>
                <p className={styles.championLabel}>
                  <span className={styles.championMedal} aria-hidden="true">1</span>
                  {previous} champion
                </p>
                <p className={styles.championName}>{lastChampion.name}</p>
                <p className={styles.championRating}>{lastChampion.rating.toFixed(2)}</p>
                <p className={styles.championMeta}>Final rating · {lastChampion.gamesPlayed} games</p>
                <button className={styles.championLink} onClick={() => setSeason(previous)}>
                  See the {previous} final ladder →
                </button>
              </aside>
            )}
          </div>
        </header>

        {/* LADDER */}
        <section className={styles.section} aria-labelledby="ladder-title">
          <div className={styles.sectionHeader}>
            <h2 id="ladder-title" className={styles.sectionTitle}>
              {isCurrent ? 'Doubles Ladder' : `${season} final ladder`}
            </h2>
            <span className={styles.sectionBadge}>
              {ladder.system === 'utr'
                ? (isCurrent ? 'UTR-style' : 'Season complete · UTR-style')
                : 'Season complete · original system'}
            </span>
          </div>

          {ratings.length > 0 ? (
            <div className={styles.ladder}>
              <LadderHead left={latestLabel ? `Player · ${latestLabel} matches` : 'Player'} right="Games" />
              <ol className={styles.rows}>
                {ratings.map((r, i) => (
                  <PlayerRow key={r.name} r={r} index={i} rank={i + 1} form={history[r.name]} variant="ranked" />
                ))}
              </ol>
            </div>
          ) : (
            <div className={styles.fresh}>
              <p className={styles.freshTitle}>
                {isCurrent ? <>The {season} season <em>starts now</em></> : <>No matches in {season}</>}
              </p>
              <p className={styles.freshText}>
                {isCurrent
                  ? `New season, new UTR-style ratings. Everyone starts at ${UTR.START.toFixed(2)}. Record the first match to get the ladder moving.`
                  : 'Nothing was recorded this season.'}
              </p>
              <div className={styles.freshActions}>
                {isCurrent && <Link href="/record" className={styles.freshPrimary}>Record a match</Link>}
                {previous && (
                  <button className={styles.freshGhost} onClick={() => setSeason(previous)}>
                    See the {previous} final ladder
                  </button>
                )}
              </div>
            </div>
          )}

          {provisional.length > 0 && (
            <>
              <div className={styles.subHeader}>
                <h3 className={styles.subTitle}>Provisional</h3>
                <p className={styles.subNote}>Fewer than {Math.ceil(threshold)} games played, not yet ranked</p>
              </div>
              <div className={styles.ladder}>
                <LadderHead left={latestLabel ? `Player · ${latestLabel} matches` : 'Player'} right="Games" />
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
                <p className={styles.subNote}>
                  Everyone starts at {UTR.START.toFixed(2)}
                </p>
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
            {ladder.system === 'utr' ? (
              <div className={styles.explainerBody}>
                <p className={styles.explainerText}>
                  A UTR-style system: your rating is the level you&apos;ve been playing at recently,
                  measured against who you played. Beating stronger pairs moves you up; ratings only
                  change when a match is recorded.
                </p>
                <pre className={styles.formula}>{`Team strength = average of both partners' ratings
Match rating  = opponents' strength + (share of games won − 50%) × ${UTR.SCALE}
Your result   = your rating + (team's match rating − your team's strength)
Your rating   = average of your last ${UTR.WINDOW} results, newer ones counting more`}</pre>
                <div className={styles.factorsGrid}>
                  <div className={styles.factorCard}>
                    <div className={styles.factorName}>Who you play</div>
                    <div className={styles.factorDesc}>Win 6-4 against a pair rated 6.0 and your team played at {(6 + 0.1 * UTR.SCALE).toFixed(1)}. The same score against a 4.0 pair is worth {(4 + 0.1 * UTR.SCALE).toFixed(1)}.</div>
                  </div>
                  <div className={styles.factorCard}>
                    <div className={styles.factorName}>Every game counts</div>
                    <div className={styles.factorDesc}>It&apos;s the share of games that matters, so a close loss can still raise your rating and a narrow win against a weaker pair can lower it.</div>
                  </div>
                  <div className={styles.factorCard}>
                    <div className={styles.factorName}>Partners</div>
                    <div className={styles.factorDesc}>Both partners are credited with how far the team played above or below its own strength, so a strong player isn&apos;t pulled down for pairing with a newer one.</div>
                  </div>
                  <div className={styles.factorCard}>
                    <div className={styles.factorName}>Each season</div>
                    <div className={styles.factorDesc}>Everyone starts the season at {UTR.START.toFixed(2)}, so the first few results move ratings the most. Last season&apos;s ladder stays in the archive.</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className={styles.explainerBody}>
                <p className={styles.explainerText}>
                  {season} used the club&apos;s original rating system, with an activity bonus for regular
                  players. The ladder is frozen as it stood at the end of the season.
                </p>
                <pre className={styles.formula}>{`Performance  = 16.5 × (gamesWon / totalGames)^1.2
New Rating   = OldRating + K × ActivityMult × (Performance − OldRating)
ActivityMult = 1.0 + min(0.30, matchesLast60Days × 0.03)  →  wins boosted, losses softened
K            = 0.15 (0.10 after 20 games)
Draw         = both pairs move toward the midpoint of team averages`}</pre>
              </div>
            )}
          </details>
        </section>

        {isCurrent && ladder.system === 'utr' && (
          <PairUp
            players={players}
            ratings={Object.fromEntries(ladder.ratings.map(r => [r.name, r.rating]))}
            matches={matches}
          />
        )}
      </main>
      <Footer />
    </>
  )
}
