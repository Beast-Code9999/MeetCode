import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics } from '../hooks/useCtx'
import { useMissions } from '../hooks/useMissions'
import { formatDuration, useNow } from '../hooks/useNow'
import { useToasts } from '../hooks/useToasts'
import { frame, PANEL_DARK } from '../lib/frame'
import { play } from '../lib/sfx'
import { ICON_PALETTE, ICONS } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import { Chip, PixelBar, PixelButton, PixelCard } from './pixel/kit'
import { PixelIcon } from './pixel/PixelIcon'
import { Sprite } from './pixel/Sprite'

const KIND = { solo: { tone: 'croc', label: 'SOLO' }, social: { tone: 'hibiscus', label: 'SOCIAL' }, rival: { tone: 'sunset', label: 'RIVAL' } } as const

interface Reward { kind: string; amount?: number; cosmetic_id?: string; powerup?: string }

/** Daily missions + the croc chest (SPEC §24). */
export function MissionsCard() {
  const { profile, refreshProfile } = useAuth()
  const { byId, refreshOwned } = useCosmetics()
  const { push } = useToasts()
  const reduce = useReducedMotion()
  const now = useNow(1000)
  const { state, reload } = useMissions(`${profile?.mp}|${profile?.xp}|${profile?.coins}`)
  const [opening, setOpening] = useState(false)
  const [loot, setLoot] = useState<Reward[] | null>(null)

  const claim = async (key: string) => {
    const { data, error } = await supabase.rpc('claim_mission', { p_key: key })
    if (error) return push({ croc: 'wow', title: 'Not yet!', body: error.message })
    play('mission')
    const r = data as Reward
    push({ tone: 'success', croc: 'happy', title: 'Mission complete!', body: r.kind === 'coins' ? `+${r.amount} 🪙` : r.kind === 'xp' ? `+${r.amount} XP` : 'Reward claimed' })
    void refreshProfile()
    reload()
  }
  const openChest = async () => {
    setOpening(true)
    const [{ data, error }] = await Promise.all([supabase.rpc('claim_chest'), new Promise((r) => setTimeout(r, reduce ? 0 : 1200))])
    setOpening(false)
    if (error) return push({ croc: 'wow', title: 'Chest', body: error.message })
    setLoot(data as Reward[])
    play('chest')
    if (!reduce) confetti({ particleCount: 140, spread: 90, origin: { y: 0.4 }, zIndex: 9999, colors: ['#ffc53d', '#5cc531', '#ff6fa8'] })
    refreshOwned()
    void refreshProfile()
    reload()
  }

  const missions = state?.missions ?? []
  const allClaimed = missions.length === 3 && missions.every((m) => m.claimed)
  return (
    <PixelCard title="Daily missions" icon="star" action={state && <span className="font-ui text-xs text-zinc-400 tabular-nums">⏳ {formatDuration(new Date(state.ends_at).getTime() - now)}</span>}>
      <div className="space-y-2">
        {!state && <div className="h-24 animate-pulse bg-zinc-950" />}
        {missions.map((m) => {
          const done = m.progress >= m.target
          const k = KIND[m.kind]
          return (
            <div key={m.key} className="p-2" style={frame(PANEL_DARK, 2)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Chip tone={k.tone}>{k.label}</Chip>
                  <p className="mt-1 text-sm leading-snug font-semibold">{m.title}</p>
                </div>
                {m.claimed ? (
                  <span className="flex items-center gap-1 font-ui text-xs text-croc-300"><PixelIcon name="check" size={14} /> done</span>
                ) : (
                  <PixelButton size="sm" tone={done ? 'mango' : 'stone'} disabled={!done} onClick={() => void claim(m.key)}>
                    {m.reward.kind === 'coins' ? `🪙${m.reward.amount}` : `✨${m.reward.amount}`}
                  </PixelButton>
                )}
              </div>
              <PixelBar value={m.progress / m.target} tone={m.claimed ? 'billabong' : done ? 'mango' : k.tone === 'croc' ? 'croc' : k.tone} height={8} className="mt-1.5" label={`${m.progress}/${m.target}`} />
            </div>
          )
        })}
        {state && (
          <div className="flex items-center gap-3 pt-1">
            <motion.button
              disabled={!allClaimed || state.chest_claimed || opening}
              onClick={() => void openChest()}
              animate={reduce ? undefined : opening ? { rotate: [0, -12, 12, -12, 12, 0], scale: [1, 1.15, 1.25] } : allClaimed && !state.chest_claimed ? { y: [0, -4, 0] } : undefined}
              transition={opening ? { duration: 1.1 } : { duration: 0.9, repeat: Infinity }}
              className={`${allClaimed && !state.chest_claimed ? 'cursor-pointer' : 'cursor-default'} ${!allClaimed && !state.chest_claimed ? 'opacity-50 grayscale' : ''}`}
              aria-label="Open croc chest"
            >
              <Sprite grid={ICONS.chest} palette={ICON_PALETTE} scale={4} />
            </motion.button>
            <div className="text-sm">
              <p className="font-ui font-bold">Croc Chest</p>
              <p className="text-zinc-400">
                {state.chest_claimed ? 'Opened today. Back tomorrow!' : allClaimed ? <span className="text-amber-300">Ready! Tap to open</span> : 'Clear all 3 missions to unlock'}
              </p>
            </div>
          </div>
        )}
        <AnimatePresence>
          {loot && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap gap-2 p-2" style={frame(PANEL_DARK, 2)} onClick={() => setLoot(null)}>
              {loot.map((r, i) => (
                <Chip key={i} tone="mango">
                  {r.kind === 'coins' ? `🪙 +${r.amount}` : r.kind === 'xp' ? `✨ +${r.amount} XP` : r.kind === 'cosmetic' ? `🎨 ${byId.get(r.cosmetic_id ?? '')?.name ?? 'Cosmetic'}` : r.kind}
                </Chip>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </PixelCard>
  )
}
