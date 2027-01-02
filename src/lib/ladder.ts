import { Match, PlayerRating } from './types'

/*
 * One rating engine for every page.
 *
 * - Seasons listed in LEGACY_FROZEN use the original system, calculated once as
 *   at the given moment so they never change again.
 * - Every other season uses the UTR-style system below, with everyone starting
 *   the season at UTR.START.
 */

export const UTR = {
  SCALE: 8, // rating points for winning 100% of games instead of 50%
  WINDOW: 30, // most recent match ratings averaged
  START: 4.0, // starting rating for brand-new players
  MIN: 1,
  MAX: 16.5,
}

// Seasons played under the original system, frozen as they stood at this time.
export const LEGACY_FROZEN: Record<string, string> = {
  '2026': '2026-12-30T12:00:00+11:00',
}

export type RatingPoint = {
  date: string
  rating: number // rating after this match
  delta: number // change caused by this match
  match?: number // UTR-style match rating for this match
  matchId?: string // the match that caused this change
  before?: number // rating going into this match
}

export type Ladder = {
  season: string
  system: 'legacy' | 'utr'
  ratings: PlayerRating[] // highest first
  history: Record<string, RatingPoint[]> // per player, oldest first
  latestDate: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function parseGames(score: string): { a: number; b: number } {
  let a = 0
  let b = 0
  for (const set of score.split(',')) {
    const parts = set.trim().replace(/\(\d+\)/g, '').replace(/\s*draw\s*/gi, '').split('-').map((n) => parseInt(n))
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      a += parts[0]
      b += parts[1]
    }
  }
  return { a, b }
}

function inOrder(matches: Match[]) {
  return [...matches].sort((x, y) => x.date.localeCompare(y.date) || (x._creationTime ?? 0) - (y._creationTime ?? 0))
}

function everyone(players: string[], matches: Match[]) {
  const names = new Set(players)
  for (const m of matches) [m.winner, m.partner1, m.loser, m.partner2].forEach((p) => names.add(p))
  return Array.from(names)
}

/** Change over the latest match day: rating now minus rating before that day's first match. */
function dayChange(points: RatingPoint[] | undefined, latestDate: string | null) {
  if (!points || !latestDate) return 0
  const today = points.filter((p) => p.date === latestDate)
  return round2(today.reduce((s, p) => s + p.delta, 0))
}

// ── UTR-STYLE ─────────────────────────────────────────────────
export function utrLadder(season: string, players: string[], matches: Match[], seeds: Record<string, number>): Ladder {
  const results: Record<string, number[]> = {}
  const history: Record<string, RatingPoint[]> = {}

  const rating = (p: string) => {
    const seed = seeds[p] ?? UTR.START
    // two starting results at the seed rating, which fade out as real matches come in
    const list = [seed, seed, ...(results[p] ?? [])].slice(-UTR.WINDOW)
    let sum = 0
    let weights = 0
    list.forEach((r, i) => {
      const w = 1 + i / list.length // newer results count up to twice as much
      sum += r * w
      weights += w
    })
    return sum / weights
  }
  const clamp = (x: number) => Math.max(UTR.MIN, Math.min(UTR.MAX, x))

  for (const m of inOrder(matches)) {
    const { a, b } = parseGames(m.score)
    if (a + b === 0) continue
    const teamA = [m.winner, m.partner1]
    const teamB = [m.loser, m.partner2]
    const ra = teamA.map(rating)
    const rb = teamB.map(rating)
    const strengthA = (ra[0] + ra[1]) / 2
    const strengthB = (rb[0] + rb[1]) / 2
    const matchA = strengthB + (a / (a + b) - 0.5) * UTR.SCALE
    const matchB = strengthA + (b / (a + b) - 0.5) * UTR.SCALE

    const apply = (p: string, before: number, playerMatch: number) => {
      ;(results[p] ??= []).push(playerMatch)
      const after = rating(p)
      ;(history[p] ??= []).push({ date: m.date, rating: round2(after), delta: round2(after - before), match: round2(playerMatch), matchId: m._id, before: round2(before) })
    }
    // each player is credited with how far their team played above or below its own strength
    teamA.forEach((p, i) => apply(p, ra[i], clamp(ra[i] + (matchA - strengthA))))
    teamB.forEach((p, i) => apply(p, rb[i], clamp(rb[i] + (matchB - strengthB))))
  }

  const latestDate = matches.length ? inOrder(matches)[matches.length - 1].date : null
  const ratings = everyone(players, matches)
    .map((name) => ({
      name,
      rating: round2(rating(name)),
      gamesPlayed: results[name]?.length ?? 0,
      ratingChange: dayChange(history[name], latestDate),
    }))
    .sort((x, y) => y.rating - x.rating)

  return { season, system: 'utr', ratings, history, latestDate }
}

