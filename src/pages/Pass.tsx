import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics } from '../hooks/useCtx'
import { formatDuration, useNow } from '../hooks/useNow'
import { useToasts } from '../hooks/useToasts'
import { PASS_LEVELS, XP_PER_LEVEL } from '../lib/ranking'
import { SHOP, type ShopItem } from '../lib/shop'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import type { Cosmetic } from '../lib/types'
import { Spinner } from '../components/ui'
import { frame, PANEL_DARK } from '../lib/frame'
import { Chomp } from '../components/pixel/Croc'
import { PixelBar, PixelButton, SpeechBubble } from '../components/pixel/kit'

interface Reward { kind: string; amount?: number; powerup?: string; cosmetic_id?: string; big?: boolean }
interface Track { month: string; xp: number; level: number; ends_at: string; rewards: { level: number; reward: Reward; cosmetic: Cosmetic | null; claimed: boolean }[] }

const rewardLabel = (r: Reward, c: Cosmetic | null) =>
  r.kind === 'coins' ? `🪙 ${r.amount}` : r.kind === 'powerup' ? `${SHOP[r.powerup as ShopItem]?.emoji} ${SHOP[r.powerup as ShopItem]?.name}` : r.kind === 'streak_freeze' ? '🧊 Streak Freeze' : r.kind === 'xp' ? `✨ ${r.amount} XP` : `🎨 ${c?.name ?? 'Cosmetic'}`

/** SPEC §15: 30 levels a month, 100 XP each; level 30 is unique to the month. */
export default function Pass() {
  const { refreshProfile } = useAuth()
  const { refreshOwned } = useCosmetics()
  const { push } = useToasts()
  const now = useNow(1000)
  const [track, setTrack] = useState<Track | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  useEffect(() => {
    supabase.rpc('get_pass_track').then(({ data, error }) => {
      if (error) push({ tone: 'error', emoji: '🎟️', title: 'Pass', body: error.message })
      else setTrack(data as Track)
    })
  }, [version, push])

  const claim = async (level: number) => {
    const { error } = await supabase.rpc('claim_pass_reward', { p_level: level })
    if (error) return push({ tone: 'error', emoji: '🎟️', title: 'Claim', body: error.message })
    play('coin')
    confetti({ particleCount: level % 10 === 0 ? 200 : 60, spread: 70, origin: { y: 0.6 }, zIndex: 9999 })
    refreshOwned()
    void refreshProfile()
    reload()
  }

  if (!track) return <Spinner />
  const monthName = new Date(track.month + 'T00:00:00').toLocaleString(undefined, { month: 'long', year: 'numeric' })
  const inLevel = track.level >= PASS_LEVELS ? XP_PER_LEVEL : track.xp % XP_PER_LEVEL

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          <Chomp pose="happy" hat="party" scale={1.6} />
          <div>
            <h1 className="font-display text-3xl">Season Pass · {monthName}</h1>
            <SpeechBubble className="mt-1 text-xs">Resets in {formatDuration(new Date(track.ends_at).getTime() - now)}. Unclaimed rewards auto-claim at reset.</SpeechBubble>
          </div>
        </div>
        <div className="w-full max-w-xs">
          <div className="flex justify-between font-ui text-sm"><span className="font-bold">Level {track.level}</span><span className="text-zinc-300">{inLevel}/{XP_PER_LEVEL} XP</span></div>
          <PixelBar value={inLevel / XP_PER_LEVEL} tone="violet" segments={10} className="mt-1" />
        </div>
      </div>
      <p className="font-ui text-xs text-zinc-400">XP: first solves 30/60/120 · re-solves 25% · daily 40 · duel played 20 (+30 win) · quest 200 · missions · hypes · mystery box.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {track.rewards.map(({ level, reward, cosmetic, claimed }) => {
          const reached = level <= track.level
          const big = level % 10 === 0
          return (
            <motion.div key={level} whileHover={{ y: -2 }} className={`relative flex flex-col p-2.5 ${reached ? '' : 'opacity-60'}`}
              style={frame(big ? { edge: '#6b4507', fill: '#3a2a0e', light: '#4d3812', dark: '#2e210b' } : PANEL_DARK, 2, big ? '#050b07' : undefined)}>
              <span className="font-ui text-[11px] font-black text-zinc-400">LV {level}</span>
              <span className={`mt-1 flex-1 font-ui text-sm font-bold ${big ? 'text-amber-200' : ''}`}>{rewardLabel(reward, cosmetic)}</span>
              {level === 30 && <span className="mt-1 font-ui text-[10px] font-bold tracking-wider text-hibiscus-300 uppercase">Only this month. Never returns.</span>}
              <PixelButton size="sm" className="mt-2" tone={claimed ? 'stone' : reached ? 'mango' : 'ink'} disabled={!reached || claimed} onClick={() => void claim(level)}>
                {claimed ? '✓ Claimed' : reached ? 'Claim' : '🔒'}
              </PixelButton>
            </motion.div>
          )
        })}
      </div>
    </main>
  )
}
