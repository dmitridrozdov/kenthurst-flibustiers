'use client'

import { useCallback, useEffect, useState } from 'react'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import WeatherIcon from '@/components/WeatherIcon'
import WeatherCharm from './WeatherCharm'
import styles from './weather.module.css'

// Kenthurst, NSW coordinates
const LAT = -33.6833
const LON = 151.0167

const FORECAST_URL = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=temperature_2m,precipitation_probability,precipitation,weathercode,windspeed_10m,winddirection_10m&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,windspeed_10m_max&timezone=Australia%2FSydney&forecast_days=7`

// RainViewer allows embedding (BOM's radar page doesn't, and was linked over http).
const RADAR_EMBED = `https://www.rainviewer.com/map.html?loc=${LAT},${LON},9&oFa=0&oC=1&oU=0&oCS=1&oF=0&oAP=1&c=3&o=83&lm=1&layer=radar&sm=1&sn=1`
const BOM_LOOP = 'https://www.bom.gov.au/products/IDR713.loop.shtml'

interface HourlyData {
  time: string[]
  precipitation_probability: number[]
  precipitation: number[]
  weathercode: number[]
  temperature_2m: number[]
  windspeed_10m: number[]
  winddirection_10m: number[]
}

interface DailyData {
  time: string[]
  weathercode: number[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_sum: number[]
  precipitation_probability_max: number[]
  windspeed_10m_max: number[]
}

interface WeatherData {
  hourly: HourlyData
  daily: DailyData
}

function weatherLabel(code: number): string {
  if (code === 0) return 'Clear'
  if (code <= 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code <= 49) return 'Foggy'
  if (code <= 55) return 'Drizzle'
  if (code <= 65) return 'Rain'
  if (code <= 77) return 'Snow'
  if (code <= 82) return 'Showers'
  if (code <= 86) return 'Snow showers'
  if (code <= 99) return 'Thunderstorm'
  return 'Unknown'
}

function windDirection(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  return dirs[Math.round(deg / 45) % 8]
}

function riskClass(prob: number): string {
  if (prob >= 70) return styles.riskHigh
  if (prob >= 40) return styles.riskMed
  if (prob >= 20) return styles.riskLow
  return styles.riskNone
}

function formatHour(timeStr: string): string {
  const h = new Date(timeStr).getHours()
  if (h === 0) return '12am'
  if (h === 12) return '12pm'
  return h > 12 ? `${h - 12}pm` : `${h}am`
}

function isToday(timeStr: string): boolean {
  return new Date(timeStr).toDateString() === new Date().toDateString()
}

function isTomorrow(timeStr: string): boolean {
  const tom = new Date()
  tom.setDate(tom.getDate() + 1)
  return new Date(timeStr).toDateString() === tom.toDateString()
}

function dayName(timeStr: string): string {
  if (isToday(timeStr)) return 'Today'
  if (isTomorrow(timeStr)) return 'Tomorrow'
  return new Date(timeStr).toLocaleDateString('en-AU', { weekday: 'long' })
}

function dayDate(timeStr: string): string {
  return new Date(timeStr).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
}

function courtCall(prob: number): { label: string; cls: string } {
  if (prob >= 70) return { label: 'Likely off', cls: styles.courtBad }
  if (prob >= 40) return { label: 'Monitor', cls: styles.courtMaybe }
  return { label: 'Court ready', cls: styles.courtGood }
}

// ── SMALL ICONS ───────────────────────────────────────────────
const ICON_PROPS = {
  width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
}
const DropIcon = () => <svg {...ICON_PROPS}><path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z" /></svg>
const WindIcon = () => <svg {...ICON_PROPS}><path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h7" /></svg>
const GaugeIcon = () => <svg {...ICON_PROPS}><path d="M4 20h16M7 20V10M12 20V5M17 20v-7" /></svg>
const PinIcon = () => <svg {...ICON_PROPS} width={14} height={14}><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
const RefreshIcon = () => <svg {...ICON_PROPS} width={14} height={14}><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>

// ── HOURLY CHART ──────────────────────────────────────────────
type Hour = { time: string; temp: number; prob: number; mm: number; code: number; wind: number }

function HourlyChart({ hours }: { hours: Hour[] }) {
  const W = 900
  const H = 170
  const PAD = { top: 28, bottom: 34, left: 36, right: 16 }
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom

  const temps = hours.map(h => h.temp)
  const minT = Math.min(...temps) - 2
  const maxT = Math.max(...temps) + 2

  const tx = (i: number) => PAD.left + (i / Math.max(hours.length - 1, 1)) * innerW
  const ty = (t: number) => PAD.top + (1 - (t - minT) / (maxT - minT)) * innerH
  const py = (p: number) => PAD.top + (1 - p / 100) * innerH

  // smooth the temperature line with a simple cardinal curve
  const pts = hours.map((h, i) => [tx(i), ty(h.temp)] as const)
  const tempPath = pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M ${x} ${y}`
    const [x0, y0] = pts[i - 1]
    const cx = (x0 + x) / 2
    return `${d} C ${cx} ${y0}, ${cx} ${y}, ${x} ${y}`
  }, '')
  const tempArea = `${tempPath} L ${tx(hours.length - 1)} ${H - PAD.bottom} L ${tx(0)} ${H - PAD.bottom} Z`
  const barW = Math.max(4, (innerW / hours.length) * 0.55)

  const now = new Date()
  const nowIdx = hours.findIndex(h => new Date(h.time) >= now)
  const marks = hours.map((h, i) => ({ h, i })).filter(({ i }) => i % 3 === 0)

  return (
    <div className={styles.chartContainer}>
      <div className={styles.chartScroll}>
        <div className={styles.chartInner}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className={styles.hourlyChart}
            preserveAspectRatio="none"
            role="img"
            aria-label="Temperature and rain probability for the next 24 hours"
          >
            <defs>
              <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e8cc6e" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#e8cc6e" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="rainGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7fb0e6" stopOpacity="0.75" />
                <stop offset="100%" stopColor="#7fb0e6" stopOpacity="0.12" />
              </linearGradient>
              <clipPath id="chartClip">
                <rect x={PAD.left} y={PAD.top} width={innerW} height={innerH} />
              </clipPath>
            </defs>

            {[0, 50, 100].map(p => (
              <line key={p} x1={PAD.left} y1={py(p)} x2={W - PAD.right} y2={py(p)} className={styles.chartGrid} />
            ))}

            <g clipPath="url(#chartClip)">
              {hours.map((h, i) => {
                if (h.prob === 0) return null
                const bh = (h.prob / 100) * innerH
                return (
                  <rect key={i} x={tx(i) - barW / 2} y={PAD.top + innerH - bh} width={barW} height={bh} fill="url(#rainGrad)" rx="2" />
                )
              })}
            </g>

            <path d={tempArea} fill="url(#tempGrad)" clipPath="url(#chartClip)" />
            <path d={tempPath} className={styles.chartTempLine} clipPath="url(#chartClip)" />

            {nowIdx >= 0 && (
              <line x1={tx(nowIdx)} y1={PAD.top - 6} x2={tx(nowIdx)} y2={H - PAD.bottom} className={styles.chartNow} />
            )}

            {marks.map(({ h, i }) => {
              const x = tx(i)
              const y = ty(h.temp)
              return (
                <g key={i}>
                  <circle cx={x} cy={y} r="4" fill="#0f1a2e" />
                  <circle cx={x} cy={y} r="2.6" fill="#e8cc6e" />
                  <text x={x} y={y - 10} textAnchor="middle" className={styles.chartTempLabel}>{h.temp}°</text>
                </g>
              )
            })}

            {marks.map(({ h, i }) => {
              const isNow = i === nowIdx
              const hr = new Date(h.time).getHours()
              const label = isNow ? 'Now' : hr === 0 ? 'Midnight' : hr === 12 ? 'Noon' : formatHour(h.time)
              return (
                <text key={i} x={tx(i)} y={H - 10} textAnchor="middle" className={isNow ? styles.chartAxisNow : styles.chartAxis}>
                  {label}
                </text>
              )
            })}
          </svg>

          {/* icon row, each cell centred under its point on the chart */}
          <div className={styles.iconRow}>
            {marks.map(({ h, i }) => (
              <div key={i} className={styles.iconCell} style={{ left: `${(tx(i) / W) * 100}%` }}>
                <WeatherIcon code={h.code} size={22} />
                <span className={`${styles.iconProb} ${h.prob > 0 ? riskClass(h.prob) : styles.iconProbNone}`}>
                  {h.prob}%
                </span>
                {h.mm > 0 && <span className={styles.mmLabel}>{h.mm.toFixed(1)}mm</span>}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.chartLegend}>
        <span className={styles.legendItem}><span className={styles.legendLine} /> Temperature</span>
        <span className={styles.legendItem}><span className={styles.legendBar} /> Rain probability</span>
        <span className={styles.legendHint}>Swipe for the full day</span>
      </div>
    </div>
  )
}

// ── HERO ──────────────────────────────────────────────────────
function Hero({ children, verdict, sub }: { children?: React.ReactNode; verdict?: React.ReactNode; sub?: string }) {
  return (
    <header className={styles.hero}>
      <div className={styles.floodlight} aria-hidden="true" />
      <div className={styles.heroInner}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><PinIcon /> Court weather · Kenthurst, NSW</p>
          <h1 className={styles.title}>{verdict ?? <>Court <em>Weather</em></>}</h1>
          {sub && <p className={styles.heroSub}>{sub}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}

// ── PAGE ──────────────────────────────────────────────────────
export default function WeatherPage() {
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updated, setUpdated] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'forecast' | 'radar'>('forecast')

  const fetchWeather = useCallback(async () => {
    setRefreshing(true)
    try {
      const res = await fetch(FORECAST_URL)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setWeather(data)
      setError(null)
      setUpdated(new Date().toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }))
    } catch {
      setError('We couldn’t reach the weather service.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchWeather()
    const id = setInterval(fetchWeather, 15 * 60 * 1000)
    return () => clearInterval(id)
  }, [fetchWeather])

  if (loading) return (
    <>
      <Nav />
      <main aria-busy="true">
        <Hero />
        <div className={styles.section}>
          <div className={`${styles.skel} ${styles.skelCard}`} />
          <div className={`${styles.skel} ${styles.skelChart}`} />
        </div>
      </main>
    </>
  )

  if (error && !weather) return (
    <>
      <Nav />
      <main>
        <Hero />
        <div className={styles.section}>
          <div className={styles.errorCard}>
            <p className={styles.errorTitle}>No forecast right now</p>
            <p>{error} Check your connection and try again.</p>
            <button className={styles.retryBtn} onClick={fetchWeather} disabled={refreshing}>
              {refreshing ? 'Trying…' : 'Try again'}
            </button>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )

  if (!weather) return null

  const now = new Date()
  const currentHourIdx = weather.hourly.time.findIndex(t => new Date(t) >= now)
  const startIdx = currentHourIdx >= 0 ? currentHourIdx : 0

  const next24 = weather.hourly.time
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => new Date(t) >= now)
    .slice(0, 24)

  // today's rain windows: runs of hours at 30%+ chance
  const todayHours = weather.hourly.time
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => isToday(t) && new Date(t) >= now)

  const rainWindows: { from: string; to: string; maxProb: number; maxMm: number }[] = []
  let windowStart: number | null = null
  let windowMaxProb = 0
  let windowMaxMm = 0

  todayHours.forEach(({ t, i }) => {
    const prob = weather.hourly.precipitation_probability[i]
    const mm = weather.hourly.precipitation[i]
    if (prob >= 30) {
      if (windowStart === null) { windowStart = i; windowMaxProb = prob; windowMaxMm = mm }
      else { windowMaxProb = Math.max(windowMaxProb, prob); windowMaxMm = Math.max(windowMaxMm, mm) }
    } else if (windowStart !== null) {
      rainWindows.push({ from: weather.hourly.time[windowStart], to: t, maxProb: windowMaxProb, maxMm: windowMaxMm })
      windowStart = null; windowMaxProb = 0; windowMaxMm = 0
    }
  })
  if (windowStart !== null) {
    const last = todayHours[todayHours.length - 1]
    rainWindows.push({ from: weather.hourly.time[windowStart], to: last.t, maxProb: windowMaxProb, maxMm: windowMaxMm })
  }

  const currentCode = weather.hourly.weathercode[startIdx]
  const currentTemp = weather.hourly.temperature_2m[startIdx]
  const currentWind = weather.hourly.windspeed_10m[startIdx]
  const currentWindDir = weather.hourly.winddirection_10m[startIdx]
  const currentPrec = weather.hourly.precipitation_probability[startIdx]

  const todayIdx = Math.max(0, weather.daily.time.findIndex(t => isToday(t)))
  const maxTemp = weather.daily.temperature_2m_max[todayIdx]
  const minTemp = weather.daily.temperature_2m_min[todayIdx]
  const totalRain = weather.daily.precipitation_sum[todayIdx] ?? 0

  // the headline call for the rest of today
  const worst = rainWindows.reduce((m, w) => Math.max(m, w.maxProb), 0)
  const firstWindow = rainWindows[0]
  const verdict =
    worst >= 70 ? <>Rain <em>likely</em></>
    : rainWindows.length > 0 ? <>Keep an <em>eye out</em></>
    : <>Good to <em>play</em></>
  const sub = firstWindow
    ? `Showers possible ${formatHour(firstWindow.from)} – ${formatHour(firstWindow.to)}, up to ${firstWindow.maxProb}% chance.`
    : 'No significant rain expected for the rest of today. Courts should be good.'

  // shared temperature scale for the 7-day range bars
  const weekMin = Math.min(...weather.daily.temperature_2m_min)
  const weekMax = Math.max(...weather.daily.temperature_2m_max)
  const span = Math.max(weekMax - weekMin, 1)

  return (
    <>
      <Nav />
      <main>
        <Hero verdict={verdict} sub={sub}>
          {/* CURRENT CONDITIONS */}
          <aside className={styles.nowCard} aria-label="Current conditions">
            <div className={styles.nowTop}>
              <WeatherIcon code={currentCode} size={64} className={styles.nowIcon} />
              <div>
                <p className={styles.nowTemp}>{Math.round(currentTemp)}°</p>
                <p className={styles.nowLabel}>{weatherLabel(currentCode)}</p>
                <p className={styles.nowRange}>
                  H {Math.round(maxTemp)}° · L {Math.round(minTemp)}°
                </p>
              </div>
            </div>
            <dl className={styles.nowStats}>
              <div>
                <dt><DropIcon /> Rain chance</dt>
                <dd>{currentPrec}%</dd>
              </div>
              <div>
                <dt><WindIcon /> Wind</dt>
                <dd>{Math.round(currentWind)} <small>km/h {windDirection(currentWindDir)}</small></dd>
              </div>
              <div>
                <dt><GaugeIcon /> Rain today</dt>
                <dd>{totalRain.toFixed(1)} <small>mm</small></dd>
              </div>
            </dl>
          </aside>
        </Hero>

        <div className={styles.section}>
          <WeatherCharm
            maxTemp={maxTemp}
            rainChance={Math.max(worst, weather.daily.precipitation_probability_max[todayIdx] ?? 0)}
          />

          {/* TABS */}
          <div className={styles.toolbar}>
            <div className={styles.tabs} role="tablist" aria-label="Weather view">
              <button
                role="tab"
                aria-selected={activeTab === 'forecast'}
                className={`${styles.tab} ${activeTab === 'forecast' ? styles.tabActive : ''}`}
                onClick={() => setActiveTab('forecast')}
              >
                Forecast
              </button>
              <button
                role="tab"
                aria-selected={activeTab === 'radar'}
                className={`${styles.tab} ${activeTab === 'radar' ? styles.tabActive : ''}`}
                onClick={() => setActiveTab('radar')}
              >
                Radar
              </button>
            </div>
            <button className={styles.updated} onClick={fetchWeather} disabled={refreshing} title="Refresh forecast">
              <span className={refreshing ? styles.spin : ''}><RefreshIcon /></span>
              {refreshing ? 'Updating…' : `Updated ${updated}`}
            </button>
          </div>
          {error && <p className={styles.staleNote}>{error} Showing the last forecast we loaded.</p>}

          {/* ── FORECAST TAB ── */}
          {activeTab === 'forecast' && (
            <div role="tabpanel">
              {rainWindows.length > 0 && (
                <div className={styles.rainAlert}>
                  <p className={styles.rainAlertTitle}>Rain windows today</p>
                  <ul className={styles.rainWindows}>
                    {rainWindows.map((w, i) => (
                      <li key={i} className={styles.rainWindow}>
                        <span className={styles.rainWindowTime}>{formatHour(w.from)} – {formatHour(w.to)}</span>
                        <span className={`${styles.rainProb} ${riskClass(w.maxProb)}`}>{w.maxProb}% chance</span>
                        <span className={styles.rainMm}>up to {w.maxMm.toFixed(1)} mm/h</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Next 24 hours</h2>
              </div>
              <HourlyChart
                hours={next24.map(({ t, i }) => ({
                  time: t,
                  temp: Math.round(weather.hourly.temperature_2m[i]),
                  prob: weather.hourly.precipitation_probability[i],
                  mm: weather.hourly.precipitation[i],
                  code: weather.hourly.weathercode[i],
                  wind: Math.round(weather.hourly.windspeed_10m[i]),
                }))}
              />

              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>The week ahead</h2>
              </div>
              <ol className={styles.dailyList}>
                {weather.daily.time.map((t, i) => {
                  const code = weather.daily.weathercode[i]
                  const max = weather.daily.temperature_2m_max[i]
                  const min = weather.daily.temperature_2m_min[i]
                  const rain = weather.daily.precipitation_sum[i]
                  const prob = weather.daily.precipitation_probability_max[i]
                  const wind = weather.daily.windspeed_10m_max[i]
                  const call = courtCall(prob)
                  return (
                    <li
                      key={t}
                      className={`${styles.dayRow} ${isToday(t) ? styles.dayRowToday : ''}`}
                      style={{ animationDelay: `${i * 50}ms` }}
                    >
                      <div className={styles.dayWhen}>
                        <span className={styles.dayName}>{dayName(t)}</span>
                        <span className={styles.dayDate}>{dayDate(t)}</span>
                      </div>
                      <WeatherIcon code={code} size={30} className={styles.dayIcon} />
                      <div className={styles.dayCondition}>{weatherLabel(code)}</div>
                      <div className={styles.dayTemps}>
                        <span className={styles.dayMin}>{Math.round(min)}°</span>
                        <span className={styles.rangeTrack} aria-hidden="true">
                          <span
                            className={styles.rangeFill}
                            style={{
                              left: `${((min - weekMin) / span) * 100}%`,
                              right: `${100 - ((max - weekMin) / span) * 100}%`,
                            }}
                          />
                        </span>
                        <span className={styles.dayMax}>{Math.round(max)}°</span>
                      </div>
                      <div className={styles.dayRain}>
                        <span className={`${styles.dayProb} ${riskClass(prob)}`}>{prob}%</span>
                        <span className={styles.dayMm}>{rain.toFixed(1)} mm</span>
                      </div>
                      <div className={styles.dayWind}><WindIcon /> {Math.round(wind)} km/h</div>
                      <div className={`${styles.courtBadge} ${call.cls}`}>{call.label}</div>
                    </li>
                  )
                })}
              </ol>
            </div>
          )}

          {/* ── RADAR TAB ── */}
          {activeTab === 'radar' && (
            <div role="tabpanel" className={styles.radarSection}>
              <div className={styles.radarCard}>
                <div className={styles.radarHeader}>
                  <div>
                    <h2 className={styles.radarTitle}>Live rain radar</h2>
                    <p className={styles.radarSub}>Centred on Kenthurst · past hour and short-term forecast · press play to animate</p>
                  </div>
                  <a href={BOM_LOOP} target="_blank" rel="noopener noreferrer" className={styles.radarExtLink}>
                    BOM Terrey Hills loop ↗
                  </a>
                </div>
                <div className={styles.radarFrame}>
                  <iframe
                    src={RADAR_EMBED}
                    className={styles.radarIframe}
                    title="Rain radar centred on Kenthurst"
                    loading="lazy"
                    allowFullScreen
                  />
                </div>
              </div>

              <div className={styles.radarInfo}>
                <div className={styles.radarInfoCard}>
                  <p className={styles.radarInfoTitle}>Reading the colours</p>
                  <p className={styles.radarInfoSub}>The warmer the colour, the heavier the rain. Yellow and red mean a downpour.</p>
                </div>
                <div className={styles.radarInfoCard}>
                  <p className={styles.radarInfoTitle}>Nearest BOM radar</p>
                  <p className={styles.radarInfoSub}>Terrey Hills, about 20 km east of Kenthurst.</p>
                </div>
                <div className={styles.radarInfoCard}>
                  <p className={styles.radarInfoTitle}>What&apos;s coming</p>
                  <p className={styles.radarInfoSub}>The map opens on Kenthurst. Zoom out or press play to see where showers are heading.</p>
                </div>
              </div>
            </div>
          )}

          <p className={styles.credits}>
            Forecast by <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer">Open-Meteo</a> ·
            Radar by <a href="https://www.rainviewer.com" target="_blank" rel="noopener noreferrer">RainViewer</a>
          </p>
        </div>
      </main>
      <Footer />
    </>
  )
}
