'use client'

import { useMemo } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { buildLadders } from './ladder'
import { useSeason } from './season'

/**
 * Players, every match, the season being viewed, and a function returning the
 * ladder for any season. Later seasons are seeded from earlier ones, so this
 * loads all matches rather than just one season's.
 */
export function useLadders() {
  const players = useQuery(api.players.list)
  const matches = useQuery(api.matches.list)
  const season = useSeason()

  const ladderFor = useMemo(
    () => (players && matches && season.seasons.length ? buildLadders(season.seasons, players, matches) : null),
    [players, matches, season.seasons],
  )

  return { players, matches, ladderFor, ...season }
}
