import { NextResponse } from 'next/server'
import { VENUES, feedUrls, parseCourtDay, sydneyDay } from '@/lib/courts'

// Run in Sydney: the booking site refuses requests from overseas servers.
export const preferredRegion = 'syd1'
export const dynamic = 'force-dynamic'

const USER_AGENT = 'KenthurstFlibustiers/1.0 (non-commercial club site; at most every 15 min)'

async function getJson(url: string) {
  // the data cache shares one copy for 15 minutes, however many people open the page
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    next: { revalidate: 900 },
  })
  if (!res.ok) throw new Error(`Booking site returned ${res.status}`)
  return res.json()
}

// /api/courts?venue=31 — only the club's own venues are allowed
export async function GET(req: Request) {
  const venueId = Number(new URL(req.url).searchParams.get('venue'))
  if (!VENUES.some(v => v.id === venueId)) {
    return NextResponse.json({ error: 'Unknown venue' }, { status: 400 })
  }
  const day = sydneyDay()
  const urls = feedUrls(venueId, day)
  try {
    const [bookings, hours] = await Promise.all([getJson(urls.bookings), getJson(urls.hours)])
    return NextResponse.json(parseCourtDay(venueId, day, bookings, hours), {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Booking site unavailable' }, { status: 502 })
  }
}
