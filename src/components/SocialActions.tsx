import { useState } from 'react'
import type { LeaderRow, Profile } from '../lib/types'
import { darwinDayStart } from '../lib/time'
import { useAuth } from '../hooks/useAuth'
import { useGuest, usePresence } from '../hooks/useCtx'
import { useSocial } from '../hooks/useSocial'
import { ChallengeModal } from './ChallengeModal'
import { PixelButton } from './pixel/kit'

const CHEERS = ['🔥', '💪', '🐊', '👏', '🧠', '🚀']

const darwinToday = () => new Date(darwinDayStart().getTime() + 9.5 * 3600_000).toISOString().slice(0, 10)

/** Hype / nudge / cheer / duel buttons for another player. */
export function SocialActions({ user, size = 'sm', showDuel = true }: { user: Pick<LeaderRow, 'id' | 'username' | 'last_active_day'> | Profile; size?: 'sm' | 'md'; showDuel?: boolean }) {
  const { profile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { hype, nudge } = useSocial()
  const { online, cheer } = usePresence()
  const [duel, setDuel] = useState(false)
  const [cheering, setCheering] = useState(false)
  if (!profile || user.id === profile.id || !user.username) return null
  if (isGuest)
    return (
      <PixelButton size={size} tone="violet" icon="lock" onClick={() => openSignup(`hype, nudge and duel ${user.username}`)}>
        Sign up to hype & duel
      </PixelButton>
    )
  const presence = online.find((o) => o.user_id === user.id)
  const codedToday = user.last_active_day === darwinToday()
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <PixelButton size={size} tone="hibiscus" icon="heart" onClick={() => void hype(user.id, user.username!)} title="Hype: send kudos (+5 XP for them)">
        Hype
      </PixelButton>
      {!codedToday && (
        <PixelButton size={size} tone="billabong" icon="poke" onClick={() => void nudge(user.id, user.username!)} title="Nudge: if they solve today you both get +10 XP">
          Nudge
        </PixelButton>
      )}
      {presence && (
        <span className="relative">
          <PixelButton size={size} tone="mango" icon="megaphone" onClick={() => setCheering((c) => !c)} title="Send a live cheer">
            Cheer
          </PixelButton>
          {cheering && (
            <span className="absolute top-full left-0 z-30 mt-1 flex gap-1 bg-zinc-900 p-1 ring-2 ring-zinc-700">
              {CHEERS.map((e) => (
                <button key={e} className="text-xl hover:scale-125" onClick={() => { cheer(user.id, e); setCheering(false) }}>{e}</button>
              ))}
            </span>
          )}
        </span>
      )}
      {showDuel && (
        <PixelButton size={size} tone="sunset" icon="sword" onClick={() => setDuel(true)}>
          Duel
        </PixelButton>
      )}
      {showDuel && <ChallengeModal opponentId={user.id} opponentName={user.username} open={duel} onClose={() => setDuel(false)} />}
    </div>
  )
}
