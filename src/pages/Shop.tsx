import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useInventory } from '../hooks/useInventory'
import { useToasts } from '../hooks/useToasts'
import { frame, PANEL_DARK } from '../lib/frame'
import { artSize, DEN_BY_ID, DEN_PALETTE, denArt, surfaceGrid } from '../lib/den'
import { SHOP, type ShopItem } from '../lib/shop'
import { play } from '../lib/sfx'
import type { IconName } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import type { Cosmetic } from '../lib/types'
import { Chomp, CritterAvatar } from '../components/pixel/Croc'
import { Sprite } from '../components/pixel/Sprite'
import { Arcade, Chip, PixelButton, PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'
import { PixelIcon } from '../components/pixel/PixelIcon'
import { ThemeSwatch } from '../components/ThemePicker'

const ICON: Record<ShopItem, IconName> = { fog: 'fog', shuffle: 'shuffle', freeze_ray: 'ice', shield: 'shield', hint: 'hint', streak_freeze: 'ice' }

/** a den thing: its sprite, or a swatch of the wallpaper/floor */
function DenPreview({ c }: { c: Cosmetic }) {
  if (c.data.surface && c.data.key) {
    const { grid, base } = surfaceGrid(c.data.surface, c.data.key)
    return <Sprite grid={grid.slice(0, 22).map((r) => r.slice(0, 44).replace(/\./g, '~'))} palette={{ ...DEN_PALETTE, '~': base }} scale={3} />
  }
  const d = DEN_BY_ID.get(c.id)
  if (!d) return null
  const { w, h } = artSize(d.art)
  return <Sprite grid={denArt(d.art)} palette={DEN_PALETTE} scale={Math.min(3, 80 / Math.max(w, h * 1.1))} />
}

function Preview({ c, species, skin, hat }: { c: Cosmetic; species: string; skin: string; hat: string | null }) {
  if (c.type === 'den') return <DenPreview c={c} />
  if (c.type === 'app_theme') return <span className="block w-full max-w-[9rem]"><ThemeSwatch c={c} /></span>
  if (c.type === 'croc_hat') return <CritterAvatar species={species} skin={skin} hat={c.data.hat} size={72} pose="happy" bg="transparent" ring="transparent" />
  if (c.type === 'croc_skin') return <CritterAvatar species={species} skin={c.data.skin} hat={hat} size={72} pose="happy" bg="transparent" ring="transparent" />
  if (c.type === 'profile_frame' || c.type === 'avatar_border') return <CritterAvatar species={species} skin={skin} hat={hat} size={64} ring={c.data.color} badge={typeof c.data.emoji === 'string' ? c.data.emoji : undefined} />
  if (c.type === 'name_color') return <span className={`font-ui text-2xl font-bold ${c.data.class}`}>YourName</span>
  if (c.type === 'editor_theme') return (
    <div className="w-full p-2 font-mono text-xs" style={{ background: c.data.bg, color: c.data.fg }}>
      <span style={{ color: c.data.keyword }}>def</span> chomp(<span style={{ color: c.data.number }}>42</span>):<br />
      &nbsp;&nbsp;<span style={{ color: c.data.comment }}># snap snap</span><br />
      &nbsp;&nbsp;<span style={{ color: c.data.keyword }}>return</span> <span style={{ color: c.data.string }}>"yum"</span>
    </div>
  )
  return <span className="text-3xl">🎨</span>
}

/** SPEC §10.2 power-ups + §24 wardrobe. Coins are earned only, never bought with money. */
export default function Shop() {
  const { profile, refreshProfile } = useAuth()
  const { inv, reload } = useInventory()
  const { byId, owned, refreshOwned } = useCosmetics()
  const { push } = useToasts()
  const look = useCrocLook(profile)
  const [params, setParams] = useSearchParams()
  const [tab, setTabState] = useState<'powerups' | 'wardrobe' | 'den'>(() => (params.get('tab') === 'den' ? 'den' : params.get('tab') === 'wardrobe' ? 'wardrobe' : 'powerups'))
  const setTab = (t: typeof tab) => {
    setTabState(t)
    setParams(t === 'powerups' ? {} : { tab: t }, { replace: true })
  }

  const buy = async (item: ShopItem) => {
    const { error } = await supabase.rpc('buy_powerup', { p_item: item })
    if (error) return push({ croc: 'wow', title: 'Shop', body: error.message })
    play('coin')
    push({ tone: 'success', emoji: SHOP[item].emoji, title: `Bought ${SHOP[item].name}` })
    reload()
    void refreshProfile()
  }
  const buyCosmetic = async (c: Cosmetic) => {
    const { error } = await supabase.rpc('buy_cosmetic', { p_id: c.id })
    if (error) return push({ croc: 'wow', title: 'Wardrobe', body: error.message })
    play('chest')
    push({
      tone: 'celebrate', croc: 'happy', title: `${c.name} is yours!`,
      body: c.type === 'den' ? 'Find it in your den under Decorate.' : c.type === 'app_theme' ? 'Switch to it in Settings → Look.' : 'Equip it in Settings → Critter or Look.',
    })
    refreshOwned()
    void refreshProfile()
  }
  const forSale = [...byId.values()].filter((c) => c.source === 'shop' && c.data.price).sort((a, b) => (a.data.price ?? 0) - (b.data.price ?? 0))
  const wardrobe = forSale.filter((c) => c.type !== 'den')
  const den = forSale.filter((c) => c.type === 'den')
  const denGroups = [
    { title: 'Furniture', items: den.filter((c) => !c.data.surface) },
    { title: 'Wallpaper', items: den.filter((c) => c.data.surface === 'wall') },
    { title: 'Floors', items: den.filter((c) => c.data.surface === 'floor') },
  ]

  const card = (c: Cosmetic, i: number) => {
    const have = owned.has(c.id)
    const broke = (profile?.coins ?? 0) < (c.data.price ?? 0)
    const blurb = c.type === 'den' ? DEN_BY_ID.get(c.id)?.blurb : undefined
    return (
      <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.04 }}>
        <PixelCard className="h-full" bodyClass="flex h-full flex-col items-center gap-2 pt-3 text-center">
          <div className="flex h-24 w-full items-center justify-center overflow-hidden" style={frame(PANEL_DARK, 2)}>
            <Preview c={c} species={look.species} skin={look.skin} hat={look.hat} />
          </div>
          <p className="font-ui text-lg leading-tight font-bold">{c.name}</p>
          {blurb ? <p className="text-xs text-zinc-400">{blurb}</p> : <Chip tone="ink">{c.type === 'den' ? (c.data.surface === 'wall' ? 'wallpaper' : 'floor') : c.type.replace('_', ' ')}</Chip>}
          <PixelButton className="mt-auto" tone={have ? 'stone' : 'mango'} block disabled={have || broke} onClick={() => void buyCosmetic(c)}>
            {have ? '✓ Owned' : `🪙 ${c.data.price}`}
          </PixelButton>
        </PixelCard>
      </motion.div>
    )
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <div className="flex flex-wrap items-end gap-3">
        <Chomp pose="wink" hat="akubra" scale={2} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl">Chomp's Trading Post</h1>
          <SpeechBubble className="mt-1 text-sm">That's not a power-up… <b>THIS</b> is a power-up. Coins only, no real money, fair dinkum.</SpeechBubble>
        </div>
        <div className="flex items-center gap-2 p-2" style={frame(PANEL_DARK, 2)}>
          <PixelIcon name="coin" size={24} />
          <Arcade className="text-xl text-amber-300 tabular-nums">{profile?.coins ?? 0}</Arcade>
        </div>
      </div>
      <PixelTabs value={tab} onChange={setTab} tabs={[{ id: 'powerups', label: 'Power-ups', icon: 'bolt' }, { id: 'wardrobe', label: 'Wardrobe', icon: 'crown' }, { id: 'den', label: 'Den', icon: 'home' }]} />

      {tab === 'powerups' ? (
        <>
          <p className="text-sm text-zinc-300">Earn coins from first solves (5/10/20), the daily (+10), duel wins (+15), missions, chests and weekly podiums. Hold max 3 of each power-up.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(SHOP) as ShopItem[]).map((k, i) => {
              const s = SHOP[k]
              const have = k === 'streak_freeze' ? profile?.freezes ?? 0 : inv[k] ?? 0
              const full = have >= s.max
              const broke = (profile?.coins ?? 0) < s.price
              return (
                <motion.div key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <PixelCard className="h-full" bodyClass="flex h-full flex-col pt-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2" style={frame(PANEL_DARK, 2)}><PixelIcon name={ICON[k]} size={32} /></div>
                      <div>
                        <p className="font-ui text-lg font-bold">{s.name}</p>
                        <Chip tone="stone">have {have}/{s.max}</Chip>
                      </div>
                    </div>
                    <p className="mt-2 flex-1 text-sm text-zinc-200">{s.effect}</p>
                    <PixelButton className="mt-3" tone="mango" block disabled={full || broke} onClick={() => void buy(k)}>{full ? 'Maxed' : `🪙 ${s.price}`}</PixelButton>
                  </PixelCard>
                </motion.div>
              )
            })}
          </div>
        </>
      ) : tab === 'wardrobe' ? (
        <>
          <p className="text-sm text-zinc-300">Dress up your critter. Some things only drop from the Season Pass and mystery boxes; these ones are for sale.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{wardrobe.map((c, i) => card(c, i))}</div>
        </>
      ) : (
        <>
          <p className="text-sm text-zinc-300">Kit out your critter's den, then arrange it in <Link to="/den" className="font-bold text-amber-300 underline">My Den</Link>. Your mates can visit and leave a 🔥 (that's +5 🪙 for you).</p>
          {denGroups.map((g) => (
            <section key={g.title} className="space-y-2">
              <h2 className="font-ui text-sm font-extrabold tracking-wider text-zinc-400 uppercase">{g.title}</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{g.items.map((c, i) => card(c, i))}</div>
            </section>
          ))}
        </>
      )}
    </main>
  )
}
