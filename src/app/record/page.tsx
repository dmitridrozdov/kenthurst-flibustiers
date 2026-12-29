'use client'

import { useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { calculateRatings } from '@/lib/ratings'
import { Match } from '@/lib/types'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import PlayerSelect from '@/components/PlayerSelect'
import { MatchCard, parseSets, isDrawn } from '@/components/ResultsList'
import styles from './record.module.css'

type Surface = Match['surface']
type Toast = { kind: 'success' | 'error'; text: string }

const SURFACES: Surface[] = ['Hard', 'Grass', 'Clay']

function sydneyToday() {
  const sydney = new Date(new Date().toLocaleString('en-US', { timeZone: 'Australia/Sydney' }))
  const month = String(sydney.getMonth() + 1).padStart(2, '0')
  const day = String(sydney.getDate()).padStart(2, '0')
  return `${sydney.getFullYear()}-${month}-${day}`
}

/** Returns a problem with the typed score, or null if every set reads like "6-4". */
function scoreProblem(score: string): string | null {
  const parts = score.split(',').map((s) => s.trim()).filter(Boolean)
  for (const part of parts) {
    const clean = part.replace(/\(\d+\)/g, '').replace(/\s*draw\s*/gi, '').trim()
    if (!/^\d{1,2}\s*-\s*\d{1,2}$/.test(clean)) {
      return `“${part}” doesn’t look like a set score. Use the form 6-4.`
    }
  }
  return null
}

function Hero({ season }: { season?: string }) {
  return (
    <header className={styles.hero}>
      <div className={styles.floodlight} aria-hidden="true" />
      <div className={styles.heroInner}>
        <p className={styles.eyebrow}>Match desk</p>
        <h1 className={styles.title}>
          Record a <em>Match</em>
        </h1>
        <p className={styles.heroSub}>
          Pick both pairs, type the score, and the ladder updates instantly.
          {season && <> Matches are saved to the <strong className={styles.seasonTag}>{season} season</strong>.</>}
        </p>
      </div>
    </header>
  )
}

export default function RecordPage() {
  const playersRaw = useQuery(api.players.list)
  const seasonInfo = useQuery(api.seasons.list)
  const season = seasonInfo?.current
  const matches = useQuery(api.matches.listBySeason, season ? { season } : 'skip')
  const addMatch = useMutation(api.matches.add)
  const addPlayer = useMutation(api.players.add)

  const [date, setDate] = useState(sydneyToday)
  const [winner, setWinner] = useState('')
  const [partner1, setPartner1] = useState('')
  const [loser, setLoser] = useState('')
  const [partner2, setPartner2] = useState('')
  const [score, setScore] = useState('')
  const [surface, setSurface] = useState<Surface>('Grass')
  const [newPlayerName, setNewPlayerName] = useState('')
  const [saving, setSaving] = useState(false)
  const [addingPlayer, setAddingPlayer] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)

  function showToast(t: Toast) {
    setToast(t)
    setTimeout(() => setToast((cur) => (cur === t ? null : cur)), 3000)
  }

  const typedScore = score.trim()
  const problem = typedScore ? scoreProblem(typedScore) : null
  const sets = typedScore && !problem ? parseSets(typedScore) : []

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!winner || !partner1 || !loser || !partner2 || !typedScore) {
      showToast({ kind: 'error', text: 'Please pick all four players and enter a score.' })
      return
    }
    if (new Set([winner, partner1, loser, partner2]).size < 4) {
      showToast({ kind: 'error', text: 'All four players must be different.' })
      return
    }
    if (problem || sets.length === 0) {
      showToast({ kind: 'error', text: problem ?? 'Enter a score like 6-3, 6-4.' })
      return
    }
    setSaving(true)
    try {
      await addMatch({ date, winner, partner1, loser, partner2, score: typedScore, surface })
      showToast({ kind: 'success', text: 'Match recorded. The ladder is up to date.' })
      setWinner(''); setPartner1(''); setLoser(''); setPartner2(''); setScore('')
    } catch {
      showToast({ kind: 'error', text: 'Couldn’t save the match. Check your connection and try again.' })
    } finally {
      setSaving(false)
    }
  }

  async function handleAddPlayer(e: React.FormEvent) {
    e.preventDefault()
    const name = newPlayerName.trim()
    if (!name || addingPlayer) return
    if (playersRaw?.some((p) => p.toLowerCase() === name.toLowerCase())) {
      showToast({ kind: 'error', text: `${name} is already on the list.` })
      return
    }
    setAddingPlayer(true)
    try {
      await addPlayer({ name })
      setNewPlayerName('')
      showToast({ kind: 'success', text: `${name} added. Welcome to the club!` })
    } catch {
      showToast({ kind: 'error', text: `Couldn’t add ${name}. Try again.` })
    } finally {
      setAddingPlayer(false)
    }
  }

  if (playersRaw === undefined || matches === undefined) {
    return (
      <>
        <Nav />
        <main aria-busy="true">
          <Hero season={season} />
          <div className={styles.section}>
            <div className={styles.layout}>
              <div className={`${styles.skel} ${styles.skelForm}`} />
              <div className={`${styles.skel} ${styles.skelSide}`} />
            </div>
          </div>
        </main>
      </>
    )
  }

  const allRatings = calculateRatings(playersRaw, matches)
  const maxGames = Math.max(...allRatings.map((r) => r.gamesPlayed), 0)
  const threshold = maxGames * 0.2

  const active = allRatings.filter((r) => r.gamesPlayed >= threshold && r.gamesPlayed > 0)
  const provisional = allRatings.filter((r) => r.gamesPlayed > 0 && r.gamesPlayed < threshold)
  const unstarted = allRatings.filter((r) => r.gamesPlayed === 0)

  const players = [...active, ...provisional, ...unstarted].map((r) => r.name)

  const sameDay = matches.filter((m) => m.date === date)

  const preview: Match = {
    date,
    winner: winner || 'Winner',
    partner1: partner1 || 'Partner',
    loser: loser || 'Opponent',
    partner2: partner2 || 'Partner',
    score: typedScore,
    surface,
  }

  const winnersBehind =
    sets.length > 0 &&
    !isDrawn(preview, sets) &&
    sets.reduce((n, s) => n + s.a, 0) < sets.reduce((n, s) => n + s.b, 0)

  return (
    <>
      <Nav />
      <main>
        <Hero season={season} />
        <div className={styles.section}>
          <div className={styles.layout}>
            {/* MATCH FORM */}
            <form className={`${styles.card} ${styles.matchCard}`} onSubmit={handleSubmit} noValidate>
              <div className={styles.row2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="match-date">Date</label>
                  <input
                    id="match-date"
                    type="date"
                    className={styles.input}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <fieldset className={styles.field}>
                  <legend className={styles.label}>Surface</legend>
                  <div className={styles.segmented}>
                    {SURFACES.map((s) => (
                      <label key={s} className={`${styles.segment} ${surface === s ? styles.segmentOn : ''} ${styles[`seg${s}`]}`}>
                        <input
                          type="radio"
                          name="surface"
                          value={s}
                          checked={surface === s}
                          onChange={() => setSurface(s)}
                        />
                        {s}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <fieldset className={styles.team}>
                <legend className={`${styles.teamLegend} ${styles.teamWinners}`}>
                  <span className={styles.teamDot} aria-hidden="true" /> Winners
                </legend>
                <div className={styles.row2}>
                  <PlayerSelect
                    players={players}
                    value={winner}
                    onChange={setWinner}
                    placeholder="Player A"
                    exclude={[partner1, loser, partner2].filter(Boolean)}
                  />
                  <PlayerSelect
                    players={players}
                    value={partner1}
                    onChange={setPartner1}
                    placeholder="Player B"
                    exclude={[winner, loser, partner2].filter(Boolean)}
                  />
                </div>
              </fieldset>

              <div className={styles.versus} aria-hidden="true"><span>vs</span></div>

              <fieldset className={styles.team}>
                <legend className={styles.teamLegend}>
                  <span className={styles.teamDot} aria-hidden="true" /> Losers
                </legend>
                <div className={styles.row2}>
                  <PlayerSelect
                    players={players}
                    value={loser}
                    onChange={setLoser}
                    placeholder="Player A"
                    exclude={[winner, partner1, partner2].filter(Boolean)}
                  />
                  <PlayerSelect
                    players={players}
                    value={partner2}
                    onChange={setPartner2}
                    placeholder="Player B"
                    exclude={[winner, partner1, loser].filter(Boolean)}
                  />
                </div>
              </fieldset>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="match-score">Score</label>
                <input
                  id="match-score"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  className={`${styles.input} ${styles.scoreInput} ${problem ? styles.inputError : ''}`}
                  placeholder="6-3, 7-5"
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                  aria-invalid={!!problem}
                  aria-describedby="score-help"
                />
                <p id="score-help" className={`${styles.help} ${problem ? styles.helpError : winnersBehind ? styles.helpWarn : ''}`}>
                  {problem
                    ?? (winnersBehind
                      ? 'The winners won fewer games than the losers. Check the pairs are the right way round.'
                      : 'Winners’ games first. Separate sets with commas; add a tiebreak like 7-6(5), or “draw”.')}
                </p>
              </div>

              <div className={styles.preview}>
                <p className={styles.previewLabel}>Preview</p>
                {sets.length > 0 ? (
                  <MatchCard m={preview} index={0} />
                ) : (
                  <div className={styles.previewEmpty}>Type a score to see the scoreboard.</div>
                )}
              </div>

              <button className={styles.btnPrimary} type="submit" disabled={saving}>
                {saving ? <span className={styles.spinner} aria-hidden="true" /> : null}
                {saving ? 'Saving…' : 'Record Match'}
              </button>
            </form>

            {/* SIDE COLUMN */}
            <aside className={styles.side}>
              <section className={styles.card}>
                <h2 className={styles.cardTitle}>On this day</h2>
                <p className={styles.cardSub}>
                  {new Date(date).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
                {sameDay.length === 0 ? (
                  <p className={styles.sideEmpty}>No matches recorded for this date yet.</p>
                ) : (
                  <ul className={styles.dayList}>
                    {sameDay.map((m, i) => (
                      <li key={m._id ?? i}>
                        <span className={styles.dayTeams}>
                          {m.winner} &amp; {m.partner1}
                          <span className={styles.dayVs}> d. </span>
                          {m.loser} &amp; {m.partner2}
                        </span>
                        <span className={styles.dayScore}>{m.score}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <form className={styles.card} onSubmit={handleAddPlayer}>
                <h2 className={styles.cardTitle}>Add a new player</h2>
                <p className={styles.cardSub}>New players start at a 4.00 rating.</p>
                <label className={styles.srOnly} htmlFor="new-player">Full name</label>
                <input
                  id="new-player"
                  type="text"
                  className={styles.input}
                  placeholder="Full name"
                  autoComplete="off"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                />
                <button className={styles.btnGhost} type="submit" disabled={!newPlayerName.trim() || addingPlayer}>
                  {addingPlayer ? 'Adding…' : 'Add Player'}
                </button>
              </form>
            </aside>
          </div>
        </div>

        <div className={styles.toastRegion} role="status" aria-live="polite">
          {toast && (
            <div key={toast.text} className={`${styles.toast} ${toast.kind === 'error' ? styles.toastError : styles.toastSuccess}`}>
              <span className={styles.toastIcon} aria-hidden="true">{toast.kind === 'error' ? '!' : '✓'}</span>
              {toast.text}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}
