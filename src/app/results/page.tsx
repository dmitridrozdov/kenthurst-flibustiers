'use client'

import { useMemo } from 'react'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import CountUp from '@/components/CountUp'
import ResultsList, { parseSets } from '@/components/ResultsList'
import { useLadders } from '@/lib/useLadders'
import { changesByMatch } from '@/lib/ladder'
import SeasonPicker from '@/components/SeasonPicker'
import styles from './results.module.css'

function Hero({ children, eyebrow, picker }: { children?: React.ReactNode; eyebrow?: string; picker?: React.ReactNode }) {
  return (
    <header className={styles.hero}>
      <div className={styles.floodlight} aria-hidden="true" />
      <div className={styles.heroInner}>
        <div className={styles.eyebrowRow}>
          <p className={styles.eyebrow}>{eyebrow ?? 'Match results'}</p>
          {picker}
        </div>
        <h1 className={styles.title}>
          Match <em>Results</em>
        </h1>
        {children}
      </div>
    </header>
  )
}

export default function ResultsPage() {
  const { matches: allMatches, ladderFor, season, current, seasons, isCurrent, setSeason } = useLadders()
  const matches = useMemo(() => (allMatches && season ? allMatches.filter(m => m.season === season) : undefined), [allMatches, season])
  const changes = useMemo(() => (ladderFor && season ? changesByMatch(ladderFor(season)) : undefined), [ladderFor, season])

  if (matches === undefined || !season) {
    return (
      <>
        <Nav />
        <main aria-busy="true">
          <Hero />
          <div className={styles.section}>
            <div className={`${styles.skel} ${styles.skelHeading}`} />
            <div className={styles.grid}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={`${styles.skel} ${styles.skelCard}`} />
              ))}
            </div>
          </div>
        </main>
      </>
    )
  }

  const sorted = [...matches].sort((a, b) => b.date.localeCompare(a.date))
  const latestDate = sorted[0]?.date ?? null
  const latest = sorted.filter(m => m.date === latestDate)
  const previous = sorted.filter(m => m.date !== latestDate)

  const matchDays = new Set(matches.map(m => m.date)).size
  const setsPlayed = matches.reduce((n, m) => n + parseSets(m.score).length, 0)

  return (
    <>
      <Nav />
      <main>
        <Hero
          eyebrow={`${season} season${isCurrent ? '' : ' · complete'}`}
          picker={<SeasonPicker seasons={seasons} season={season} current={current} onChange={setSeason} />}
        >
          <dl className={styles.stats}>
            <div>
              <dt>Matches</dt>
              <dd><CountUp value={matches.length} /></dd>
            </div>
            <div>
              <dt>Match days</dt>
              <dd><CountUp value={matchDays} delay={100} /></dd>
            </div>
            <div>
              <dt>Sets played</dt>
              <dd><CountUp value={setsPlayed} delay={200} /></dd>
            </div>
          </dl>
        </Hero>
        <div className={styles.section}>
          <ResultsList latest={latest} previous={previous} season={season} isCurrent={isCurrent} changes={changes} />
        </div>
      </main>
      <Footer />
    </>
  )
}
