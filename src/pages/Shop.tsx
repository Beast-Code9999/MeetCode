import { useState } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useInventory } from '../hooks/useInventory'
import { useToasts } from '../hooks/useToasts'
import { frame, PANEL_DARK } from '../lib/frame'
import { SHOP, type ShopItem } from '../lib/shop'
import { play } from '../lib/sfx'
import type { IconName } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import type { Cosmetic } from '../lib/types'
import { Chomp, CritterAvatar } from '../components/pixel/Croc'
import { Arcade, Chip, PixelButton, PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'
import { PixelIcon } from '../components/pixel/PixelIcon'
import { ThemeSwatch } from '../components/ThemePicker'

const ICON: Record<ShopItem, IconName> = { fog: 'fog', shuffle: 'shuffle', freeze_ray: 'ice', shield: 'shield', hint: 'hint', streak_freeze: 'ice' }

function Preview({ c, species, skin, hat }: { c: Cosmetic; species: string; skin: string; hat: string | null }) {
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
  const [tab, setTab] = useState<'powerups' | 'wardrobe'>('powerups')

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
    push({ tone: 'celebrate', croc: 'happy', title: `${c.name} is yours!`, body: c.type === 'app_theme' ? 'Switch to it in Settings → App colours.' : 'Equip it in Settings → wardrobe.' })
    refreshOwned()
    void refreshProfile()
  }
  const wardrobe = [...byId.values()].filter((c) => c.source === 'shop' && c.data.price).sort((a, b) => (a.data.price ?? 0) - (b.data.price ?? 0))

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
      <PixelTabs value={tab} onChange={setTab} tabs={[{ id: 'powerups', label: 'Power-ups', icon: 'bolt' }, { id: 'wardrobe', label: 'Wardrobe', icon: 'crown' }]} />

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
      ) : (
        <>
          <p className="text-sm text-zinc-300">Dress up your critter. Some things only drop from the Season Pass and mystery boxes; these ones are for sale.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wardrobe.map((c, i) => {
              const have = owned.has(c.id)
              const broke = (profile?.coins ?? 0) < (c.data.price ?? 0)
              return (
                <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <PixelCard className="h-full" bodyClass="flex h-full flex-col items-center gap-2 pt-3 text-center">
                    <div className="flex h-24 w-full items-center justify-center" style={frame(PANEL_DARK, 2)}>
                      <Preview c={c} species={look.species} skin={look.skin} hat={look.hat} />
                    </div>
                    <p className="font-ui text-lg font-bold">{c.name}</p>
                    <Chip tone="ink">{c.type.replace('_', ' ')}</Chip>
                    <PixelButton className="mt-auto" tone={have ? 'stone' : 'mango'} block disabled={have || broke} onClick={() => void buyCosmetic(c)}>
                      {have ? '✓ Owned' : `🪙 ${c.data.price}`}
                    </PixelButton>
                  </PixelCard>
                </motion.div>
              )
            })}
          </div>
        </>
      )}
    </main>
  )
}
