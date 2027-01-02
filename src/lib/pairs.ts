import { Match } from './types'

export type Court = { a: [string, string]; b: [string, string]; ra: number; rb: number; diff: number }
export type Suggestion = { courts: Court[]; sitting: string[]; cost: number }

const PARTNER_REPEAT = 0.3 // penalty per time a pair already partnered today
const OPPONENT_REPEAT = 0.05 // small nudge towards facing new opponents
const key = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`)

// small stable hash, so ties are broken the same way until "shuffle" changes the seed
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/**
 * Suggests balanced doubles for the players who are here. Whoever has played
 * the fewest matches today gets on court first; then every way of splitting
 * them into pairs and courts is tried, and the splits where the two pairs are
 * closest in combined rating win. Partners from earlier today are avoided.
 */
export function suggestPairs(
  present: string[],
  rating: (p: string) => number,
  today: Match[],
  courtCount: number,
  seed = 0,
  limit = 6,
): Suggestion[] {
  const courtsUsed = Math.min(courtCount, Math.floor(present.length / 4), 3)
  if (courtsUsed < 1) return []

  const played: Record<string, number> = {}
  const partnered: Record<string, number> = {}
  const faced: Record<string, number> = {}
  for (const m of today) {
    const A = [m.winner, m.partner1]
    const B = [m.loser, m.partner2]
    ;[...A, ...B].forEach((p) => (played[p] = (played[p] ?? 0) + 1))
    partnered[key(A[0], A[1])] = (partnered[key(A[0], A[1])] ?? 0) + 1
    partnered[key(B[0], B[1])] = (partnered[key(B[0], B[1])] ?? 0) + 1
    A.forEach((x) => B.forEach((y) => (faced[key(x, y)] = (faced[key(x, y)] ?? 0) + 1)))
  }

  const order = [...present].sort(
    (x, y) => (played[x] ?? 0) - (played[y] ?? 0) || hash(x + seed) - hash(y + seed),
  )
  const playing = order.slice(0, courtsUsed * 4)
  const sitting = order.slice(courtsUsed * 4)
  const r: Record<string, number> = {}
  playing.forEach((p) => (r[p] = rating(p)))

  const best: Suggestion[] = []
  const consider = (courts: Court[], cost: number) => {
    if (best.length === limit && cost >= best[best.length - 1].cost) return
    best.push({ courts: courts.map((c) => ({ ...c })), sitting, cost })
    best.sort((x, y) => x.cost - y.cost)
    if (best.length > limit) best.pop()
  }

  // pair the pairs up into courts
  const matchPairs = (pairs: [string, string][], courts: Court[], cost: number) => {
    if (pairs.length === 0) return consider(courts, cost)
    const [first, ...rest] = pairs
    for (let i = 0; i < rest.length; i++) {
      const second = rest[i]
      const ra = r[first[0]] + r[first[1]]
      const rb = r[second[0]] + r[second[1]]
      let c = Math.abs(ra - rb) / 2
      first.forEach((x) => second.forEach((y) => (c += (faced[key(x, y)] ?? 0) * OPPONENT_REPEAT)))
      const court: Court = ra >= rb
        ? { a: first, b: second, ra: ra / 2, rb: rb / 2, diff: Math.abs(ra - rb) / 2 }
        : { a: second, b: first, ra: rb / 2, rb: ra / 2, diff: Math.abs(ra - rb) / 2 }
      matchPairs(rest.filter((_, j) => j !== i), [...courts, court], cost + c)
    }
  }

  // every way to split the players into partnerships
  const makePairs = (left: string[], pairs: [string, string][], cost: number) => {
    if (left.length === 0) return matchPairs(pairs, [], cost)
    const [first, ...rest] = left
    for (let i = 0; i < rest.length; i++) {
      const pair: [string, string] = [first, rest[i]]
      makePairs(rest.filter((_, j) => j !== i), [...pairs, pair], cost + (partnered[key(first, rest[i])] ?? 0) * PARTNER_REPEAT)
    }
  }

  makePairs(playing, [], 0)
  return best
}
