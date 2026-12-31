'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect } from 'react'
import styles from './Nav.module.css'

const mainLinks = [
  { href: '/', label: 'Rankings' },
  { href: '/results', label: 'Results' },
  { href: '/record', label: 'Record' },
]

const ICONS: Record<string, React.ReactNode> = {
  weather: (
    <>
      <circle cx="9" cy="9" r="3.2" />
      <path d="M9 2.5v1.3M9 14.2v1.3M2.5 9h1.3M3.4 3.4l.9.9M13.7 4.3l.9-.9M3.4 14.6l.9-.9" />
      <path d="M10.5 20.5h7a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.3 2.9 2.9 0 0 0 2.2 5.7z" />
    </>
  ),
  analytics: <path d="M4 20V11M10 20V5M16 20v-7M22 20H2" />,
  court: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 12h18M7 4v16M17 4v16M7 8h10M7 16h10" />
    </>
  ),
  trophy: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 21h8M9 21l1-4h4l1 4" />
    </>
  ),
}

const moreLinks = [
  { href: '/weather', label: 'Weather', icon: 'weather' },
  { href: '/analytics', label: 'Analytics', icon: 'analytics' },
  { href: '/open', label: 'Kenthurst Open', icon: 'trophy' },
  { href: '/courts', label: 'Courts', icon: 'court' },
]

export default function Nav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const moreActive = moreLinks.some(l => pathname === l.href)

  return (
    <nav className={styles.nav}>
      <Link href="/" className={styles.logo}>
        The Kenthurst <em>Flibustiers</em>
        <span>Est. 2024 · Tennis Club</span>
      </Link>
      <div className={styles.links}>
        {mainLinks.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={pathname === l.href ? styles.active : ''}
          >
            {l.label}
          </Link>
        ))}

        <div className={styles.moreWrapper} ref={ref}>
          <button
            className={`${styles.moreBtn} ${moreActive ? styles.active : ''}`}
            onClick={() => setOpen(o => !o)}
          >
            More
            <svg
              className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`}
              width="12" height="12" viewBox="0 0 24 24" fill="none"
            >
              <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {open && (
            <div className={styles.dropdown}>
              {moreLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`${styles.dropdownItem} ${pathname === l.href ? styles.dropdownActive : ''}`}
                  onClick={() => setOpen(false)}
                >
                  <svg className={styles.itemIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {ICONS[l.icon]}
                  </svg>
                  {l.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </nav>
  )
}