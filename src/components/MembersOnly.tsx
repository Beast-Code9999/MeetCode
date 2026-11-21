import type { ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useGuest } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { Critter } from './pixel/Croc'
import { PixelButton, PixelCard, SpeechBubble } from './pixel/kit'

/** SPEC §25: pages that only make sense with other players (duels, Battle Royale, Meet) ask guests to sign up. */
export function MembersOnly({ what, children }: { what: string; children: ReactNode }) {
  const { profile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const look = useCrocLook(profile)
  if (!isGuest) return <>{children}</>
  return (
    <main className="mx-auto max-w-lg p-3 pt-8 pb-24 md:pb-6">
      <PixelCard>
        <div className="flex flex-col items-center gap-3 p-2 text-center">
          <SpeechBubble tail="bottom">Oi, that's the members' billabong!</SpeechBubble>
          <Critter species={look.species} skin={look.skin} hat={look.hat} pose="wow" scale={3} />
          <h1 className="font-display text-3xl">Members only</h1>
          <p className="max-w-sm text-zinc-300">
            Sign up to {what}. It takes a few seconds, and your critter, MP and streak come with you.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <PixelButton tone="mango" icon="star" onClick={() => openSignup(what)}>Save my progress</PixelButton>
            <PixelButton tone="stone" icon="puzzle" to="/problems">Keep practising</PixelButton>
          </div>
        </div>
      </PixelCard>
    </main>
  )
}
