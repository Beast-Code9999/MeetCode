import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { frame, PANEL_RAISED } from '../lib/frame'
import { supabase } from '../lib/supabase'
import { Chomp } from '../components/pixel/Croc'
import { Arcade, PixelButton, SpeechBubble } from '../components/pixel/kit'
import { SwampScene } from '../components/pixel/SwampScene'
import { SPECIES_LIST } from '../lib/critters'
import { GitHubMark } from '../components/GitHubMark'
import { input } from '../components/styles'

export default function Login() {
  const { continueAsGuest } = useAuth()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // a different critter's home greets you each visit (SPEC §26)
  const [visitor] = useState(() => SPECIES_LIST[Math.floor(Math.random() * SPECIES_LIST.length)].id)
  const redirectTo = window.location.origin

  const github = async () => {
    setError(null)
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo } })
    if (error) setError(error.message)
  }
  const magic = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } })
    setBusy(false)
    if (error) setError(error.message)
    else setSent(true)
  }
  // SPEC §25: play straight away; progress is saved in this browser and can be kept by signing up later.
  const guest = async () => {
    setBusy(true)
    setError(null)
    const message = await continueAsGuest()
    setBusy(false)
    if (message) setError(message)
  }

  return (
    <SwampScene className="min-h-screen" w={160} h={100} seed={42} species={visitor}>
      <main className="flex min-h-screen flex-col items-center justify-center p-4">
        <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-center">
          <Arcade className="text-3xl text-white text-outline sm:text-5xl">
            MEET<span className="text-croc-400">CODE</span>
          </Arcade>
          <p className="mt-3 font-ui text-lg text-white text-outline">Solve problems. Evolve your critter. Roast your mates.</p>
        </motion.div>
        <div className="mt-6 flex items-end gap-2">
          <Chomp pose="happy" scale={2.5} walk />
          <SpeechBubble tail="left" className="mb-8 max-w-[14rem]">G'day! I'm Chomp. Come hatch your very own critter.</SpeechBubble>
        </div>
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="mt-4 w-full max-w-sm p-5" style={frame(PANEL_RAISED, 3, '#050b07')}>
          <p className="mb-3 text-center font-ui text-sm text-zinc-200">🔒 MeetCode is invite-only. Sign in to <b className="text-white">request access</b>; Jason lets people in by hand.</p>
          <PixelButton block size="lg" tone="stone" onClick={() => void github()}>
            <GitHubMark />
            GitHub
          </PixelButton>
          <div className="my-4 flex items-center gap-3 font-ui text-xs text-zinc-400">
            <span className="h-[3px] flex-1 bg-zinc-700" /> or <span className="h-[3px] flex-1 bg-zinc-700" />
          </div>
          {sent ? (
            <p className="p-3 text-center text-sm text-croc-200" style={frame({ edge: '#1f4a10', fill: '#173d15' }, 2)}>📬 Magic link sent to <b>{email}</b>. Check your inbox!</p>
          ) : (
            <form onSubmit={(e) => void magic(e)} className="flex flex-col gap-3">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={input} />
              <PixelButton type="submit" block size="lg" disabled={busy}>{busy ? 'Sending…' : 'Email me a magic link'}</PixelButton>
            </form>
          )}
          {error && <p className="mt-3 text-center text-sm text-rose-300">{error}</p>}
        </motion.div>
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }} className="mt-4 w-full max-w-sm rounded-2xl bg-zinc-950/80 p-3 text-center backdrop-blur-sm">
          <PixelButton block tone="violet" disabled={busy} onClick={() => void guest()}>
            👻 Just let me play (guest)
          </PixelButton>
          <p className="mt-2 font-ui text-xs leading-snug text-zinc-200">
            Just visiting? Try it right now, no account needed. Progress saves in this browser and you stay hidden from everyone.
          </p>
        </motion.div>
      </main>
    </SwampScene>
  )
}
