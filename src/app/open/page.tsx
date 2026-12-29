'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { calculateRatings } from '@/lib/ratings'
import { Match } from '@/lib/types'
import { initials, avatarColor } from '@/lib/avatar'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import Countdown from '@/components/Countdown'
import styles from './open.module.css'

// ── TOURNAMENT DATE ───────────────────────────────────────────
// Set the start (local Sydney time) here. Once it has passed, the page
// shows "Date to be announced" instead of the countdown.
const START = '2026-11-08T09:00'

const SEED_COUNT = 8
const PLACE_CLASS = [styles.place1, styles.place2, styles.place3]

function TrophyIcon() {
  return (
    <svg className={styles.trophy} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M20 10h24v14c0 7-5.4 13-12 13s-12-6-12-13V10z" className={styles.trophyCup} />
      <path d="M20 15h-7c0 6.5 3.6 10.5 8.5 11M44 15h7c0 6.5-3.6 10.5-8.5 11" className={styles.trophyLine} />
      <path d="M32 37v8M24 54h16M26 54l2-9h8l2 9" className={styles.trophyLine} />
      <path d="M28 17l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" transform="translate(4 -1) scale(0.85)" className={styles.trophyStar} />
    </svg>
  )
}

function rankedFrom(players: string[], matches: Match[]) {
  const all = calculateRatings(players, matches)
  const maxGames = Math.max(...all.map(r => r.gamesPlayed), 0)
  const threshold = maxGames * 0.2
  return all.filter(r => r.gamesPlayed > 0 && r.gamesPlayed >= threshold).slice(0, SEED_COUNT)
}

function Seeds() {
  const players = useQuery(api.players.list)
  const seasonInfo = useQuery(api.seasons.list)
  const current = seasonInfo?.current
  const previous = seasonInfo?.seasons[1]
  const matches = useQuery(api.matches.listBySeason, current ? { season: current } : 'skip')
  // early in a season nobody is ranked yet, so fall back to last season's final ladder
  const needLast = matches !== undefined && players !== undefined && !!previous && rankedFrom(players, matches).length === 0
  const lastMatches = useQuery(api.matches.listBySeason, needLast && previous ? { season: previous } : 'skip')

  if (players === undefined || matches === undefined || (needLast && lastMatches === undefined)) {
    return (
      <ol className={styles.seeds}>
        {Array.from({ length: SEED_COUNT }).map((_, i) => <li key={i} className={`${styles.skel} ${styles.skelSeed}`} />)}
      </ol>
    )
  }

  const usingLast = needLast && !!lastMatches && lastMatches.length > 0
  const ranked = usingLast ? rankedFrom(players, lastMatches) : rankedFrom(players, matches)

  if (ranked.length === 0) {
    return <p className={styles.note}>Seeds appear once matches are recorded.</p>
  }

  return (
    <>
    {usingLast && (
      <p className={styles.note}>
        Based on the {previous} final ladder until {current} matches are played.
      </p>
    )}
    <ol className={styles.seeds}>
      {ranked.map((r, i) => {
        const av = avatarColor(r.name)
        return (
          <li
            key={r.name}
            className={`${styles.seed} ${i < 3 ? `${styles.podium} ${PLACE_CLASS[i]}` : ''}`}
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <span className={styles.seedNum}>{i + 1}</span>
            <span className={styles.avatar} style={{ background: av.bg, color: av.color }}>{initials(r.name)}</span>
            <span className={styles.seedName}>{r.name}</span>
            <span className={styles.seedRating}>{r.rating.toFixed(2)}</span>
          </li>
        )
      })}
    </ol>
    </>
  )
}

