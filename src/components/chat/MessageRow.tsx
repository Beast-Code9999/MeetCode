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
    // tabIndex: on a phone, tapping a message focuses it, which reveals its react/reply buttons
    <motion.div tabIndex={-1} initial={{ opacity: 0, x: mine ? 14 : -14 }} animate={{ opacity: 1, x: 0 }} className={`group flex gap-2 outline-none ${mine ? 'flex-row-reverse' : ''} ${grouped ? '-mt-1.5' : ''}`}>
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
        <div className={`max-w-[min(34rem,100%)] ${bubble ? `rounded-2xl px-3 py-1.5 ${mine ? 'rounded-tr-md' : 'rounded-tl-md'}` : ''}`}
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
        {(shownCounts.length > 0 || !m.deleted) && (
          // with no reactions yet, the row takes no space until you hover/tap the message
          <div className={`flex flex-wrap items-center gap-1 ${mine ? 'flex-row-reverse' : ''} ${shownCounts.length ? 'mt-0.5' : 'max-h-0 overflow-hidden group-hover:mt-0.5 group-hover:max-h-10 group-focus:mt-0.5 group-focus:max-h-10 group-focus-within:mt-0.5 group-focus-within:max-h-10'}`}>
            {shownCounts.map(([e, n]) => (
              <button key={e} onClick={() => onReact(m.id, e)} className={`rounded-full px-1.5 text-xs ${myRx === e ? 'bg-amber-400/25 ring-1 ring-amber-400/60' : 'bg-zinc-800'}`}>
                {e} {n}
              </button>
            ))}
            {!m.deleted && (
              <span className={`flex gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus:opacity-100 focus-within:opacity-100 ${mine ? 'flex-row-reverse' : ''}`}>
                {!poll && REACTS.filter((e) => !counts.has(e)).map((e) => (
                  <button key={e} onClick={() => onReact(m.id, e)} className="px-0.5 text-xs opacity-60 hover:opacity-100" aria-label={`React ${e}`}>{e}</button>
                ))}
                {canReply && <button onClick={() => onReply(m)} className="mx-1 font-ui text-[11px] text-zinc-400 hover:text-white">reply</button>}
                {mine && <button onClick={() => onDelete(m.id)} className="mx-1 font-ui text-[11px] text-zinc-500 hover:text-rose-400">delete</button>}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
})