// ── ORIGINAL SYSTEM (frozen seasons only) ─────────────────────
// A faithful copy of the original rating code, except that "today" is a fixed moment.
export function legacyLadder(season: string, players: string[], matches: Match[], asOf: number): Ladder {
  const MAX_RATING = 16.5
  const START = 4.0
  const daysBefore = (date: string) => Math.floor((asOf - new Date(date).getTime()) / 86400000)
  const multiplier = (recent: number) => 1 + Math.min(0.3, recent * 0.03)
  const kFactor = (played: number) => (played >= 20 ? 0.1 : 0.15)
  const perf = (won: number, lost: number) => (won + lost === 0 ? START : MAX_RATING * Math.pow(won / (won + lost), 1.2))

  const ratings: Record<string, number> = {}
  const played: Record<string, number> = {}
  const recent: Record<string, number> = {}
  const history: Record<string, RatingPoint[]> = {}
  players.forEach((p) => { ratings[p] = START; played[p] = 0; recent[p] = 0 })

  const sorted = inOrder(matches)
  const latestDate = sorted[sorted.length - 1]?.date ?? null
  const before: Record<string, number> = {}

  for (const m of sorted) {
    const all = [m.winner, m.partner1, m.loser, m.partner2]
    all.forEach((p) => {
      if (!(p in ratings)) { ratings[p] = START; played[p] = 0; recent[p] = 0 }
    })
    all.forEach((p) => { before[p] = ratings[p] })

    const isRecent = daysBefore(m.date) <= 60
    const { a, b } = parseGames(m.score)
    const draw = m.score.toLowerCase().includes('draw') || a === b

    if (draw) {
      const mid = ((ratings[m.winner] + ratings[m.partner1]) / 2 + (ratings[m.loser] + ratings[m.partner2]) / 2) / 2
      all.forEach((p) => {
        ratings[p] = parseFloat((ratings[p] + kFactor(played[p]) * (mid - ratings[p])).toFixed(2))
        played[p]++
        if (isRecent) recent[p]++
      })
    } else {
      const winPerf = perf(a, b)
      const losePerf = perf(b, a)
      ;[m.winner, m.partner1].forEach((p) => {
        ratings[p] = parseFloat(Math.min(MAX_RATING, ratings[p] + kFactor(played[p]) * multiplier(recent[p]) * (winPerf - ratings[p])).toFixed(2))
        played[p]++
        if (isRecent) recent[p]++
      })
      ;[m.loser, m.partner2].forEach((p) => {
        ratings[p] = parseFloat(Math.max(1.0, ratings[p] + kFactor(played[p]) * (1 / multiplier(recent[p])) * (losePerf - ratings[p])).toFixed(2))
        played[p]++
        if (isRecent) recent[p]++
      })
    }
    all.forEach((p) => {
      ;(history[p] ??= []).push({ date: m.date, rating: ratings[p], delta: round2(ratings[p] - before[p]), matchId: m._id, before: before[p] })
    })
  }

  const list = Object.keys(ratings)
    .map((name) => ({ name, rating: ratings[name], gamesPlayed: played[name], ratingChange: dayChange(history[name], latestDate) }))
    .sort((x, y) => y.rating - x.rating)

  return { season, system: 'legacy', ratings: list, history, latestDate }
}

// ── ALL SEASONS ───────────────────────────────────────────────
/**
 * Returns a function giving the ladder for any season. Every UTR-style season
 * starts fresh, with everyone at UTR.START.
 */
export function buildLadders(seasons: string[], players: string[], allMatches: Match[]) {
  const cache: Record<string, Ladder> = {}
  const matchesOf = (s: string) => allMatches.filter((m) => m.season === s)

  function ladderFor(s: string): Ladder {
    if (cache[s]) return cache[s]
    const frozen = LEGACY_FROZEN[s]
    cache[s] = frozen
      ? legacyLadder(s, players, matchesOf(s), new Date(frozen).getTime())
      : utrLadder(s, players, matchesOf(s), {})
    return cache[s]
  }

  return ladderFor
}

/** Ranked players (enough matches to count) and provisional ones, using the club's 20% rule. */
export function splitLadder(ratings: PlayerRating[]) {
  const maxGames = Math.max(...ratings.map((r) => r.gamesPlayed), 0)
  const threshold = maxGames * 0.2
  return {
    threshold,
    ranked: ratings.filter((r) => r.gamesPlayed > 0 && r.gamesPlayed >= threshold),
    provisional: ratings.filter((r) => r.gamesPlayed > 0 && r.gamesPlayed < threshold),
    unstarted: ratings.filter((r) => r.gamesPlayed === 0),
  }
}

// ── PER-MATCH CHANGES ─────────────────────────────────────────
export type MatchChange = { player: string; before: number; after: number; delta: number; match?: number }

/** Every player's rating change, keyed by match id. */
export function changesByMatch(ladder: Ladder): Record<string, Record<string, MatchChange>> {
  const out: Record<string, Record<string, MatchChange>> = {}
  for (const [player, points] of Object.entries(ladder.history)) {
    for (const p of points) {
      if (!p.matchId) continue
      const before = p.before ?? round2(p.rating - p.delta)
      // shown delta matches the two rounded ratings, so before + delta = after on screen
      ;(out[p.matchId] ??= {})[player] = { player, before, after: p.rating, delta: round2(p.rating - before), match: p.match }
    }
  }
  return out
}
