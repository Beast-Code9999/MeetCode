import { useEffect, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { badgeMeta } from '../lib/badges'
import { frame } from '../lib/frame'
import { MODIFIERS, type ModifierKey } from '../lib/modifiers'
import { QUESTS } from '../lib/problems'
import { useGuest } from '../hooks/useCtx'
import type { SubmitResponse } from '../lib/types'
import { Arcade, Chip } from './pixel/kit'

/** "CHOMPED!" panel: MP counter ticking up + breakdown chips (SPEC §19.3). */
export function AcBreakdown({ result }: { result: SubmitResponse }) {
  const reduce = useReducedMotion()
  const { openSignup } = useGuest()
  const extra = (result.crown?.status === 'stolen' ? 15 : 0) + result.bounties_claimed.reduce((s, b) => s + b.amount, 0)
  const total = result.mp_delta + extra
  const [shown, setShown] = useState(reduce ? total : 0)

  useEffect(() => {
    if (reduce) return
    const controls = animate(0, total, { duration: Math.min(1.4, 0.4 + total / 100), ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) })
    return () => controls.stop()
  }, [total, reduce])

  const chips: string[] = result.breakdown.map((b) => {
    if (b.key === 'base') return `${b.label} ${b.value}`
    if (b.mult) return `${b.emoji ?? ''} ×${b.mult}`
    return `${b.emoji ?? ''} ${b.label} +${b.pct}%`
  })
  if (result.crown?.status === 'stolen') chips.push(`👑 Crown stolen from ${result.crown.from} +15`)
  for (const b of result.bounties_claimed) chips.push(`💰 ${b.poster}'s bounty +${b.amount}`)

  const perks: string[] = []
  if (result.coins_delta) perks.push(`🪙 +${result.coins_delta}`)
  if (result.xp_delta) perks.push(`✨ +${result.xp_delta} XP`)
  if (result.streak) perks.push(`🔥 ${result.streak}-day streak`)
  if (result.crown?.status === 'claimed') perks.push('👑 You hold the crown!')
  if (result.crown?.status === 'improved') perks.push('👑 Crown record improved')
  if (result.modifier) {
    const m = MODIFIERS[result.modifier.key as ModifierKey]
    perks.push(result.modifier.respected ? `🎲 ${m?.name} respected` : `🎲 ${m?.name} not respected (no bonus)`)
  }
  for (const q of result.quests_completed) {
    const quest = QUESTS.find((x) => x.id === q)
    perks.push(`${quest?.emoji ?? '🗺️'} ${quest?.name ?? q} conquered! +200 XP +50 🪙`)
  }
  for (const b of result.badges) perks.push(`${badgeMeta(b).emoji} ${badgeMeta(b).name} badge`)
  if (result.mystery_box_available) perks.push('🎁 Mystery box waiting on the home page')

  return (
    <motion.div initial={{ opacity: 0, y: 12, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="p-3" style={frame({ edge: '#1f4a10', fill: '#173d15', light: '#2a6324', dark: '#123210' }, 3, '#050b07')}>
      <div className="flex items-center justify-between gap-4">
        <motion.div initial={reduce ? undefined : { scale: 2.2, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>
          <Arcade className="text-xl text-croc-300 text-outline sm:text-2xl">CHOMPED!</Arcade>
          {!result.first_solve && total === 0 && <p className="mt-1 text-sm text-zinc-300">Already solved, so 0 MP. Still feeds your streak. 🐊</p>}
        </motion.div>
        {total > 0 && (
          <motion.span className="font-arcade text-2xl text-amber-300 tabular-nums text-outline sm:text-3xl" animate={reduce ? undefined : { scale: [1, 1.2, 1] }} transition={{ delay: 1.2, duration: 0.4 }}>
            +{shown}
            <span className="ml-1 text-sm text-amber-200">MP</span>
          </motion.span>
        )}
      </div>
      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {chips.map((c, i) => (
            <motion.span key={c} initial={{ opacity: 0, y: 6, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.25 + i * 0.15 }}>
              <Chip tone={i === 0 ? 'stone' : 'mango'}>{c}</Chip>
            </motion.span>
          ))}
        </div>
      )}
      {perks.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-ui text-xs text-zinc-200">
          {perks.map((p) => <span key={p}>{p}</span>)}
        </div>
      )}
      <p className="mt-2 text-right font-ui text-xs text-zinc-300">
        {result.old_mp} → <span className="font-bold text-amber-300">{result.new_mp} MP</span>
      </p>
      {result.guest && (
        <button onClick={() => openSignup('put these points on the leaderboard')} className="mt-2 w-full px-2 py-1.5 text-left font-ui text-xs text-violet-100 hover:brightness-125" style={{ ...frame({ edge: '#3b2f6b', fill: '#1b1533' }, 2), borderStyle: 'dashed' }}>
          👻 Guest points are real but only you can see them. <b className="text-amber-300 underline">Sign up</b> to put them on the leaderboard (First Bloods and crowns start counting too).
        </button>
      )}
    </motion.div>
  )
}
