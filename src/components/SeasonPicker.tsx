'use client'

import styles from './SeasonPicker.module.css'

export default function SeasonPicker({
  seasons,
  season,
  current,
  onChange,
}: {
  seasons: string[]
  season?: string
  current?: string
  onChange: (season: string) => void
}) {
  if (seasons.length < 2 || !season) return null
  return (
    <div className={styles.picker} role="group" aria-label="Season">
      {seasons.map((s) => (
        <button
          key={s}
          type="button"
          className={`${styles.option} ${s === season ? styles.on : ''}`}
          aria-pressed={s === season}
          onClick={() => onChange(s)}
        >
          {s}
          {s === current && <span className={styles.live} aria-label="current season" />}
        </button>
      ))}
    </div>
  )
}
