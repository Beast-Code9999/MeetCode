import { useGuest } from '../hooks/useCtx'
import { frame } from '../lib/frame'
import { wouldBeRank } from '../lib/guest'
import type { LeaderRow } from '../lib/types'
import { Avatar } from './Avatar'
import { PixelButton } from './pixel/kit'

const GHOST = { edge: '#3b2f6b', fill: '#1b1533', light: '#261e46' }

/** SPEC §25: the "you're a guest" strip on the home page. */
export function GuestBanner() {
  const { isGuest, openSignup } = useGuest()
  if (!isGuest) return null
  return (
    <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center" style={frame(GHOST, 2, '#0d0a1c')}>
      <p className="flex-1 text-sm text-zinc-200">
        <span className="mr-1 text-lg">👻</span>
        <b className="text-white">You're playing as a guest.</b> Your progress is saved in this browser only, and nobody else can see you yet.
        Sign up to keep it for good and get on the leaderboard.
      </p>
      <PixelButton tone="mango" size="sm" icon="star" className="shrink-0" onClick={() => openSignup('get on the leaderboard')}>
        Save my progress
      </PixelButton>
    </div>
  )
}

/** Where you'd be if you signed up: a see-through row under the leaderboard that only you can see. */
export function GuestGhostRow({ me, rows, score, unit }: { me: LeaderRow; rows: LeaderRow[]; score: (r: LeaderRow) => number; unit: string }) {
  const { openSignup } = useGuest()
  const mine = score(me)
  const rank = wouldBeRank(mine, rows.map(score))
  return (
    <button
      onClick={() => openSignup('get on the leaderboard')}
      className="mt-1.5 flex w-full items-center gap-2.5 px-2 py-1.5 text-left transition hover:brightness-125"
      style={{ ...frame(GHOST, 2), borderStyle: 'dashed' }}
      aria-label={`You'd be number ${rank}. Sign up to claim it`}
    >
      <span className="w-7 text-right font-ui text-sm font-black text-violet-300 tabular-nums">{rank}?</span>
      <Avatar user={me} size={38} pose="wink" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-ui font-bold text-zinc-100">You 👻</span>
        <span className="truncate text-xs text-violet-200">Guest: you'd be #{rank}. Tap to claim it</span>
      </span>
      <span className="font-ui text-lg font-bold text-amber-300/80 tabular-nums">
        {mine}
        <span className="ml-1 text-xs text-zinc-400">{unit}</span>
      </span>
    </button>
  )
}
