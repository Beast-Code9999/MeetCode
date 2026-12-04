import { useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { frame, PANEL_DARK } from '../lib/frame'
import { signupErrorText, wouldBeRank } from '../lib/guest'
import { supabase } from '../lib/supabase'
import { GitHubMark } from './GitHubMark'
import { CritterAvatar } from './pixel/Croc'
import { PixelButton, SpeechBubble } from './pixel/kit'
import { input } from './styles'
import { Modal } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  /** finishes "Sign up to …" (what the guest just tried to do) */
  reason?: string
  /** an error that came back from a sign-up redirect */
  initialError?: string | null
}

/**
 * SPEC §25: turn a guest into a member. Both routes keep the same user id, so the critter, MP,
 * streak, coins and solves all carry over: GitHub links an identity; email confirms an address.
 */
export function SaveProgressSheet({ open, onClose, reason, initialError = null }: Props) {
  const { profile } = useAuth()
  const { rows, byId } = useLeaderboard()
  const look = useCrocLook(profile)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(initialError)
  const [busy, setBusy] = useState(false)
  if (!profile) return null
  const me = byId.get(profile.id)
  const rank = wouldBeRank(profile.mp, rows.map((r) => r.mp))

  const github = async () => {
    setError(null)
    const { error } = await supabase.auth.linkIdentity({ provider: 'github', options: { redirectTo: window.location.origin + window.location.pathname } })
    if (error) setError(signupErrorText(error.code, error.message))
  }
  const viaEmail = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: window.location.origin })
    setBusy(false)
    if (error) return setError(signupErrorText(error.code, error.message))
    // With email confirmations off (local dev) the account is upgraded on the spot and the app moves on.
    if (data.user?.is_anonymous !== false) setSent(email.trim())
  }

  return (
    <Modal open={open} onClose={onClose} title="Save your critter">
      <div className="flex items-end gap-2">
        <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} ring={look.ring} pose="happy" size={76} alive />
        <SpeechBubble tail="left" className="mb-3 text-sm">
          {reason ? <>Sign up to {reason}! Everything you've earned comes with you.</> : <>Don't leave me stuck in this browser! Sign up and I'm yours for good.</>}
        </SpeechBubble>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 px-2 py-1.5 font-ui text-sm font-bold" style={frame(PANEL_DARK, 2)}>
        <span className="text-amber-300">💎 {profile.mp} MP</span>
        <span className="text-sunset-400">🔥 {profile.streak}</span>
        <span className="text-zinc-200">🧩 {me?.solved ?? 0} solved</span>
        <span className="text-amber-300">🪙 {profile.coins}</span>
      </p>
      <ul className="mt-3 space-y-1 text-sm text-zinc-200">
        <li>🏆 A spot on the leaderboard. You'd be <b className="text-amber-300">#{rank}</b> of {rows.length + 1}</li>
        <li>💬 Swamp chat, duels, hype, bounties and Battle Royale</li>
        <li>🩸 First Bloods and 👑 crowns start counting</li>
        <li>💾 Same critter, MP, streak and coins, on any device</li>
      </ul>
      <p className="mt-2 text-xs text-zinc-400">🔒 MeetCode is invite-only: after you sign up, Jason approves your account before you join the crew.</p>

      {sent ? (
        <p className="mt-4 p-3 text-center text-sm text-croc-200" style={frame({ edge: '#1f4a10', fill: '#173d15' }, 2)}>
          📬 Check <b>{sent}</b> and tap the link. That's it: your critter is saved.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <PixelButton block size="lg" tone="stone" onClick={() => void github()}>
            <GitHubMark /> Save with GitHub
          </PixelButton>
          <form onSubmit={(e) => void viaEmail(e)} className="flex gap-2">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={`${input} min-w-0`} aria-label="Email" />
            <PixelButton type="submit" disabled={busy} className="shrink-0">{busy ? '…' : 'Email me'}</PixelButton>
          </form>
        </div>
      )}
      {error && <p className="mt-3 text-center text-sm text-rose-300" role="alert">{error}</p>}
      <button onClick={onClose} className="mt-3 w-full font-ui text-xs text-zinc-400 hover:text-zinc-200">Not now, keep playing as a guest</button>
    </Modal>
  )
}
