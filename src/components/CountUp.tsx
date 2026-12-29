'use client'

import { useEffect, useState } from 'react'

/** Counts from 0 up to `value` once on mount. Shows the final value straight away if the viewer prefers reduced motion. */
export default function CountUp({
  value,
  decimals = 0,
  duration = 1200,
  delay = 0,
}: {
  value: number
  decimals?: number
  duration?: number
  delay?: number
}) {
  const [shown, setShown] = useState(value)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value)
      return
    }
    setShown(0)
    let raf = 0
    let start = 0
    const tick = (now: number) => {
      if (!start) start = now + delay
      const t = Math.min(1, Math.max(0, (now - start) / duration))
      const eased = 1 - Math.pow(1 - t, 4)
      setShown(value * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, delay])

  return <>{shown.toFixed(decimals)}</>
}
