import { useEffect, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useAuth } from '../hooks/useAuth'
import { speciesById } from '../lib/critters'
import { frame, PANEL_RAISED } from '../lib/frame'
import { tierIndex } from '../lib/ranking'
import { play } from '../lib/sfx'
import { TIER_HATS } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import { Critter } from '../components/pixel/Croc'
import { Arcade, PixelButton, SpeechBubble } from '../components/pixel/kit'
import { SwampScene } from '../components/pixel/SwampScene'
import { input } from '../components/styles'

/** SPEC §25: a guest just signed up. Same critter and progress; now they pick the handle everyone sees. */
export default function ClaimHandle() {
  const { profile, refreshProfile, signOut } = useAuth()
  const reduce = useReducedMotion()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const valid = /^[a-z0-9_]{3,20}$/.test(name) && !name.startsWith('guest_')
  const sp = speciesById(profile?.croc?.species)
  const critter = profile?.croc?.name || sp.defaultName

  useEffect(() => {
    play('evolve', 0.4)
    if (!reduce) confetti({ particleCount: 110, spread: 90, origin: { y: 0.5 }, zIndex: 9999, colors: ['#5cc531', '#ffc53d', '#ff6fa8', '#9b6bff'] })
  }, [reduce])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('set_username', { p_username: name })
    setBusy(false)
    if (error) return setError(error.message)
    await refreshProfile()
  }

  return (
    <SwampScene className="min-h-screen" w={160} h={100} seed={23} skin={profile?.croc?.skin} species={profile?.croc?.species}>
      <main className="flex min-h-screen items-center justify-center p-4">
        <motion.form initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} onSubmit={(e) => void submit(e)} className="w-full max-w-md p-5" style={frame(PANEL_RAISED, 3, '#050b07')}>
          <div className="flex flex-col items-center text-center">
            <Arcade className="text-lg text-croc-300 sm:text-xl">SAVED!</Arcade>
            <div className="mt-3 flex items-end gap-2">
              <Critter species={sp.id} skin={profile?.croc?.skin ?? 'classic'} hat={TIER_HATS[Math.max(0, tierIndex(profile?.mp ?? 1000))]} pose="happy" scale={2.5} walk />
              <SpeechBubble tail="left" className="mb-6 max-w-[12rem] text-sm">We're official! Everything you earned is safe.</SpeechBubble>
            </div>
            <h1 className="mt-3 font-display text-3xl">Claim your handle</h1>
            <p className="mt-1 text-sm text-zinc-300">
              {critter} keeps all {profile?.mp ?? 1000} MP and your {profile?.streak ?? 0}-day streak. Pick the name your mates will see on the leaderboard.
            </p>
          </div>
          <label className="mt-4 block">
            <span className="font-ui text-sm font-extrabold">Your handle</span>
            <input autoFocus className={`${input} mt-1 font-mono`} maxLength={20} placeholder="e.g. kevin_codes" value={name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
            <span className="font-ui text-xs text-zinc-400">3–20 characters: a–z, 0–9, _ · shows on the leaderboard</span>
          </label>
          <PixelButton type="submit" block size="lg" className="mt-5" disabled={!valid || busy}>{busy ? 'Claiming…' : 'Onto the leaderboard!'}</PixelButton>
          {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
          <button type="button" onClick={() => void signOut()} className="mt-3 w-full font-ui text-xs text-zinc-400 hover:text-zinc-200">Sign out</button>
        </motion.form>
      </main>
    </SwampScene>
  )
}
