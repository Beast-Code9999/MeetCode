import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useCosmetics } from '../hooks/useCtx'
import { useSky, useSkyPrefs } from '../hooks/useSky'
import { BIOMES, biomeFor } from '../lib/biomes'
import { frame, PANEL_DARK, TONES } from '../lib/frame'
import { TIERS, tierIndex } from '../lib/ranking'
import { skyPrefs, type SkyMode } from '../lib/skyPrefs'
import { activeThemeId, themeLock, themeVars, THEME_BY_SPECIES, specOf } from '../lib/themes'
import type { Cosmetic, CosmeticType, Profile } from '../lib/types'
import { SwampScene } from './pixel/SwampScene'
import { skyCaption } from '../lib/skyText'

const GROUPS = [
  { source: 'free', title: 'Critter homes', hint: 'Every critter’s colours are free' },
  { source: 'tier', title: 'Rank rewards', hint: 'Unlocked by evolving' },
  { source: 'shop', title: 'Trading Post', hint: 'Bought with coins' },
] as const

/** A mini mock-up of the app in a theme: surface, text, accent button and a progress bar. */
export function ThemeSwatch({ c }: { c: Cosmetic }) {
  const v = themeVars(specOf(c))
  const get = (k: string, d: string) => v[k] ?? d
  return (
    <span className="flex h-14 w-full flex-col justify-between overflow-hidden rounded-lg p-1.5" style={{ background: get('--color-zinc-900', '#15231c'), border: `2px solid ${get('--s-panel-edge', '#2a3e32')}` }} aria-hidden>
      <span className="flex items-center gap-1">
        <span className="h-1.5 w-8 rounded-full" style={{ background: get('--color-zinc-300', '#b2c7a9') }} />
        <span className="h-1.5 w-4 rounded-full" style={{ background: get('--color-zinc-600', '#536a53') }} />
      </span>
      <span className="flex items-center gap-1">
        <span className="h-3.5 w-9 rounded-md" style={{ background: get('--a-fill', '#5cc531'), boxShadow: `0 2px 0 ${get('--a-lip', '#2f7a17')}` }} />
        <span className="h-1.5 flex-1 rounded-full" style={{ background: get('--color-croc-400', '#86dc4c') }} />
      </span>
    </span>
  )
}

export function ThemePicker({ profile, equip }: { profile: Profile; equip: (slot: CosmeticType, id: string) => Promise<void> }) {
  const { byId, owned } = useCosmetics()
  const tier = tierIndex(profile.mp)
  const themes = useMemo(() => [...byId.values()].filter((c) => c.type === 'app_theme'), [byId])
  const active = activeThemeId(profile.equipped.app_theme, profile.croc?.species)
  const mine = THEME_BY_SPECIES[profile.croc?.species ?? 'croc']
  if (themes.length === 0) return <p className="text-sm text-zinc-400">Themes are loading… (if this sticks, the database needs the latest schema.sql)</p>

  return (
    <div className="space-y-4">
      {GROUPS.map((g) => {
        const list = themes.filter((c) => c.source === g.source).sort((a, b) => (a.data.tier ?? 0) - (b.data.tier ?? 0) || (a.data.price ?? 0) - (b.data.price ?? 0))
        return (
          <div key={g.source}>
            <p className="mb-1.5 font-ui text-sm font-extrabold">{g.title} <span className="font-semibold text-zinc-400">· {g.hint}</span></p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" role="radiogroup" aria-label={g.title}>
              {list.map((c) => {
                const on = active === c.id
                const lock = themeLock(c, owned, tier)
                const [kind, val] = (lock.why ?? '').split(':')
                const label = lock.locked ? (kind === 'tier' ? `🔒 ${TIERS[Number(val)]?.emoji} ${TIERS[Number(val)]?.name}` : `🔒 🪙 ${val}`) : c.id === mine && !profile.equipped.app_theme ? 'Your critter’s' : ''
                const pick = () => void equip('app_theme', c.id === mine ? '' : c.id) // your critter's theme = "follow my critter"
                const body = (
                  <>
                    <ThemeSwatch c={c} />
                    <span className={`mt-1 block truncate text-left font-ui text-xs font-extrabold ${on ? 'text-zinc-950' : 'text-zinc-100'}`}>{c.data.emoji as string} {c.name}</span>
                    {label && <span className={`block truncate text-left font-ui text-[11px] font-bold ${on ? 'text-zinc-900' : 'text-zinc-400'}`}>{label}</span>}
                  </>
                )
                const style = frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')
                if (lock.locked && kind === 'shop') return <Link key={c.id} to="/shop" className="px-press block p-1.5 opacity-70" style={style} title={`${c.name}: buy it in the Trading Post`}>{body}</Link>
                return (
                  <button key={c.id} role="radio" aria-checked={on} disabled={lock.locked} onClick={pick} className="px-press block p-1.5" style={style} title={lock.locked ? `${c.name}: reach ${TIERS[Number(val)]?.name} to unlock` : c.name}>
                    {body}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const MODES: { id: SkyMode; label: string }[] = [
  { id: 'live', label: '🕰️ Real time' },
  { id: 'dawn', label: '🌅 Dawn' },
  { id: 'day', label: '☀️ Day' },
  { id: 'dusk', label: '🌇 Dusk' },
  { id: 'night', label: '🌙 Night' },
]

/** Billabong sky settings with a live preview of your critter's home. */
export function SkySettings({ species, skin, Toggle }: { species: string; skin: string; Toggle: (p: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) => ReactNode }) {
  const prefs = useSkyPrefs()
  const sky = useSky()
  const biome = biomeFor(species)
  return (
    <div className="space-y-3">
      <SwampScene className="aspect-[200/64] w-full overflow-hidden rounded-xl" species={species} skin={skin} seed={7} />
      <p className="text-sm text-zinc-300">
        <b className="text-white">{skyCaption(sky, biome)}</b>. Your home is the <b className="text-white">{BIOMES[biome].name}</b> ({BIOMES[biome].blurb.toLowerCase()}). The sky follows your clock; weather and seasons follow Darwin, and everyone sees the same storm.
      </p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Time of day">
        {MODES.map((m) => {
          const on = prefs.mode === m.id
          return (
            <button key={m.id} role="radio" aria-checked={on} onClick={() => skyPrefs.set({ mode: m.id })} className={`px-press px-3 py-1.5 font-ui text-sm font-bold ${on ? 'text-zinc-950' : 'text-zinc-200'}`} style={frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')}>
              {m.label}
            </button>
          )
        })}
      </div>
      <div className="divide-y divide-zinc-800">
        {Toggle({ on: prefs.weather, onChange: (v) => skyPrefs.set({ weather: v }), label: 'Weather', hint: 'Storms, rain, rainbows and smoky haze, following the Top End seasons.' })}
        {Toggle({ on: prefs.wildlife, onChange: (v) => skyPrefs.set({ wildlife: v }), label: 'Wildlife', hint: 'Birds, bats, jumping fish, fireflies and shooting stars.' })}
      </div>
    </div>
  )
}
