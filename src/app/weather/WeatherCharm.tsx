'use client'

import { useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import PlayerSelect from '@/components/PlayerSelect'
import styles from './WeatherCharm.module.css'

type Kind = 'cooler' | 'warmer' | 'drier' | 'nicer'

const OPTIONS: Record<Kind, { label: string; icon: React.ReactNode }> = {
  cooler: {
    label: 'Cool it down',
    icon: <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />,
  },
  warmer: {
    label: 'Warm it up',
    icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  },
  drier: {
    label: 'Shoo the rain',
    icon: <><path d="M3 12a9 9 0 0 1 18 0H3z" /><path d="M12 12v6.5a2.5 2.5 0 0 1-5 0" /></>,
  },
  nicer: {
    label: 'Make it even nicer',
    icon: <path d="M12 3l2.3 5.6 6 .5-4.6 3.9 1.4 5.9L12 15.8 6.9 18.9l1.4-5.9L3.7 9.1l6-.5z" />,
  },
}

function sydneyDay() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(Date.now())
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

/** Once a day, anyone can "improve" the weather. The forecast itself never changes. */
export default function WeatherCharm({ maxTemp, rainChance }: { maxTemp: number; rainChance: number }) {
  const [day, setDay] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [pending, setPending] = useState<Kind | null>(null)
  const [error, setError] = useState('')

  // the day is worked out in the browser after load, and rolls over at Sydney midnight
  useEffect(() => {
    const tick = () => setDay(sydneyDay())
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [])

  const wish = useQuery(api.weather.forDay, day ? { day } : 'skip')
  const players = useQuery(api.players.list)
  const improve = useMutation(api.weather.improve)

  if (!day || wish === undefined) return null

  if (wish) {
    const at = new Date(wish._creationTime).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })
    return (
      <section className={`${styles.card} ${styles.done}`} aria-live="polite">
        <div className={styles.doneIcon}><Icon>{OPTIONS[wish.kind].icon}</Icon></div>
        <div>
          <p className={styles.kicker}>Today&apos;s weather improvement</p>
          <p className={styles.message}>{wish.message}</p>
          <p className={styles.meta}>
            Attempted at {at}. The official forecast hasn&apos;t changed. Next attempt tomorrow.
          </p>
        </div>
      </section>
    )
  }

  const kinds: Kind[] = []
  if (maxTemp >= 27) kinds.push('cooler')
  if (maxTemp <= 16) kinds.push('warmer')
  if (rainChance >= 30) kinds.push('drier')
  if (kinds.length === 0) kinds.push('nicer')

  async function attempt(kind: Kind) {
    if (pending || !day) return
    setPending(kind)
    setError('')
    try {
      await improve({ day, kind, name: name || undefined })
    } catch {
      setError('The sky isn’t listening right now. Try again in a moment.')
    } finally {
      setPending(null)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="charm-title">
      <div className={styles.intro}>
        <h2 id="charm-title" className={styles.title}>Not happy with the forecast?</h2>
        <p className={styles.text}>
          Once a day, any Flibustier can try to improve it. Everyone will see the attempt.
          Results not guaranteed.
        </p>
      </div>
      <div className={styles.controls}>
        <div className={styles.signer}>
          <PlayerSelect
            players={players ?? []}
            value={name}
            onChange={setName}
            placeholder="Sign it (optional)"
          />
        </div>
        <div className={styles.buttons}>
          {kinds.map((k) => (
            <button key={k} className={styles.btn} onClick={() => attempt(k)} disabled={pending !== null}>
              <Icon>{OPTIONS[k].icon}</Icon>
              {pending === k ? 'Asking the sky…' : OPTIONS[k].label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  )
}
