'use client'

import { useEffect, useState } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'

/**
 * The season being viewed. It lives in the URL as ?season=2026 (left out for the
 * current season), so the back button and shared links keep it.
 */
export function useSeason() {
  const info = useQuery(api.seasons.list)
  const [param, setParam] = useState<string | null>(null)

  useEffect(() => {
    const read = () => setParam(new URLSearchParams(window.location.search).get('season'))
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])

  const current: string | undefined = info?.current
  const seasons: string[] = info?.seasons ?? []
  const season = info ? (param && seasons.includes(param) ? param : info.current) : undefined
  const previous = season ? seasons[seasons.indexOf(season) + 1] : undefined

  function setSeason(next: string) {
    const q = new URLSearchParams(window.location.search)
    if (next === current) q.delete('season')
    else q.set('season', next)
    const qs = q.toString()
    window.history.pushState(null, '', qs ? `?${qs}` : window.location.pathname)
    setParam(next === current ? null : next)
  }

  return { season, current, seasons, previous, isCurrent: season !== undefined && season === current, setSeason }
}
