// Surfaces. MeetCode is "modern pixel": the critters, icons and scenes are pixel art, while the UI chrome
// (cards, buttons, chips, bars) is crisp, rounded and readable, with a Duolingo-style 3D lip under anything
// you can press. `retroFrame` keeps the old notched pixel border for in-world props (the Bugle, wanted posters).
import type { CSSProperties } from 'react'

export interface FrameColors {
  edge: string
  fill: string
  light?: string
  dark?: string
}

/**
 * Rounded surface: 2px edge, soft top highlight and, with `shadow`, a solid lip underneath.
 * `unit` sets the scale (1.5 = chip, 2 = well/row, 3 = card/big button). `radius` overrides the corner.
 * Sets `--lip` so `.px-press` knows how far to sink when pressed.
 */
export function frame({ edge, fill, light }: FrameColors, unit = 3, shadow?: string, radius?: number): CSSProperties {
  const r = radius ?? (unit >= 3 ? 16 : unit >= 2 ? 12 : 9)
  const lip = shadow ? (unit >= 3 ? 4 : 3) : 0
  const shadows = [light && light !== fill ? `inset 0 2px 0 ${light}` : '', lip ? `0 ${lip}px 0 ${shadow}` : ''].filter(Boolean)
  return {
    border: `2px solid ${edge}`,
    borderRadius: r,
    backgroundColor: fill,
    boxShadow: shadows.length ? shadows.join(', ') : undefined,
    ...(lip ? { ['--lip' as string]: `${lip}px` } : {}),
  }
}

/** Rounded avatar tile; an equipped frame colour (`ring`) also glows a little. */
export function tile(ring: string | null | undefined, bg: string, size: number): CSSProperties {
  const glow = ring && ring !== 'transparent'
  return {
    border: `${size >= 64 ? 3 : 2}px solid ${ring ?? '#2f4538'}`,
    borderRadius: Math.max(8, Math.round(size * 0.28)),
    backgroundColor: bg,
    boxShadow: glow ? `0 0 ${Math.round(size / 6)}px -2px ${ring}` : undefined,
  }
}

const cache = new Map<string, string>()

/** 6×6 pixel tile, slice 2: notched corners, edge ring, inner bevel (light top-left, dark bottom-right). */
function svg({ edge, fill, light = fill, dark = fill }: FrameColors): string {
  const key = `${edge}|${fill}|${light}|${dark}`
  const hit = cache.get(key)
  if (hit) return hit
  const rows = ['.EEEE.', 'ELLLLE', 'ELFFDE', 'ELFFDE', 'EDDDDE', '.EEEE.']
  const color: Record<string, string> = { E: edge, L: light, F: fill, D: dark }
  let rects = ''
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c !== '.') rects += `<rect x='${x}' y='${y}' width='1' height='1' fill='${color[c]}'/>`
  }))
  const uri = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='6' height='6' shape-rendering='crispEdges'>${rects}</svg>`)}")`
  cache.set(key, uri)
  return uri
}

/** The old-school notched pixel border (9-slice). For in-world props: newspapers, posters, signs. */
export function retroFrame(colors: FrameColors, unit = 3, shadow?: string): CSSProperties {
  return {
    borderStyle: 'solid',
    borderWidth: unit * 2,
    borderImage: `${svg(colors)} 2 fill / ${unit * 2}px stretch`,
    filter: shadow ? `drop-shadow(0 ${unit + 1}px 0 ${shadow})` : undefined,
    imageRendering: 'pixelated',
  }
}

// ── named surfaces
export const PANEL: FrameColors = { edge: '#2a3e32', fill: '#152219', light: '#1c2c22' }
export const PANEL_DARK: FrameColors = { edge: '#233429', fill: '#0f1913', light: '#132019' }
export const PANEL_RAISED: FrameColors = { edge: '#36503f', fill: '#1a2b21', light: '#233a2c' }

export type Tone = 'croc' | 'mango' | 'sunset' | 'hibiscus' | 'billabong' | 'stone' | 'danger' | 'ink' | 'violet'

/** Button colours: face + highlight + the darker "3D" lip underneath. */
export const TONES: Record<Tone, { face: FrameColors; lip: string; text: string }> = {
  croc: { face: { edge: '#1f4a10', fill: '#5cc531', light: '#7fd84c', dark: '#43a01f' }, lip: '#2f7a17', text: '#0a1a07' },
  mango: { face: { edge: '#6b4507', fill: '#ffc53d', light: '#ffdc7a', dark: '#f5a623' }, lip: '#c07d0c', text: '#2a1a02' },
  sunset: { face: { edge: '#6a2306', fill: '#ff8f4f', light: '#ffb07c', dark: '#ff6b2c' }, lip: '#c2501c', text: '#2a0c02' },
  hibiscus: { face: { edge: '#6a1236', fill: '#ff6fa8', light: '#ff96c0', dark: '#f0468a' }, lip: '#bd2f68', text: '#2a0414' },
  billabong: { face: { edge: '#0b4a43', fill: '#3fd9c8', light: '#78ecdf', dark: '#1d9a8c' }, lip: '#178a7d', text: '#03201c' },
  violet: { face: { edge: '#2d1872', fill: '#9b6bff', light: '#b590ff', dark: '#7a4ae8' }, lip: '#6038c4', text: '#ffffff' },
  stone: { face: { edge: '#1a271f', fill: '#2f4236', light: '#3c5244', dark: '#26362c' }, lip: '#18241c', text: '#e8f1e1' },
  ink: { face: { edge: '#0b1a0f', fill: '#15231c', light: '#1f3027', dark: '#101b15' }, lip: '#060c08', text: '#d3e2c9' },
  danger: { face: { edge: '#5a0f12', fill: '#ef4b3f', light: '#ff6f63', dark: '#c9332a' }, lip: '#a3271f', text: '#ffffff' },
}
