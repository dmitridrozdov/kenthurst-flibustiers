'use client'

import { useEffect, useRef } from 'react'
import styles from './StarSky.module.css'

interface Star {
  x: number
  y: number
  r: number
  base: number
  phase: number
  speed: number
  tint: string
}

const STAR_DENSITY = 1 / 3500 // stars per css pixel²
const STAR_TINTS = ['255,255,255', '210,225,255', '255,240,210', '190,210,255']

function rand(min: number, max: number) {
  return min + Math.random() * (max - min)
}

export default function StarSky() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let stars: Star[] = []
    let frame = 0

    function drawStars(t: number) {
      ctx!.clearRect(0, 0, width, height)
      for (const s of stars) {
        const twinkle = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(t * 0.001 * s.speed + s.phase)
        const alpha = s.base * twinkle
        ctx!.beginPath()
        ctx!.arc(s.x, s.y, s.r, 0, Math.PI * 2)
        ctx!.fillStyle = `rgba(${s.tint},${alpha})`
        ctx!.fill()
        if (s.r > 1.1) {
          ctx!.beginPath()
          ctx!.arc(s.x, s.y, s.r * 3.5, 0, Math.PI * 2)
          ctx!.fillStyle = `rgba(${s.tint},${alpha * 0.08})`
          ctx!.fill()
        }
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas!.width = width * dpr
      canvas!.height = height * dpr
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)

      const count = Math.round(width * height * STAR_DENSITY)
      stars = Array.from({ length: count }, () => {
        const big = Math.random() < 0.08
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: big ? rand(1.1, 1.7) : rand(0.3, 1.0),
          base: big ? rand(0.7, 1) : rand(0.25, 0.75),
          phase: Math.random() * Math.PI * 2,
          speed: rand(0.4, 1.6),
          tint: STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)],
        }
      })

      // resizing clears the canvas, so a still sky must be redrawn here
      if (reducedMotion) drawStars(0)
    }

    function render(t: number) {
      drawStars(t)
      frame = requestAnimationFrame(render)
    }

    resize()
    window.addEventListener('resize', resize)
    if (!reducedMotion) frame = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className={styles.sky} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  )
}
