// Line-art weather icons, drawn to match the nav icons (24×24, round strokes).

export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm'

/** Maps an Open-Meteo WMO weather code to an icon kind. */
export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'clear'
  if (code <= 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code <= 49) return 'fog'
  if (code <= 55) return 'drizzle'
  if (code <= 65) return 'rain'
  if (code <= 77) return 'snow'
  if (code <= 82) return 'rain'
  if (code <= 86) return 'snow'
  return 'storm'
}

const SUN = '#e8cc6e'
const CLOUD = '#b8c6da'
const WATER = '#7fb0e6'

// cloud sitting high, leaving room for rain/snow underneath
const CLOUD_HIGH = 'M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 8.3 3.4 3.4 0 0 0 7 15z'
const CLOUD_MID = 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11.3 3.4 3.4 0 0 0 7 18z'

export default function WeatherIcon({
  code,
  size = 24,
  className,
}: {
  code: number
  size?: number
  className?: string
}) {
  const kind = weatherKind(code)
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'clear' && (
        <g stroke={SUN}>
          <circle cx="12" cy="12" r="4.2" fill="rgba(232,204,110,0.18)" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </g>
      )}

      {kind === 'partly' && (
        <>
          <g stroke={SUN}>
            <circle cx="9" cy="8.5" r="3.2" fill="rgba(232,204,110,0.18)" />
            <path d="M9 2.5v1.2M3 8.5h1.2M4.8 4.3l.9.9M13.2 4.3l-.9.9" />
          </g>
          <path d={CLOUD_MID} stroke={CLOUD} fill="rgba(15,26,46,0.85)" />
        </>
      )}

      {kind === 'cloudy' && <path d={CLOUD_MID} stroke={CLOUD} fill="rgba(184,198,218,0.12)" />}

      {kind === 'fog' && (
        <g stroke={CLOUD}>
          <path d="M4 8h16M3 12h13M6 16h15M5 20h10" />
        </g>
      )}

      {kind === 'drizzle' && (
        <>
          <path d={CLOUD_HIGH} stroke={CLOUD} fill="rgba(184,198,218,0.12)" />
          <g stroke={WATER}>
            <path d="M8.5 18.5v.5M12 19.5v.5M15.5 18.5v.5" />
          </g>
        </>
      )}

      {kind === 'rain' && (
        <>
          <path d={CLOUD_HIGH} stroke={CLOUD} fill="rgba(184,198,218,0.12)" />
          <g stroke={WATER}>
            <path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" />
          </g>
        </>
      )}

      {kind === 'snow' && (
        <>
          <path d={CLOUD_HIGH} stroke={CLOUD} fill="rgba(184,198,218,0.12)" />
          <g stroke="#e8eef8">
            <path d="M8 18.5h.01M12 20h.01M16 18.5h.01M10 21.5h.01M14 21.5h.01" strokeWidth="2.2" />
          </g>
        </>
      )}

      {kind === 'storm' && (
        <>
          <path d={CLOUD_HIGH} stroke={CLOUD} fill="rgba(184,198,218,0.12)" />
          <path d="M12.5 15.5l-2 3.5h3l-2 3.5" stroke={SUN} />
        </>
      )}
    </svg>
  )
}
