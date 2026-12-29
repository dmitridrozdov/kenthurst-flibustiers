export function initials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
}

const AVATAR_COLORS = [
  { bg: 'rgba(201,168,76,0.18)', color: '#c9a84c' },
  { bg: 'rgba(74,130,184,0.18)', color: '#4a82b8' },
  { bg: 'rgba(107,189,94,0.18)', color: '#6bbd5e' },
  { bg: 'rgba(200,90,58,0.18)', color: '#c85a3a' },
  { bg: 'rgba(160,110,210,0.18)', color: '#a87ad8' },
  { bg: 'rgba(80,185,165,0.18)', color: '#4db8a8' },
]

/** A stable colour pair for a player, so they look the same on every page. */
export function avatarColor(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % AVATAR_COLORS.length
  return AVATAR_COLORS[h]
}
