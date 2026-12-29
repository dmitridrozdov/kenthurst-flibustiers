'use client'

import { useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import CountUp from '@/components/CountUp'
import ResultsList, { parseSets } from '@/components/ResultsList'
import styles from './results.module.css'

function Hero({ children }: { children?: React.ReactNode }) {
  return (
    <header className={styles.hero}>
      <div className={styles.floodlight} aria-hidden="true" />
      <div className={styles.heroInner}>
        <p className={styles.eyebrow}>{new Date().getFullYear()} Season</p>
        <h1 className={styles.title}>
          Match <em>Results</em>
        </h1>
        {children}
      </div>
    </header>
  )
}

export default function ResultsPage() {
  const matches = useQuery(api.matches.list)

  if (matches === undefined) {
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
        <Hero>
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
          <ResultsList latest={latest} previous={previous} />
        </div>
      </main>
      <Footer />
    </>
  )
}
