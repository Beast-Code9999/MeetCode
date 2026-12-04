import { memo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useCrocLook } from '../../hooks/useEquipped'
import { linkedProblems, parsePoll, POLL_EMOJI, type ChatMessage } from '../../lib/chat'
import { timeAgo } from '../../lib/feed'
import { getProblem } from '../../lib/problems'
import { skinPalette } from '../../lib/skinPalette'
import { STICKERS } from '../../lib/stickers'
import type { LeaderRow } from '../../lib/types'
import { Avatar } from '../Avatar'
import { CritterAvatar } from '../pixel/Croc'
import { PollCard, ProblemCard } from './Cards'
import { RichBody } from './RichBody'

const REACTS = ['🔥', '😂', '💀', '🐊', '👏', '❤️']
const POLL = new Set<string>(POLL_EMOJI)
const isProblem = (id: string) => !!getProblem(id)

function Sticker({ id, user }: { id: string; user?: LeaderRow }) {
  const s = STICKERS[id]
  const look = useCrocLook(user)
  if (!s) return <span className="text-zinc-500">[{id}]</span>
  return (
    <motion.div initial={{ scale: 0.4, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }} className="inline-flex flex-col items-center">
      <CritterAvatar species={look.species} skin={look.skin} hat={s.hat ?? null} pose={s.pose} size={84} bg="transparent" ring="transparent" />
      <span className="-mt-1 font-ui text-[11px] font-black tracking-wide text-amber-300 uppercase">{s.label}</span>
    </motion.div>
  )
}

interface Props {
  msg: ChatMessage
  grouped: boolean
  user?: LeaderRow
  mine: boolean
  me?: string | null
  /** user id → emoji */
  rx?: Map<string, string>
  myId?: string
  quoted?: ChatMessage
  quotedName?: string
  canReply: boolean
  compact?: boolean
  now: number
  onReact: (id: number, emoji: string) => void
  onReply: (m: ChatMessage) => void
  onDelete: (id: number) => void
}

/** One chat message as a speech bubble tinted with the sender's critter colour (yours sit on the right). */
export const MessageRow = memo(function MessageRow({ msg: m, grouped, user, mine, me, rx, myId, quoted, quotedName, canReply, compact, now, onReact, onReply, onDelete }: Props) {
  const look = useCrocLook(user)
  const tint = skinPalette(look.skin, look.species).G ?? '#5cc531'
  const poll = m.deleted ? null : parsePoll(m.body)
  const counts = new Map<string, number>()
  rx?.forEach((e) => counts.set(e, (counts.get(e) ?? 0) + 1))
  const myRx = myId ? rx?.get(myId) : undefined
  const cards = m.deleted || poll ? [] : linkedProblems(m.body, isProblem)
  const bubble = !m.sticker && !m.deleted
  const shownCounts = [...counts].filter(([e]) => !POLL.has(e) || !poll)

  return (
    // tabIndex: on a phone, tapping a message focuses it, which shows its toolbar
    <motion.div tabIndex={-1} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className={`group/msg flex gap-2 outline-none ${mine ? 'flex-row-reverse' : ''} ${grouped ? '-mt-1.5' : ''}`}>
      <div className="w-9 shrink-0">{!grouped && !mine && <Link to={`/profile/${user?.username ?? ''}`} aria-label={`${user?.username ?? 'Someone'}'s profile`}><Avatar user={user} size={compact ? 30 : 36} /></Link>}</div>
      <div className={`flex min-w-0 flex-1 flex-col ${mine ? 'items-end' : 'items-start'}`}>
        {!grouped && (
          <div className={`flex items-baseline gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
            <span className="font-ui text-sm font-bold text-zinc-100">
              <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: tint }} aria-hidden />
              {mine ? 'You' : (user?.username ?? '…')}
            </span>
            <span className="text-[11px] text-zinc-500">{timeAgo(m.created_at, now)}</span>
          </div>
        )}
        <div className="relative max-w-[min(34rem,100%)]">
          <div className={bubble ? `rounded-2xl px-3 py-1.5 ${mine ? 'rounded-tr-md' : 'rounded-tl-md'}` : ''}
            style={bubble ? { background: `${tint}${mine ? '33' : '22'}`, border: `1px solid ${tint}66` } : undefined}>
            {quoted && (
              <div className="mb-0.5 truncate border-l-[3px] border-zinc-500 pl-2 text-xs text-zinc-400">
                ↪ {quotedName}: {quoted.deleted ? 'deleted' : (parsePoll(quoted.body)?.question ?? quoted.body ?? `[${quoted.sticker}]`)}
              </div>
            )}
            {m.deleted ? (
              <p className="text-sm text-zinc-500 italic">🗑️ message chomped</p>
            ) : m.sticker ? (
              <Sticker id={m.sticker} user={user} />
            ) : poll ? (
              <PollCard question={poll.question} options={poll.options} votes={counts} mine={myRx} onVote={(e) => onReact(m.id, e)} />
            ) : (
              <div className="text-[15px] leading-snug text-zinc-100"><RichBody body={m.body ?? ''} me={me} /></div>
            )}
            {cards.map((id) => <ProblemCard key={id} id={id} />)}
          </div>
          {/* the toolbar floats beside the bubble (above it on phones): same buttons, same order, nothing moves */}
          {!m.deleted && (
            <div role="toolbar" aria-label="Message actions"
              className={`pointer-events-none absolute -top-9 z-10 flex items-center whitespace-nowrap sm:top-1/2 sm:-translate-y-1/2 gap-px rounded-full border border-zinc-600 bg-zinc-900 px-1 py-0.5 opacity-0 shadow-[0_2px_0_#050b07] transition-opacity duration-150 group-hover/msg:pointer-events-auto group-hover/msg:opacity-100 group-hover/msg:delay-100 group-focus/msg:pointer-events-auto group-focus/msg:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 ${mine ? 'right-0 sm:right-full sm:mr-1.5' : 'left-0 sm:left-full sm:ml-1.5'}`}>
              {!poll && REACTS.map((e) => (
                <button key={e} onClick={() => onReact(m.id, e)} aria-label={`React ${e}`} aria-pressed={myRx === e}
                  className={`grid h-7 w-7 place-items-center rounded-full text-[15px] transition-colors hover:bg-zinc-700 ${myRx === e ? 'bg-amber-400/25' : ''}`}>{e}</button>
              ))}
              {canReply && (
                <button onClick={() => onReply(m)} aria-label="Reply" title="Reply" className={`grid h-7 place-items-center rounded-full px-2 font-ui text-xs font-bold text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-white ${poll ? '' : 'ml-0.5 border-l border-zinc-700'}`}>↩ Reply</button>
              )}
              {mine && (
                <button onClick={() => onDelete(m.id)} aria-label="Delete" title="Delete" className="grid h-7 w-7 place-items-center rounded-full text-sm text-zinc-400 transition-colors hover:bg-rose-500/20 hover:text-rose-300">🗑</button>
              )}
            </div>
          )}
        </div>
        {shownCounts.length > 0 && (
          <div className={`mt-1 flex flex-wrap items-center gap-1 ${mine ? 'flex-row-reverse' : ''}`}>
            {shownCounts.map(([e, n]) => (
              <button key={e} onClick={() => onReact(m.id, e)} aria-pressed={myRx === e}
                className={`rounded-full border px-1.5 py-px text-xs tabular-nums transition-colors ${myRx === e ? 'border-amber-400/60 bg-amber-400/20 text-amber-100' : 'border-zinc-700 bg-zinc-800/80 text-zinc-300 hover:border-zinc-500'}`}>
                {e} {n}
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
})
