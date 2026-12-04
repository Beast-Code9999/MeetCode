import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../../hooks/useAuth'
import { useFeed } from '../../hooks/useCtx'
import type { ReactNode } from 'react'
import { linkedProblems, POLL_EMOJI } from '../../lib/chat'
import type { ChompPost } from '../../lib/chomp'
import { describeFeed, FEED_REACTIONS, timeAgo, type FeedEvent } from '../../lib/feed'
import { frame, PANEL_DARK } from '../../lib/frame'
import { getProblem } from '../../lib/problems'
import { TOPIC } from '../../lib/roadmap'
import { CrocAvatar, type Pose } from '../pixel/Croc'
import { RichBody } from './RichBody'

const DIFF = { Easy: 'bg-croc-500/25 text-croc-200', Medium: 'bg-amber-400/25 text-amber-200', Hard: 'bg-rose-500/25 text-rose-200' } as const

/** A problem linked in chat (or announced by Chomp): title, difficulty, topic, and a way in. */
export function ProblemCard({ id }: { id: string }) {
  const p = getProblem(id)
  if (!p) return null
  const topic = p.topic ? TOPIC.get(p.topic) : null
  return (
    <Link to={`/problem/${id}`} className="group/card mt-1.5 flex max-w-sm items-center gap-2.5 px-2.5 py-2 transition hover:brightness-110" style={frame(PANEL_DARK, 2)}>
      <span className="text-2xl" aria-hidden>{topic?.emoji ?? '🧩'}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-ui text-sm font-extrabold text-zinc-50">{p.title}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
          <span className={`rounded px-1 font-bold ${DIFF[p.difficulty]}`}>{p.difficulty}</span>
          {topic && <span>{topic.name}</span>}
        </span>
      </span>
      <span className="font-ui text-xs font-extrabold text-amber-300 group-hover/card:underline">Try it →</span>
    </Link>
  )
}

/** 📊 A poll: one vote each (your vote is your reaction), live bars. */
export function PollCard({ question, options, votes, mine, onVote }: { question: string; options: string[]; votes: Map<string, number>; mine?: string; onVote: (emoji: string) => void }) {
  const total = options.reduce((s, _, i) => s + (votes.get(POLL_EMOJI[i]) ?? 0), 0)
  return (
    <div className="mt-0.5 w-72 max-w-full space-y-1.5">
      <p className="font-ui text-[15px] font-extrabold text-zinc-50">📊 {question}</p>
      {options.map((o, i) => {
        const e = POLL_EMOJI[i]
        const n = votes.get(e) ?? 0
        const pct = total ? n / total : 0
        const me = mine === e
        return (
          <button key={e} onClick={() => onVote(e)} aria-pressed={me}
            className={`relative block w-full overflow-hidden rounded-lg px-2.5 py-1.5 text-left font-ui text-sm ${me ? 'ring-2 ring-amber-300' : 'ring-1 ring-zinc-600 hover:ring-zinc-400'}`}>
            <motion.span className="absolute inset-y-0 left-0 bg-amber-300/25" initial={false} animate={{ width: `${pct * 100}%` }} />
            <span className="relative flex justify-between gap-2">
              <span className="truncate text-zinc-100">{e} {o}</span>
              <span className="shrink-0 tabular-nums text-zinc-300">{n}</span>
            </span>
          </button>
        )
      })}
      <p className="text-[11px] text-zinc-400">{total} vote{total === 1 ? '' : 's'} · tap to vote, tap again to take it back</p>
    </div>
  )
}

