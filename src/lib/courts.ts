/*
 * Today's bookings at local tennis courts, from the Hills Shire booking site
 * (hills.bookable.net.au). Read-only and non-commercial,
 * with the company's OK. Their feed also includes bookers' names: only court,
 * start and end times are ever kept.
 */

export const BOOKING_SITE = 'https://hills.bookable.net.au'
const ORGANISATION_ID = 1

export type Venue = { id: number; name: string; page: string }

/** The courts the club follows, in the order they appear on the Courts page. */
export const VENUES: Venue[] = [
  { id: 31, name: 'Crestwood Reserve', page: `${BOOKING_SITE}/venues/31/crestwood-reserve-tennis-courts` },
  { id: 25, name: 'Kenthurst Park', page: `${BOOKING_SITE}/venues/25/kenthurst-park-tennis-courts` },
]

export type Slot = { start: string; end: string; kind: 'booked' | 'closed' } // "HH:MM", Sydney time
export type Court = { id: string; name: string; open: string | null; close: string | null; slots: Slot[] }
export type CourtDay = { venueId: number; day: string; fetchedAt: number; courts: Court[] }

/** Sydney date as "YYYY-MM-DD". */
export function sydneyDay(ms = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms)
}

/** Minutes since midnight, Sydney time. */
export function sydneyMinutes(ms = Date.now()): number {
  const parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(ms)
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0)
  return get('hour') * 60 + get('minute')
}

function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + by)
  return d.toISOString().slice(0, 10)
}

export function feedUrls(venueId: number, day: string) {
  return {
    bookings: `${BOOKING_SITE}/api/v2/venues/${venueId}/bookingbookablesinperiod?fromDate=${day}&toDate=${shiftDay(day, 1)}&hideCancelledBooking=true&hideClosure=false`,
    hours: `${BOOKING_SITE}/api/v2/organisations/${ORGANISATION_ID}/venues/${venueId}/getopeninghours?fromDate=${day}&toDate=${day}&excludeResource=true`,
  }
}

type RawBooking = {
  BookableID?: string
  Name?: string
  Start_Date?: string
  End_Date?: string
  BookingTypeID?: number
  CancellationStatusID?: number | null
  IsDeleted?: boolean
}
type RawHours = { Key?: string; Value?: { Date?: string; IsOpen?: boolean; OpenTime?: string; CloseTime?: string }[] }

/** Turn the two raw feeds into courts and booked times, dropping everything else (names included). */
export function parseCourtDay(venueId: number, day: string, rawBookings: unknown, rawHours: unknown, fetchedAt = Date.now()): CourtDay {
  if (!Array.isArray(rawBookings) || !Array.isArray(rawHours)) throw new Error('Unexpected response from the booking site')
  const courts = new Map<string, Court>()

  for (const h of rawHours as RawHours[]) {
    if (!h.Key) continue
    const today = h.Value?.find(x => x.Date?.slice(0, 10) === day)
    courts.set(h.Key, {
      id: h.Key,
      name: '',
      open: today?.IsOpen ? (today.OpenTime ?? '').slice(0, 5) || null : null,
      close: today?.IsOpen ? (today.CloseTime ?? '').slice(0, 5) || null : null,
      slots: [],
    })
  }

  for (const b of rawBookings as RawBooking[]) {
    if (!b.BookableID || b.IsDeleted || b.CancellationStatusID) continue
    const start = b.Start_Date ?? ''
    const end = b.End_Date ?? ''
    if (start.slice(0, 10) > day || end.slice(0, 10) < day) continue // not today
    const c = courts.get(b.BookableID) ?? { id: b.BookableID, name: '', open: '07:00', close: '22:00', slots: [] }
    c.name = b.Name || c.name
    c.slots.push({
      start: start.slice(0, 10) < day ? '00:00' : start.slice(11, 16),
      end: end.slice(0, 10) > day ? '24:00' : end.slice(11, 16),
      kind: b.BookingTypeID === 1 ? 'booked' : 'closed',
    })
    courts.set(b.BookableID, c)
  }

  // courts with no bookings today come without a name; they're numbered in id order (SC-70 is Court 1)
  const idOrder = Array.from(courts.keys()).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const list = Array.from(courts.values())
    .map(c => ({
      ...c,
      name: c.name || `Tennis Court ${idOrder.indexOf(c.id) + 1}`,
      slots: c.slots.sort((a, b) => a.start.localeCompare(b.start)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))

  return { venueId, day, fetchedAt, courts: list }
}

export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Free stretches of a court between opening and closing time. */
export function freeWindows(c: Court): { from: number; to: number }[] {
  if (!c.open || !c.close) return []
  const open = toMin(c.open)
  const close = toMin(c.close)
  const out: { from: number; to: number }[] = []
  let at = open
  for (const s of c.slots) {
    const a = Math.max(open, toMin(s.start))
    const b = Math.min(close, toMin(s.end))
    if (a > at) out.push({ from: at, to: a })
    at = Math.max(at, b)
  }
  if (at < close) out.push({ from: at, to: close })
  return out.filter(w => w.to - w.from >= 30)
}

/** "3pm", "4:30pm" */
export function clock(min: number): string {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  const suffix = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m ? `${h12}:${String(m).padStart(2, '0')}${suffix}` : `${h12}${suffix}`
}
