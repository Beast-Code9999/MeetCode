import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { SHOP, type ShopItem } from '../lib/shop'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import { darwinDayStart } from '../lib/time'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics } from '../hooks/useCtx'
import { frame, PANEL_DARK } from '../lib/frame'
import { ICON_PALETTE, ICONS } from '../lib/sprites'
import { Sprite } from './pixel/Sprite'
import { useToasts } from '../hooks/useToasts'

interface Reward { kind: string; amount?: number; powerup?: string; cosmetic_id?: string; jackpot?: boolean; note?: string }

/** SPEC §12 daily Mystery Box: shake → burst. Roll is server-side. */
export function MysteryBox({ version = 0 }: { version?: number }) {
  const { profile, refreshProfile } = useAuth()
  const { byId, refreshOwned } = useCosmetics()
  const { push } = useToasts()
  const reduce = useReducedMotion()
  const [state, setState] = useState<'loading' | 'locked' | 'ready' | 'opening' | 'opened'>('loading')
  const [reward, setReward] = useState<Reward | null>(null)
  const uid = profile?.id

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    supabase.from('mystery_boxes').select('day, opened_at, reward').eq('user_id', uid).order('day', { ascending: false }).limit(1).then(({ data }) => {
      if (cancelled) return
      const box = data?.[0]
      const today = new Date(darwinDayStart().getTime() + 9.5 * 3600_000).toISOString().slice(0, 10)
      if (box && !box.opened_at) setState('ready')
      else if (box && box.day === today) {
        setReward(box.reward as Reward)
        setState('opened')
      } else setState('locked')
    })
    return () => {
      cancelled = true
    }
  }, [uid, version])

  const open = async () => {
    setState('opening')
    const [{ data, error }] = await Promise.all([supabase.rpc('open_mystery_box'), new Promise((r) => setTimeout(r, reduce ? 0 : 1100))])
    if (error) {
      push({ tone: 'error', emoji: '🎁', title: 'Box', body: error.message })
      setState('locked')
      return
    }
    const r = data as Reward
    setReward(r)
    setState('opened')
    play('coin')
    if (!reduce) confetti({ particleCount: r.jackpot ? 250 : 80, spread: 70, origin: { y: 0.6 }, zIndex: 9999 })
    refreshOwned()
    void refreshProfile()
  }

  const label = (r: Reward) => {
    if (r.kind === 'coins') return `${r.jackpot ? '💎 JACKPOT! ' : ''}🪙 ${r.amount} coins${r.note ? ` (${r.note})` : ''}`
    if (r.kind === 'xp') return `✨ ${r.amount} XP`
    if (r.kind === 'powerup') { const s = SHOP[r.powerup as ShopItem]; return `${s?.emoji} ${s?.name ?? r.powerup}` }
    if (r.kind === 'streak_freeze') return '🧊 Streak Freeze'
    if (r.kind === 'cosmetic') return `🎨 ${byId.get(r.cosmetic_id ?? '')?.name ?? 'Cosmetic'}`
    return '🎁'
  }

  return (
    <div className="flex items-center gap-3 p-2" style={frame(PANEL_DARK, 2)}>
      <motion.button
        disabled={state !== 'ready'}
        onClick={() => void open()}
        className={`${state === 'ready' ? 'cursor-pointer' : 'cursor-default'} ${state === 'locked' ? 'opacity-40 grayscale' : ''}`}
        animate={
          reduce ? undefined
            : state === 'ready' ? { rotate: [0, -8, 8, -8, 0], y: [0, -3, 0] }
            : state === 'opening' ? { rotate: [0, -20, 20, -20, 20, 0], scale: [1, 1.1, 1.2, 1.3, 1.5, 0] }
            : undefined
        }
        transition={state === 'ready' ? { duration: 0.8, repeat: Infinity, repeatDelay: 1.5 } : { duration: 1.1 }}
        aria-label="Open mystery box"
      >
        <Sprite grid={ICONS.gift} palette={ICON_PALETTE} scale={5} />
      </motion.button>
      <div className="min-w-0 text-sm">
        <p className="font-ui font-bold">Mystery Box</p>
        <AnimatePresence mode="wait">
          <motion.p key={state} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-zinc-400">
            {state === 'loading' && '…'}
            {state === 'locked' && 'Solve anything today to unlock'}
            {state === 'ready' && <span className="text-amber-300">Ready! Tap to open</span>}
            {state === 'opening' && 'Opening…'}
            {state === 'opened' && reward && <span className="text-emerald-300">{label(reward)}</span>}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  )
}