/** 🔥 A campfire moment: something that happened in the game, dropped into the chat. */
export function MomentRow({ event, now }: { event: FeedEvent; now: number }) {
  const { profile } = useAuth()
  const { reactions, react } = useFeed()
  const d = describeFeed(event)
  const rx = reactions.get(event.id)
  const counts = new Map<string, number>()
  rx?.forEach((e) => counts.set(e, (counts.get(e) ?? 0) + 1))
  const mine = profile ? rx?.get(profile.id) : undefined
  const pid = typeof event.payload.problem_id === 'string' ? event.payload.problem_id : null
  return (
    <div className="group/m flex justify-center px-2" tabIndex={-1}>
      <div className={`relative flex max-w-[92%] flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full border px-3 py-1 text-center font-ui text-[13px] ${d.shame ? 'border-zinc-700 bg-zinc-900/60 text-zinc-400' : 'border-amber-400/30 bg-amber-400/10 text-amber-100'}`}>
        <span aria-hidden>{d.emoji}</span>
        {pid ? <Link to={`/problem/${pid}`} className="hover:underline">{d.text}</Link> : <span>{d.text}</span>}
        <span className="text-[11px] text-zinc-500">{timeAgo(event.created_at, now)}</span>
        {[...counts].map(([e, n]) => (
          <button key={e} onClick={() => void react(event.id, e)} aria-pressed={mine === e} className={`rounded-full border px-1.5 text-xs tabular-nums ${mine === e ? 'border-amber-400/60 bg-amber-400/20' : 'border-zinc-700 bg-zinc-800/80'}`}>{e} {n}</button>
        ))}
        {/* floating reactions: fade in over the pill's top edge, nothing shifts */}
        <span role="toolbar" aria-label="React"
          className="pointer-events-none absolute -top-4 left-1/2 z-10 flex -translate-x-1/2 gap-px rounded-full border border-zinc-600 bg-zinc-900 px-1 py-0.5 opacity-0 shadow-[0_2px_0_#050b07] transition-opacity duration-150 group-hover/m:pointer-events-auto group-hover/m:opacity-100 group-hover/m:delay-100 group-focus/m:pointer-events-auto group-focus/m:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
          {FEED_REACTIONS.map((e) => (
            <button key={e} onClick={() => void react(event.id, e)} aria-label={`React ${e}`} aria-pressed={mine === e}
              className={`grid h-7 w-7 place-items-center rounded-full text-[15px] transition-colors hover:bg-zinc-700 ${mine === e ? 'bg-amber-400/25' : ''}`}>{e}</button>
          ))}
        </span>
      </div>
    </div>
  )
}

const POSE: Record<string, Pose> = { daily: 'happy', quiz: 'think', first: 'chomp', cheer: 'happy', checkin: 'wink', wrap: 'wink', recap: 'cool', poke: 'wink', reply: 'cool' }
const isProblem = (id: string) => !!getProblem(id)

/** 🐊 Chomp, the campfire host: his daily posts, games (as `children`), and replies to @chomp. */
export function ChompRow({ post, now, quote, children }: { post: Pick<ChompPost, 'id' | 'at' | 'text' | 'problem' | 'spoiler'> & { kind: string }; now: number; quote?: string; children?: ReactNode }) {
  const cards = [...new Set([...(post.problem ? [post.problem] : []), ...linkedProblems(post.text, isProblem)])]
  return (
    <div className="flex gap-2" data-chomp={post.kind}>
      <div className="w-9 shrink-0"><CrocAvatar pose={POSE[post.kind] ?? 'wink'} size={36} /></div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-ui text-sm font-bold text-croc-300">Chomp</span>
          <span className="rounded bg-croc-500/25 px-1 font-ui text-[10px] font-extrabold text-croc-200 uppercase">host</span>
          <span className="text-[11px] text-zinc-500">{timeAgo(post.at, now)}</span>
        </div>
        <div className="mt-0.5 inline-block max-w-[34rem] rounded-2xl rounded-tl-md border border-croc-500/40 bg-croc-500/12 px-3 py-1.5 text-[15px] leading-snug text-zinc-100">
          {quote && <div className="mb-0.5 truncate border-l-[3px] border-croc-500/60 pl-2 text-xs text-zinc-400">↪ {quote}</div>}
          <RichBody body={post.text} />
          {post.spoiler && (
            <details className="mt-1 text-sm">
              <summary className="cursor-pointer font-ui font-bold text-amber-300">Show the answer</summary>
              <span className="text-zinc-200">{post.spoiler}</span>
            </details>
          )}
          {cards.map((id) => <ProblemCard key={id} id={id} />)}
          {children}
        </div>
      </div>
    </div>
  )
}
