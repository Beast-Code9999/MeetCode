import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { timeAgo } from '../lib/feed'
import { frame, PANEL_RAISED } from '../lib/frame'
import { supabase } from '../lib/supabase'
import { Chomp } from '../components/pixel/Croc'
import { Arcade, PixelButton, SpeechBubble } from '../components/pixel/kit'
import { SwampScene } from '../components/pixel/SwampScene'
import { input } from '../components/styles'

const POLL_MS = 15_000

/**
 * SPEC §34 MeetCode is invite-only: a new account lands here until the admin says yes.
 * Pending → say who you are; rejected / banned → a polite dead end (or the guest demo).
 */
export default function AwaitingAccess() {
  const { profile, refreshProfile, signOut, continueAsGuest } = useAuth()
  const [note, setNote] = useState('')
  const [sent, setSent] = useState('')
  // your note lives in its own private table (SPEC §34)
  useEffect(() => {
    void supabase.from('access_requests').select('note').maybeSingle().then(({ data }) => {
      if (data?.note) {
        setSent(data.note)
        setNote((n) => n || data.note)
      }
    })
  }, [])
  const [editing, setEditing] = useState(!profile?.access_requested_at)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // the moment the admin says yes, the Gate lets you in
  useEffect(() => {
    const t = setInterval(() => void refreshProfile(), POLL_MS)
    const onFocus = () => void refreshProfile()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshProfile])

  if (!profile) return null
  const access = profile.access
  const send = async () => {
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('request_access', { p_note: note })
    setBusy(false)
    if (error) return setError(error.message)
    setEditing(false)
    setSent(note.trim())
    void refreshProfile()
  }
  const demo = async () => {
    await signOut()
    await continueAsGuest()
  }

  const say =
    access === 'rejected' ? "Sorry mate, Jason didn't let this account in. You can still have a look around as a guest!"
      : access === 'banned' ? 'This account has been locked by the admin.'
        : profile.access_requested_at ? "I've passed your note to Jason. Hang tight, I'll open the gate as soon as he says yes!"
          : `G'day ${profile.username}! MeetCode is a little club for a group of mates. Tell Jason who you are and he'll let you in.`

  return (
    <SwampScene className="min-h-screen" w={160} h={100} seed={7} species="croc">
      <main className="flex min-h-screen flex-col items-center justify-center p-4" data-access={access}>
        <Arcade className="text-3xl text-white text-outline sm:text-4xl">MEET<span className="text-croc-400">CODE</span></Arcade>
        <div className="mt-5 flex items-end gap-2">
          <Chomp pose={access === 'pending' ? (profile.access_requested_at ? 'think' : 'wink') : 'sad'} scale={2.4} />
          <SpeechBubble tail="left" className="mb-8 max-w-[17rem] text-sm">{say}</SpeechBubble>
        </div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-3 w-full max-w-md space-y-3 p-5" style={frame(PANEL_RAISED, 3, '#050b07')}>
          {access === 'pending' && (editing ? (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void send() }}>
              <label htmlFor="access-note" className="font-ui text-sm font-bold text-zinc-100">Who are you? How do you know Jason?</label>
              <textarea id="access-note" className={`${input} min-h-24`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Miguel from the CDU comp-sci crew 👋" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">{note.length}/300</span>
                <PixelButton type="submit" tone="mango" disabled={busy || note.trim().length < 3}>{busy ? 'Sending…' : profile.access_requested_at ? 'Update note' : 'Ask to join'}</PixelButton>
              </div>
            </form>
          ) : (
            <div className="space-y-2 text-sm">
              <p className="font-ui font-bold text-croc-200">⏳ Request sent {profile.access_requested_at ? timeAgo(profile.access_requested_at) : ''}</p>
              <p className="rounded-lg bg-zinc-950/60 p-2 text-zinc-300 italic">“{sent}”</p>
              <button type="button" onClick={() => setEditing(true)} className="font-ui text-xs font-bold text-amber-300 underline">Edit my note</button>
            </div>
          ))}
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <p className="text-xs text-zinc-400">Signed in as <b className="text-zinc-200">@{profile.username}</b>. This page checks in by itself.</p>
          <div className="flex flex-wrap gap-2 border-t border-zinc-700 pt-3">
            <PixelButton tone="violet" size="sm" onClick={() => void demo()}>👻 Try the guest demo</PixelButton>
            <PixelButton tone="stone" size="sm" onClick={() => void signOut()}>Sign out</PixelButton>
          </div>
        </motion.div>
      </main>
    </SwampScene>
  )
}
