'use client'

import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { VENUES } from '@/lib/courts'
import CourtsToday from './CourtsToday'
import styles from './courts.module.css'

export default function CourtsPage() {
  const today = new Date().toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney', weekday: 'long', day: 'numeric', month: 'long',
  })

  return (
    <>
      <Nav />
      <main>
        <header className={styles.hero}>
          <div className={styles.floodlight} aria-hidden="true" />
          <div className={styles.heroInner}>
            <p className={styles.eyebrow}>Court bookings · Hills Shire</p>
            <h1 className={styles.title}>
              Courts <em>today</em>
            </h1>
            <p className={styles.desc} suppressHydrationWarning>
              {today}. Who&apos;s booked and what&apos;s free at our local courts, updated through the day.
            </p>
          </div>
        </header>

        <div className={styles.section}>
          {VENUES.map(v => <CourtsToday key={v.id} venue={v} />)}
          <p className={styles.source}>
            Booking times from the Hills Shire Council booking site, shown with their permission. Book courts there.
          </p>
        </div>
      </main>
      <Footer />
    </>
  )
}
