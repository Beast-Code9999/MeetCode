import { useState, type FormEvent } from 'react'
import { skinPalette } from '../lib/skinPalette'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { frame, PANEL_DARK, PANEL_RAISED, TONES } from '../lib/frame'
import { play } from '../lib/sfx'
import { EGG, EGG_CRACKED, SKINS } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { CritterAvatar } from '../components/pixel/Croc'
import { SPECIES_LIST, speciesById, withArticle } from '../lib/critters'
import { Arcade, PixelButton, SpeechBubble } from '../components/pixel/kit'
import { Sprite } from '../components/pixel/Sprite'
import { SwampScene } from '../components/pixel/SwampScene'
import { input } from '../components/styles'

const FREE = SKINS.filter((s) => s.free)

/** Hatch your critter: crack the egg (surprise species!), keep it or pick another, colours, name, handle.
 *  Guests (SPEC §25) skip the handle: they claim one when they sign up. */
export default function Onboarding() {
  const { refreshProfile, signOut, isGuest, leaveGuest } = useAuth()
  const reduce = useReducedMotion()
  const [stage, setStage] = useState<'egg' | 'cracking' | 'pick'>(reduce ? 'pick' : 'egg')
  const [species, setSpecies] = useState('croc')
  const [skin, setSkin] = useState('classic')
  const [crocName, setCrocName] = useState('')
  const sp = speciesById(species)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const valid = isGuest || /^[a-z0-9_]{3,20}$/.test(name)

  const crack = () => {
    setStage('cracking')
    setSpecies(SPECIES_LIST[Math.floor(Math.random() * SPECIES_LIST.length)].id)
    play('chomp')
    setTimeout(() => {
      setStage('pick')
      play('evolve', 0.4)
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.55 }, zIndex: 9999, colors: ['#5cc531', '#ffc53d', '#ff6fa8'] })
    }, 1300)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    if (isGuest) {
      const { error } = await supabase.rpc('hatch_guest', { p_species: species, p_skin: skin, p_name: crocName || sp.defaultName })
      setBusy(false)
      if (error) return setError(error.message)
      return void (await refreshProfile())
    }
    const r1 = await supabase.rpc('set_username', { p_username: name })
    if (r1.error) {
      setBusy(false)
      return setError(r1.error.message)
    }
    const r2 = await supabase.rpc('set_critter', { p_species: species, p_skin: skin, p_name: crocName || sp.defaultName })
    setBusy(false)
    if (r2.error) return setError(r2.error.message)
    await refreshProfile()
  }

  return (
    <SwampScene className="min-h-screen" w={160} h={100} seed={11} skin={skin} species={species}>
      <main className="flex min-h-screen items-center justify-center p-4">
        <AnimatePresence mode="wait">
          {stage !== 'pick' ? (
            <motion.div key="egg" exit={{ opacity: 0, scale: 0.8 }} className="flex flex-col items-center text-center">
              <Arcade className="text-xl text-white text-outline sm:text-2xl">SOMETHING'S HATCHING…</Arcade>
              <motion.button
                onClick={crack}
                disabled={stage === 'cracking'}
                className="mt-8"
                animate={stage === 'cracking' ? { rotate: [0, -15, 15, -20, 20, -25, 25, 0], scale: [1, 1.1, 1.2, 1.3] } : { rotate: [0, -6, 6, -6, 0] }}
                transition={stage === 'cracking' ? { duration: 1.2 } : { duration: 1, repeat: Infinity, repeatDelay: 0.8 }}
                aria-label="Crack the egg"
              >
                <Sprite grid={stage === 'cracking' ? EGG_CRACKED : EGG} palette={skinPalette(skin)} scale={14} />
              </motion.button>
              <SpeechBubble tail="bottom" className="mt-6">Tap the egg! 🥚</SpeechBubble>
            </motion.div>
          ) : (
            <motion.form key="pick" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} onSubmit={(e) => void submit(e)} className="w-full max-w-md p-5" style={frame(PANEL_RAISED, 3, '#050b07')}>
              <div className="flex flex-col items-center">
                <motion.div key={species} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 12 }}>
                  <CritterAvatar species={species} skin={skin} hat="eggshell" pose="happy" size={120} alive />
                </motion.div>
                <h1 className="mt-3 text-center font-display text-3xl">It's {withArticle(sp.name.toLowerCase())}! {sp.emoji}</h1>
                <p className="mt-1 text-center text-sm text-zinc-300">{sp.blurb}</p>
              </div>
              <p className="mt-4 font-ui text-sm font-extrabold">Keep it, or pick another critter</p>
              <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Critter">
                {SPECIES_LIST.map((c) => {
                  const on = species === c.id
                  return (
                    <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => setSpecies(c.id)} className="px-press flex flex-col items-center px-1 pt-1 pb-1.5" style={frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')}>
                      <CritterAvatar species={c.id} skin={skin} size={52} bg="transparent" ring="transparent" pose={on ? 'happy' : 'idle'} />
                      <span className={`font-ui text-xs leading-tight font-extrabold ${on ? 'text-zinc-950' : 'text-zinc-200'}`}>{c.name}</span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-4 font-ui text-sm font-extrabold">Pick its colours</p>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {FREE.map((s) => (
                  <button key={s.id} type="button" onClick={() => setSkin(s.id)} className="px-press flex flex-col items-center p-1" style={frame(skin === s.id ? TONES.croc.face : PANEL_DARK, 2, skin === s.id ? TONES.croc.lip : '#060d09')}>
                    <CritterAvatar species={species} skin={s.id} size={48} bg="transparent" ring="transparent" pose={skin === s.id ? 'happy' : 'idle'} />
                    <span className={`font-ui text-[11px] font-bold ${skin === s.id ? 'text-zinc-950' : 'text-zinc-300'}`}>{s.name}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-center text-xs text-zinc-400">You start as a <b className="text-zinc-200">Hatchling</b> (1000 MP). Solve problems and your {sp.name.toLowerCase()} evolves.</p>
              <label className="mt-4 block">
                <span className="font-ui text-sm font-extrabold">Name your {sp.name.toLowerCase()}</span>
                <input className={`${input} mt-1`} maxLength={16} placeholder={sp.defaultName} value={crocName} onChange={(e) => setCrocName(e.target.value.replace(/[^A-Za-z0-9 _'.-]/g, ''))} />
              </label>
              {isGuest ? (
                <p className="mt-3 p-2 text-xs text-violet-100" style={frame({ edge: '#3b2f6b', fill: '#1b1533' }, 2)}>
                  👻 <b>Playing as a guest:</b> your critter and progress save in this browser, hidden from everyone else. Sign up any time to keep it all and join the leaderboard.
                </p>
              ) : (
                <label className="mt-3 block">
                  <span className="font-ui text-sm font-extrabold">Your handle</span>
                  <input autoFocus className={`${input} mt-1 font-mono`} maxLength={20} placeholder="e.g. kevin_codes" value={name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
                  <span className="font-ui text-xs text-zinc-400">3–20 characters: a–z, 0–9, _ · shows on the leaderboard</span>
                </label>
              )}
              <PixelButton type="submit" block size="lg" className="mt-5" disabled={!valid || busy}>{busy ? 'Hatching…' : 'Into the billabong!'}</PixelButton>
              {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
              <button type="button" onClick={() => void (isGuest ? leaveGuest() : signOut())} className="mt-3 w-full font-ui text-xs text-zinc-400 hover:text-zinc-200">{isGuest ? 'Back (sign up or log in instead)' : 'Sign out'}</button>
            </motion.form>
          )}
        </AnimatePresence>
      </main>
    </SwampScene>
  )
}
