import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useChat, type ChatMessage, type ChatRoom } from '../hooks/useChat'
import { useFeed, useGuest } from '../hooks/useCtx'
import { useChomp, useChompPosts, type Chomp } from '../hooks/useChomp'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useNow } from '../hooks/useNow'
import { usePrefs } from '../hooks/usePrefs'
import { useTyping, type Typing } from '../hooks/useTyping'
import { buildTimeline } from '../lib/chat'
import { frame, PANEL_DARK } from '../lib/frame'
import { play } from '../lib/sfx'
import { ChompRow, MomentRow } from './chat/Cards'
import { DareCard, QuizCard } from './chat/ChompGames'
import { Composer } from './chat/Composer'
import { MessageRow } from './chat/MessageRow'
import { CrocAvatar } from './pixel/Croc'
import { Spinner } from './ui'

interface ViewProps {
  chat: ChatRoom
  typing: Typing
  className?: string
  /** compact: smaller avatars */
  compact?: boolean
  placeholder?: string
  /** draw the "new since you left" line after this message id */
  lastSeenId?: number | null
  /** Swamp Chat's host (SPEC §32) */
  chomp?: Chomp
}

const NO_EVENTS: never[] = []

/** SPEC §24.2 + §31 A chat room's timeline + composer. Swamp Chat also gets game moments and Chomp's posts. */
export function ChatView({ chat, typing, className = '', compact, placeholder = 'Say g\'day… (/ for commands)', lastSeenId = null, chomp }: ViewProps) {
  const { profile } = useAuth()
  const { isGuest } = useGuest()
  const { byId } = useLeaderboard()
  const { events } = useFeed()
  const [prefs] = usePrefs()
  const now = useNow(30_000)
  const { messages, reactions, send, react, remove, room } = chat
  const swamp = room === 'swamp'
  const [reply, setReply] = useState<ChatMessage | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const lastCount = useRef(0)
  const stick = useRef(true)

  const posts = useChompPosts(swamp ? chomp : undefined, messages, now)
  const items = useMemo(
    () => (messages ? buildTimeline({
      messages,
      moments: swamp && prefs.chatMoments ? events : NO_EVENTS,
      chomp: posts,
      lastSeenId,
      meId: profile?.id,
      now,
    }) : []),
    [messages, swamp, prefs.chatMoments, events, posts, lastSeenId, profile?.id, now],
  )
  const byMsg = useMemo(() => new Map((messages ?? []).map((m) => [m.id, m])), [messages])

  // stay pinned to the bottom unless you've scrolled up to read history; your own messages always jump down
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el || !messages) return
    const first = lastCount.current === 0
    const grew = messages.length > lastCount.current
    const last = messages[messages.length - 1]
    if (grew && !first && last && last.user_id !== profile?.id) play('pop', 0.25)
    lastCount.current = messages.length
    if (first) {
      const marker = el.querySelector('[data-new-line]') as HTMLElement | null
      el.scrollTop = marker ? marker.offsetTop - 40 : el.scrollHeight
    } else if (stick.current || last?.user_id === profile?.id) el.scrollTop = el.scrollHeight
  }, [messages, items.length, profile?.id])
  useEffect(() => {
    const el = listRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [typing.typers.length])

  const onReact = useCallback((id: number, e: string) => void react(id, e), [react])
  const onDelete = useCallback((id: number) => void remove(id), [remove])
  const typers = typing.typers.filter((id) => id !== profile?.id).map((id) => byId.get(id)?.username).filter(Boolean) as string[]

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div ref={listRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-2 pt-3 pb-2" style={frame(PANEL_DARK, 2)}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
        }}>
        {!messages ? (
          <Spinner label="Loading chat…" />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-zinc-400">
            <CrocAvatar pose="wink" size={60} bg="transparent" />
            Nobody's said anything yet. Be the first critter to squawk!
          </div>
        ) : (
          items.map((it) => {
            switch (it.kind) {
              case 'day':
                return (
                  <div key={it.key} className="flex items-center gap-2 py-1 font-ui text-[11px] font-extrabold tracking-wider text-zinc-500 uppercase" role="separator">
                    <span className="h-px flex-1 bg-zinc-700" />{it.label}<span className="h-px flex-1 bg-zinc-700" />
                  </div>
                )
              case 'new':
                return (
                  <div key={it.key} data-new-line className="flex items-center gap-2 font-ui text-[11px] font-extrabold text-rose-300" role="separator">
                    <span className="h-px flex-1 bg-rose-400/60" />New since you left<span className="h-px flex-1 bg-rose-400/60" />
                  </div>
                )
              case 'moment':
                return <MomentRow key={it.key} event={it.event} now={now} />
              case 'chomp':
                return (
                  <ChompRow key={it.key} post={it.post} now={now}>
                    {it.post.card === 'quiz' && chomp?.today?.quiz && <QuizCard quiz={chomp.today.quiz} onAnswer={chomp.answer} />}
                    {it.post.card === 'dare' && chomp?.today && <DareCard dare={chomp.today.dare} me={profile?.username} onClaim={chomp.claimDare} />}
                  </ChompRow>
                )
              default: {
                const m = it.msg
                const quoted = m.reply_to ? byMsg.get(m.reply_to) : undefined
                if (m.bot === 'chomp') {
                  if (m.deleted) return null
                  return (
                    <ChompRow key={it.key} post={{ id: String(m.id), at: m.created_at, kind: 'reply', text: m.body ?? '' }} now={now}
                      quote={quoted ? `${byId.get(quoted.user_id)?.username ?? 'someone'}: ${quoted.body ?? ''}` : undefined} />
                  )
                }
                return (
                  <MessageRow key={it.key} msg={m} grouped={it.grouped} user={byId.get(m.user_id)} mine={m.user_id === profile?.id} me={profile?.username}
                    rx={reactions.get(m.id)} myId={profile?.id} quoted={quoted} quotedName={quoted ? byId.get(quoted.user_id)?.username : undefined}
                    canReply={!isGuest} compact={compact} now={now} onReact={onReact} onReply={setReply} onDelete={onDelete} />
                )
              }
            }
          })
        )}
      </div>
      <p className="h-5 px-1 pt-1 font-ui text-xs text-zinc-400" aria-live="polite">
        {typers.length > 0 && <>✍️ {typers.length === 1 ? `${typers[0]} is typing…` : typers.length === 2 ? `${typers[0]} and ${typers[1]} are typing…` : 'Lots of critters are typing…'}</>}
      </p>
      <Composer send={send} reply={reply} replyName={reply ? byId.get(reply.user_id)?.username : undefined} clearReply={() => setReply(null)}
        onTyping={typing.ping} onSent={typing.stop} onPosted={swamp && chomp ? chomp.ask : undefined} placeholder={placeholder} />
    </div>
  )
}

/** A self-contained chat room (Meet rooms, duels, arenas, the leaderboard's side chat). */
export function ChatPanel({ room, ...rest }: Omit<ViewProps, 'chat' | 'typing'> & { room: string }) {
  const chat = useChat(room)
  const typing = useTyping(room)
  const chomp = useChomp(room === 'swamp')
  return <ChatView chat={chat} typing={typing} chomp={chomp} {...rest} />
}