/** An empty quarter-final → final bracket, to show the shape of the draw. */
function BracketPreview() {
  const rounds = [
    { name: 'Quarter-finals', slots: 4 },
    { name: 'Semi-finals', slots: 2 },
    { name: 'Final', slots: 1 },
  ]
  return (
    <div className={styles.bracket} aria-hidden="true">
      {rounds.map((round, r) => (
        <div key={round.name} className={styles.round}>
          <span className={styles.roundName}>{round.name}</span>
          <div className={styles.roundSlots} style={{ ['--gap' as string]: `${r * 2.6 + 0.75}rem` }}>
            {Array.from({ length: round.slots }).map((_, i) => (
              <div key={i} className={`${styles.match} ${r === rounds.length - 1 ? styles.matchFinal : ''}`}>
                <span className={styles.slot} />
                <span className={styles.slot} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function OpenPage() {
  // decided after mount so the pre-rendered page and the browser agree
  const [passed, setPassed] = useState<boolean | null>(null)
  useEffect(() => {
    const check = () => setPassed(Date.now() >= new Date(START).getTime())
    check()
    const id = setInterval(check, 60_000)
    return () => clearInterval(id)
  }, [])

  const startLabel = new Date(START).toLocaleDateString('en-AU', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <>
      <Nav />
      <main>
        {/* HERO */}
        <header className={styles.hero}>
          <div className={styles.floodlight} aria-hidden="true" />
          <div className={styles.heroInner}>
            <TrophyIcon />
            <p className={styles.eyebrow}>Annual club championship · Est. 2026</p>
            <h1 className={styles.title}>
              Kenthurst <em>Open</em>
            </h1>
            <p className={styles.pill}>
              <span className={styles.pillDot} aria-hidden="true" />
              {passed === null ? 'Kenthurst Flibustiers' : passed ? 'Date to be announced' : 'Coming soon'}
            </p>
            <p className={styles.desc}>
              The inaugural Kenthurst Flibustiers Open, our first official club championship.
              Doubles draws, a round-robin group stage and knockout finals.
              May the best buccaneers win.
            </p>
          </div>
        </header>

        <div className={styles.section}>
          {/* COUNTDOWN */}
          <section className={styles.countdown} aria-labelledby="countdown-title">
            <h2 id="countdown-title" className={styles.kicker}>
              {passed ? 'Next edition' : 'First serve in'}
            </h2>
            <Countdown
              target={START}
              passedLabel={
                <div className={styles.tba}>
                  <p className={styles.tbaTitle}>A new date is coming</p>
                  <p>The next Open will be announced here. Keep playing to improve your seeding.</p>
                </div>
              }
            />
            {passed === false && <p className={styles.startDate}>{startLabel}</p>}
          </section>

          {/* FORMAT */}
          <section aria-labelledby="format-title">
            <h2 id="format-title" className={styles.sectionTitle}>The format</h2>
            <div className={styles.grid}>
              <article className={styles.infoCard}>
                <span className={styles.infoNum}>01</span>
                <p className={styles.infoLabel}>Format</p>
                <p className={styles.infoVal}>Round robin <span>+ finals</span></p>
                <p className={styles.infoDesc}>Groups of four. The top two from each group advance to the knockout draw.</p>
              </article>
              <article className={styles.infoCard}>
                <span className={styles.infoNum}>02</span>
                <p className={styles.infoLabel}>Category</p>
                <p className={styles.infoVal}>Doubles</p>
                <p className={styles.infoDesc}>Open and Plate draws, so everyone plays several matches.</p>
              </article>
              <article className={styles.infoCard}>
                <span className={styles.infoNum}>03</span>
                <p className={styles.infoLabel}>Seeding</p>
                <p className={styles.infoVal}>By <span>doubles rating</span></p>
                <p className={styles.infoDesc}>Your ladder rating decides your seed. Play now to climb!</p>
              </article>
            </div>
          </section>

          {/* SEEDS & DRAW */}
          <div className={styles.split}>
            <section className={styles.panel} aria-labelledby="seeds-title">
              <div className={styles.panelHead}>
                <h2 id="seeds-title" className={styles.panelTitle}>Seeds if the draw were made today</h2>
                <Link href="/" className={styles.panelLink}>Full ladder →</Link>
              </div>
              <Seeds />
            </section>

            <section className={styles.panel} aria-labelledby="draw-title">
              <div className={styles.panelHead}>
                <h2 id="draw-title" className={styles.panelTitle}>The draw</h2>
                <span className={styles.tbdTag}>To be announced</span>
              </div>
              <BracketPreview />
              <p className={styles.note}>The draw opens once entries close.</p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
