// SPEC §26.3 App themes. A theme is just { accent, hue }: we re-hue the whole "Night Swamp" palette in OKLCH,
// keeping every colour's lightness, so text contrast is exactly what the default palette was tuned for.
// Themes live in the cosmetics table (type 'app_theme'); with none equipped you get your critter's theme.
import { hexToOklch, rehue } from './color'
import type { Cosmetic } from './types'

export interface ThemeSpec {
  /** the theme's signature colour (buttons, highlights, links) */
  accent: string
  /** hue for the neutrals (surfaces + text); defaults to the accent's hue */
  hue?: number
  /** neutral tint strength (1 = like the default swamp green, 0 = pure grey) */
  tint?: number
}

/** Your critter's free theme when nothing is equipped. */
export const THEME_BY_SPECIES: Record<string, string> = {
  croc: 'app-billabong', roo: 'app-red-centre', kooka: 'app-kingfisher', frilly: 'app-escarpment', frog: 'app-rainforest',
  barra: 'app-estuary', crab: 'app-mud-crab', python: 'app-spinifex', cocky: 'app-sulphur-crest',
}
export const DEFAULT_THEME_ID = 'app-billabong'

// The default palette (index.css @theme + frame.ts). Everything below is derived from these.
const ACCENT = { 200: '#d2f7a8', 300: '#b0ec78', 400: '#86dc4c', 500: '#5cc531', 600: '#43a01f', 700: '#317a17', 800: '#235713', 900: '#183d0e' } as const
const NEUTRAL = { 50: '#f4f9ef', 100: '#e6efdf', 200: '#cfdec6', 300: '#b2c7a9', 400: '#95ad8d', 500: '#78906f', 600: '#536a53', 700: '#36493c', 800: '#22332a', 900: '#15231c', 950: '#0c1611' } as const
/** Surfaces used by frame(): name → default hex. */
export const SURFACE = {
  'panel-edge': '#2a3e32', 'panel-fill': '#152219', 'panel-light': '#1c2c22',
  'dark-edge': '#233429', 'dark-fill': '#0f1913', 'dark-light': '#132019',
  'raised-edge': '#36503f', 'raised-fill': '#1a2b21', 'raised-light': '#233a2c',
  'stone-edge': '#1a271f', 'stone-fill': '#2f4236', 'stone-light': '#3c5244', 'stone-dark': '#26362c', 'stone-lip': '#18241c', 'stone-text': '#e8f1e1',
  'ink-edge': '#0b1a0f', 'ink-fill': '#15231c', 'ink-light': '#1f3027', 'ink-dark': '#101b15', 'ink-lip': '#060c08', 'ink-text': '#d3e2c9',
  'tile': '#2f4538',
} as const
/** The primary (accent) button. */
export const ACCENT_BUTTON = { edge: '#1f4a10', fill: '#5cc531', light: '#7fd84c', dark: '#43a01f', lip: '#2f7a17', text: '#0a1a07' } as const

export const surface = (k: keyof typeof SURFACE) => `var(--s-${k}, ${SURFACE[k]})`
export const accentBtn = (k: keyof typeof ACCENT_BUTTON) => `var(--a-${k}, ${ACCENT_BUTTON[k]})`

const BASE_ACCENT = hexToOklch(ACCENT[500])

/** CSS custom properties for a theme ({} = the built-in billabong defaults). */
export function themeVars(spec: ThemeSpec | null | undefined): Record<string, string> {
  if (!spec?.accent) return {}
  if (spec.accent.toLowerCase() === ACCENT[500] && spec.hue === undefined && spec.tint === undefined) return {} // the original
  const a = hexToOklch(spec.accent)
  const hue = a.h
  const chroma = a.c / BASE_ACCENT.c
  const nHue = spec.hue ?? hue
  const nTint = spec.tint ?? 1
  const vars: Record<string, string> = {}
  for (const [k, v] of Object.entries(ACCENT)) vars[`--color-croc-${k}`] = rehue(v, hue, chroma)
  for (const [k, v] of Object.entries(NEUTRAL)) vars[`--color-zinc-${k}`] = rehue(v, nHue, nTint)
  for (const [k, v] of Object.entries(SURFACE)) vars[`--s-${k}`] = rehue(v, nHue, nTint)
  for (const [k, v] of Object.entries(ACCENT_BUTTON)) vars[`--a-${k}`] = k === 'text' ? rehue(v, hue, Math.min(1, chroma)) : rehue(v, hue, chroma)
  vars['--theme-glow'] = rehue(ACCENT[500], hue, chroma)
  return vars
}

export function specOf(c: Cosmetic | undefined | null): ThemeSpec | null {
  if (!c || c.type !== 'app_theme' || !c.data.accent) return null
  return { accent: c.data.accent, hue: c.data.hue, tint: c.data.tint }
}

// ── applying (document root) + a tiny cache so a reload doesn't flash the default green first
const CACHE_KEY = 'meetcode-theme'
let applied: string[] = []

export function applyTheme(spec: ThemeSpec | null, root: HTMLElement = document.documentElement) {
  const vars = themeVars(spec)
  for (const k of applied) if (!(k in vars)) root.style.removeProperty(k)
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  applied = Object.keys(vars)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', vars['--color-zinc-950'] ?? NEUTRAL[950])
  try {
    if (spec) localStorage.setItem(CACHE_KEY, JSON.stringify(spec))
    else localStorage.removeItem(CACHE_KEY)
  } catch {
    /* ignore */
  }
}

export function applyCachedTheme() {
  try {
    const spec = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as ThemeSpec | null
    if (spec?.accent) applyTheme(spec)
  } catch {
    /* ignore */
  }
}

/** Which theme a player sees: the equipped one, else their critter's. */
export function activeThemeId(equipped: string | undefined, species: string | undefined): string {
  return equipped || THEME_BY_SPECIES[species ?? 'croc'] || DEFAULT_THEME_ID
}

/** Lock state for the picker. */
export function themeLock(c: Cosmetic, owned: Set<string>, tierIdx: number): { locked: boolean; why?: string } {
  if (c.source === 'free' || owned.has(c.id)) return { locked: false }
  if (c.source === 'tier') {
    const need = Number(c.data.tier ?? 0)
    return tierIdx >= need ? { locked: false } : { locked: true, why: `tier:${need}` }
  }
  if (c.source === 'shop') return { locked: true, why: `shop:${c.data.price ?? 0}` }
  return { locked: true, why: c.source }
}
