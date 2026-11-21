import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useChat, type ChatMessage } from '../hooks/useChat'
import { useGuest } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useNow } from '../hooks/useNow'
import { timeAgo } from '../lib/feed'
import { frame, PANEL_DARK } from '../lib/frame'
import { play } from '../lib/sfx'
import { STICKERS } from '../lib/stickers'
import type { LeaderRow } from '../lib/types'
import { Avatar } from './Avatar'
import { CritterAvatar, CrocAvatar } from './pixel/Croc'
import { PixelButton } from './pixel/kit'
import { PixelIcon } from './pixel/PixelIcon'
import { Spinner } from './ui'

const REACTS = ['🔥', '😂', '💀', '🐊', '👏', '❤️']

/** Highlight @mentions in a message body. */
export function RichText({ text, me }: { text: string; me?: string | null }) {
  const parts = text.split(/(@[A-Za-z0-9_]{3,20})/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('@') ? (
          <span key={i} className={`font-bold ${p.slice(1).toLowerCase() === me ? 'bg-amber-400/25 text-amber-200' : 'text-billabong-300'}`}>
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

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
  room: string
  title?: ReactNode
  className?: string
  /** compact: smaller avatars, no header */
  compact?: boolean
  placeholder?: string
}

export function ChatPanel({ room, className = '', compact, placeholder = 'Say g\'day… (@ to mention, Enter to send)' }: Props) {
  const { profile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { byId, rows } = useLeaderboard()
  const { messages, reactions, send, react, remove } = useChat(room)
  const now = useNow(30_000)
  const [text, setText] = useState('')
  const [reply, setReply] = useState<ChatMessage | null>(null)
  const [stickers, setStickers] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const lastCount = useRef(0)

  // autoscroll + pop sound for others' new messages
  useEffect(() => {
    const el = listRef.current
    if (!el || !messages) return
    if (messages.length > lastCount.current && lastCount.current > 0) {
      const last = messages[messages.length - 1]
      if (last.user_id !== profile?.id) play('pop', 0.25)
    }
    lastCount.current = messages.length
    el.scrollTop = el.scrollHeight
  }, [messages, profile?.id])

  const mention = text.match(/@([A-Za-z0-9_]{0,20})$/)
  const suggestions = useMemo(
    () => (mention ? rows.filter((r) => r.username.startsWith(mention[1].toLowerCase()) && r.id !== profile?.id).slice(0, 5) : []),
    [mention, rows, profile?.id],
  )

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    const body = text.trim()
    if (!body) return
    if (await send(body, null, reply?.id ?? null)) {
      setText('')
      setReply(null)
    }
  }
  const sendSticker = async (id: string) => {
    setStickers(false)
    await send(null, id, reply?.id ?? null)
    setReply(null)
  }

  const byMsg = useMemo(() => new Map((messages ?? []).map((m) => [m.id, m])), [messages])

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2" style={frame(PANEL_DARK, 2)}>
        {!messages ? (
          <Spinner label="Loading chat…" />
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-zinc-400">
            <CrocAvatar pose="wink" size={60} bg="transparent" />
            Nobody's said anything yet. Be the first critter to squawk!
          </div>
        ) : (
          messages.map((m, i) => {
            const u = byId.get(m.user_id)
            const mine = m.user_id === profile?.id
            const grouped = i > 0 && messages[i - 1].user_id === m.user_id && new Date(m.created_at).getTime() - new Date(messages[i - 1].created_at).getTime() < 120_000
            const rx = reactions.get(m.id)
            const counts = new Map<string, number>()
            rx?.forEach((e) => counts.set(e, (counts.get(e) ?? 0) + 1))
            const myRx = profile ? rx?.get(profile.id) : undefined
            const quoted = m.reply_to ? byMsg.get(m.reply_to) : undefined
            return (
              <motion.div key={m.id} initial={{ opacity: 0, x: mine ? 12 : -12 }} animate={{ opacity: 1, x: 0 }} className={`group flex gap-2 ${grouped ? '-mt-1' : ''}`}>
                <div className="w-9 shrink-0">{!grouped && <Avatar user={u} size={compact ? 30 : 36} />}</div>
                <div className="min-w-0 flex-1">
                  {!grouped && (
                    <div className="flex items-baseline gap-2">
                      <span className={`font-ui text-sm font-bold ${mine ? 'text-croc-300' : 'text-zinc-100'}`}>{u?.username ?? '…'}</span>
                      <span className="text-[11px] text-zinc-500">{timeAgo(m.created_at, now)}</span>
                    </div>
                  )}
                  {quoted && (
                    <div className="mb-0.5 truncate border-l-[3px] border-zinc-600 pl-2 text-xs text-zinc-400">
                      ↪ {byId.get(quoted.user_id)?.username}: {quoted.deleted ? 'deleted' : quoted.body ?? `[${quoted.sticker}]`}
                    </div>
                  )}
                  {m.deleted ? (
                    <p className="text-sm text-zinc-500 italic">🗑️ message chomped</p>
                  ) : m.sticker ? (
                    <Sticker id={m.sticker} user={u} />
                  ) : (
                    <p className="text-[15px] leading-snug break-words whitespace-pre-wrap text-zinc-100">
                      <RichText text={m.body ?? ''} me={profile?.username} />
                    </p>
                  )}
                  {(counts.size > 0 || !m.deleted) && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      {[...counts].map(([e, n]) => (
                        <button key={e} onClick={() => void react(m.id, e)} className={`px-1 text-xs ${myRx === e ? 'bg-amber-400/25 ring-1 ring-amber-400/60' : 'bg-zinc-800'}`}>
                          {e} {n}
                        </button>
                      ))}
                      {!m.deleted && (
                        <span className="flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                          {REACTS.filter((e) => !counts.has(e)).map((e) => (
                            <button key={e} onClick={() => void react(m.id, e)} className="px-0.5 text-xs opacity-60 hover:opacity-100" aria-label={`React ${e}`}>
                              {e}
                            </button>
                          ))}
                          {!isGuest && <button onClick={() => setReply(m)} className="ml-1 font-ui text-[11px] text-zinc-400 hover:text-white">reply</button>}
                          {mine && <button onClick={() => void remove(m.id)} className="ml-1 font-ui text-[11px] text-zinc-500 hover:text-rose-400">delete</button>}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )
          })
        )}
      </div>

      {isGuest ? (
        <button
          onClick={() => openSignup('chat with the swamp')}
          className="px-press mt-2 flex w-full items-center justify-center gap-2 px-3 py-2.5 font-ui text-sm font-bold text-zinc-200"
          style={{ ...frame(PANEL_DARK, 2), borderStyle: 'dashed' }}
        >
          <PixelIcon name="lock" size={16} /> Sign up to chat (guests can read along)
        </button>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="relative mt-2">
          <AnimatePresence>
            {stickers && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute bottom-full left-0 z-20 mb-2 grid w-full max-w-sm grid-cols-5 gap-1 p-2" style={frame(PANEL_DARK, 2, '#050b07')}>
                {Object.entries(STICKERS).map(([id, s]) => (
                  <button key={id} type="button" onClick={() => void sendSticker(id)} className="flex flex-col items-center rounded-xl p-1 hover:bg-zinc-800" title={s.label}>
                    <CritterAvatar species={profile?.croc?.species} skin={profile?.croc?.skin} hat={s.hat ?? null} pose={s.pose} size={44} bg="transparent" ring="transparent" />
                    <span className="font-ui text-[10px] text-zinc-400">{s.label}</span>
                  </button>
                ))}
              </motion.div>
            )}
            {suggestions.length > 0 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute bottom-full left-10 z-20 mb-2 w-56 p-1" style={frame(PANEL_DARK, 2, '#050b07')}>
                {suggestions.map((r) => (
                  <button key={r.id} type="button" onClick={() => setText(text.replace(/@([A-Za-z0-9_]{0,20})$/, `@${r.username} `))} className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-zinc-700">
                    <Avatar user={r} size={22} />
                    <span className="font-ui text-sm">@{r.username}</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          {reply && (
            <div className="mb-1 flex items-center gap-2 text-xs text-zinc-400">
              ↪ replying to <b className="text-zinc-200">{byId.get(reply.user_id)?.username}</b>
              <button type="button" onClick={() => setReply(null)} className="text-zinc-500 hover:text-white">✕</button>
            </div>
          )}
          <div className="flex items-stretch gap-2">
            <button type="button" onClick={() => setStickers((s) => !s)} className="shrink-0 px-2.5" style={frame(PANEL_DARK, 2)} aria-label="Stickers" title="Stickers">
              <PixelIcon name="gift" size={18} />
            </button>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              size={1} /* no intrinsic 20ch width: let flex size it, so the row never props a narrow screen open */
              maxLength={500}
              placeholder={placeholder}
              className="min-w-0 flex-1 bg-zinc-950 px-3 py-2 text-[15px] text-zinc-50 outline-none placeholder:text-zinc-500"
              style={frame(PANEL_DARK, 2)}
              onKeyDown={(e) => {
                if (e.key === 'Tab' && suggestions[0]) {
                  e.preventDefault()
                  setText(text.replace(/@([A-Za-z0-9_]{0,20})$/, `@${suggestions[0].username} `))
                }
              }}
            />
            <PixelButton type="submit" icon="chat" disabled={!text.trim()}>
              Send
            </PixelButton>
          </div>
        </form>
      )}
    </div>
  )
}
