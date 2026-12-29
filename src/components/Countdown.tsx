'use client'

import { useEffect, useState } from 'react'
import styles from './Countdown.module.css'

interface Props {
  /** Start time, e.g. "2027-03-14T09:00" (local time). */
  target: string
  /** Shown instead of the clock once the target has passed. */
  passedLabel?: React.ReactNode
}

function getTimeLeft(target: number) {
  const diff = Math.max(0, target - Date.now())
  return {
    diff,
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  }
}

export default function Countdown({ target, passedLabel }: Props) {
  const targetMs = new Date(target).getTime()
  // computed after mount, so the server and browser render the same markup
  const [time, setTime] = useState<ReturnType<typeof getTimeLeft> | null>(null)

  useEffect(() => {
    const tick = () => setTime(getTimeLeft(targetMs))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [targetMs])

  if (time && time.diff === 0) {
    return <div className={styles.passed}>{passedLabel}</div>
  }

  const units = [
    { value: time?.days, label: 'Days' },
    { value: time?.hours, label: 'Hours' },
    { value: time?.minutes, label: 'Minutes' },
    { value: time?.seconds, label: 'Seconds' },
  ]

  return (
    <div className={styles.row} role="timer" aria-live="off">
      {units.map(({ value, label }) => (
        <div key={label} className={styles.unit}>
          <span className={styles.num}>
            {value === undefined ? '–' : label === 'Days' ? value : String(value).padStart(2, '0')}
          </span>
          <span className={styles.label}>{label}</span>
        </div>
      ))}
    </div>
  )
}
