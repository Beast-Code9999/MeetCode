import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../../hooks/useAuth'
import { useLeaderboard } from '../../hooks/useLeaderboard'
import { usePrefs } from '../../hooks/usePrefs'
import { mentions, parsePoll, type ChatMessage } from '../../lib/chat'
import { ChatPingContext } from '../../lib/contexts'
import { frame, PANEL_DARK, PANEL_RAISED } from '../../lib/frame'
import { uniqueTopic } from '../../lib/realtime'
import { play } from '../../lib/sfx'
import { STICKERS } from '../../lib/stickers'
import { supabase } from '../../lib/supabase'
import type { LeaderRow } from '../../lib/types'
import { Avatar } from '../Avatar'

const SEEN_KEY = 'meetcode:chat-seen'
const SHOW_MS = 8000
/** pages where you're racing the clock: no pop-ups there */
const QUIET = /^\/(duel|arena)\//

const readSeen = (): number | null => {
  try {
    const v = Number(localStorage.getItem(SEEN_KEY))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

/** One-line preview of a message (for pop-ups). */
function preview(m: ChatMessage): string {
  if (m.sticker) return `sent a ${STICKERS[m.sticker]?.label ?? ''} sticker`
  const poll = parsePoll(m.body)
  if (poll) return `📊 started a poll: ${poll.question}`
  return (m.body ?? '').replace(/```[a-z]*\n?/gi, '').replace(/\*\*/g, '')
}

/**
 * SPEC §31 Swamp Chat follows you: an unread badge on the Chat tab, and a pop-up (with quick reply) when a mate
 * speaks while you're on another page. Mute it from the pop-up itself: this page, @mentions only, or off.
 */
export function ChatPings({ children }: { children: ReactNode }) {
  const { profile, isGuest } = useAuth()
  const { byId } = useLeaderboard()
  const [prefs] = usePrefs()
  const uid = profile?.id
  const loc = useLocation()
  const onChat = loc.pathname === '/chat'
  const [lastSeenId, setLastSeenId] = useState<number | null>(readSeen)
  const [unread, setUnread] = useState(0)
  const [pops, setPops] = useState<ChatMessage[]>([])
  const [mutedPath, setMutedPath] = useState<string | null>(null)
  // the live handler reads these without resubscribing
  const live = useRef({ onChat, prefs, path: loc.pathname, mutedPath, username: profile?.username })
  useEffect(() => {
    live.current = { onChat, prefs, path: loc.pathname, mutedPath, username: profile?.username }
  })

  const markSeen = useCallback((id: number) => {
    setUnread(0)
    setLastSeenId((prev) => {
      if (prev !== null && id <= prev) return prev
      try {
        localStorage.setItem(SEEN_KEY, String(id))
      } catch {
        /* private mode */
      }
      return id
    })
  }, [])

  // unread since your last visit (first ever visit: start from now, not from the dawn of time)
  useEffect(() => {
    if (!uid || isGuest) return
    let cancelled = false
    const seen = readSeen()
    const q = supabase.from('chat_messages').select('id', { count: 'exact', head: seen !== null }).eq('room', 'swamp').eq('deleted', false).neq('user_id', uid)
    void (seen === null ? q.order('id', { ascending: false }).limit(1) : q.gt('id', seen)).then(({ data, count }) => {
      if (cancelled) return
      if (seen === null) {
        const top = (data as { id: number }[] | null)?.[0]?.id
        if (top) markSeen(top)
      } else setUnread(Math.min(99, count ?? 0))
    })
    return () => {
      cancelled = true
    }
  }, [uid, isGuest, markSeen])

  useEffect(() => {
    if (!uid || isGuest) return
    const ch = supabase
      .channel(uniqueTopic('chat-pings'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: 'room=eq.swamp' }, (p) => {
        const m = p.new as ChatMessage
        const s = live.current
        if (m.user_id === uid) return markSeen(m.id)
        if (s.onChat) return markSeen(m.id)
        setUnread((n) => Math.min(99, n + 1))
        // Chomp's replies are stamped with the asker's id: count them, but don't pop them up as that friend talking
        if (m.bot) return
        const mode = s.prefs.chatPopups
        const wanted = mode === 'all' || (mode === 'mentions' && mentions(m.body, s.username))
        if (!wanted || QUIET.test(s.path) || s.mutedPath === s.path) return
        setPops((ps) => [...ps.filter((x) => x.user_id !== m.user_id).slice(-2), m])
        play('pop', 0.3)
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [uid, isGuest, markSeen])

  const close = useCallback((id: number) => setPops((ps) => ps.filter((p) => p.id !== id)), [])
  const value = useMemo(() => ({ unread: onChat ? 0 : unread, lastSeenId, markSeen }), [unread, lastSeenId, markSeen, onChat])
  const shown = onChat ? [] : pops

  return (
    <ChatPingContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-20 left-3 z-[9000] flex w-[22rem] max-w-[calc(100vw-1.5rem)] flex-col gap-2 md:bottom-4 md:left-4" aria-live="polite">
        <AnimatePresence initial={false}>
          {shown.map((m) => (
            <ChatPop key={m.id} msg={m} user={byId.get(m.user_id)} onClose={close}
              onMute={(how) => {
                setPops([])
                if (how === 'page') setMutedPath(loc.pathname)
              }} />
          ))}
        </AnimatePresence>
      </div>
    </ChatPingContext.Provider>
  )
}

function ChatPop({ msg, user, onClose: closeId, onMute }: { msg: ChatMessage; user?: LeaderRow; onClose: (id: number) => void; onMute: (how: 'page' | 'pref') => void }) {
  const onClose = useCallback(() => closeId(msg.id), [closeId, msg.id])
  const [, setPrefs] = usePrefs()
  const [replying, setReplying] = useState(false)
  const [hover, setHover] = useState(false)
  const [menu, setMenu] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const hold = hover || replying || menu

  useEffect(() => {
    if (hold) return
    const t = setTimeout(onClose, SHOW_MS)
    return () => clearTimeout(t)
  }, [hold, onClose])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    const { error } = await supabase.rpc('send_chat', { p_room: 'swamp', p_body: body, p_sticker: null, p_reply_to: msg.id })
    setSending(false)
    if (error) return setErr(error.message)
    onClose()
  }
  const name = user?.username ?? 'A mate'

  return (
    <motion.div layout initial={{ opacity: 0, x: -40, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -40 }}
      className="pointer-events-auto p-2.5" style={frame(PANEL_RAISED, 2, '#050b07')}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} role="status" aria-label={`${name} in Swamp Chat`}>
      <div className="flex gap-2.5">
        <Avatar user={user} size={38} pose={msg.sticker ? (STICKERS[msg.sticker]?.pose ?? 'happy') : 'happy'} />
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-1.5 font-ui text-sm">
            <b className="text-zinc-50">{name}</b>
            <span className="text-[11px] text-zinc-400">in Swamp Chat 💬</span>
          </p>
          <p className="line-clamp-2 text-sm break-words text-zinc-200">{preview(msg)}</p>
        </div>
        <div className="relative flex shrink-0 flex-col items-end gap-1">
          <button onClick={onClose} className="leading-none text-zinc-500 hover:text-zinc-200" aria-label="Dismiss">×</button>
          <button onClick={() => setMenu((v) => !v)} className="text-xs" aria-label="Pop-up settings" aria-expanded={menu} title="Mute chat pop-ups">🔕</button>
          {menu && (
            <div className="absolute right-0 bottom-7 z-10 w-56 p-1 text-left font-ui text-sm" style={frame(PANEL_DARK, 2, '#050b07')}>
              <button className="block w-full px-2 py-1.5 text-left hover:bg-zinc-700" onClick={() => onMute('page')}>🤫 Not on this page</button>
              <button className="block w-full px-2 py-1.5 text-left hover:bg-zinc-700" onClick={() => { setPrefs({ chatPopups: 'mentions' }); onMute('pref') }}>📣 Only when I'm @mentioned</button>
              <button className="block w-full px-2 py-1.5 text-left hover:bg-zinc-700" onClick={() => { setPrefs({ chatPopups: 'off' }); onMute('pref') }}>🔕 Turn chat pop-ups off</button>
              <p className="px-2 pt-1 pb-0.5 text-[11px] text-zinc-400">Change it any time in Settings → Social.</p>
            </div>
          )}
        </div>
      </div>
      {replying ? (
        <form onSubmit={(e) => void send(e)} className="mt-2 flex gap-1.5">
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={500} size={1} placeholder={`Reply to ${name}…`}
            onKeyDown={(e) => e.key === 'Escape' && setReplying(false)}
            className="min-w-0 flex-1 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-50 outline-none placeholder:text-zinc-500" style={frame(PANEL_DARK, 2)} />
          <button type="submit" disabled={!text.trim() || sending} className="px-press bg-croc-500 px-3 font-ui text-sm font-bold text-zinc-950 shadow-[0_3px_0_#235713] disabled:opacity-50">Send</button>
        </form>
      ) : (
        <div className="mt-2 flex justify-end gap-2 font-ui text-xs font-bold">
          <button onClick={() => setReplying(true)} className="px-press bg-zinc-700 px-2.5 py-1 shadow-[0_3px_0_#121c16]">↩ Reply</button>
          <Link to="/chat" onClick={onClose} className="px-press bg-croc-500 px-2.5 py-1 text-zinc-950 shadow-[0_3px_0_#235713]">Open chat 🔥</Link>
        </div>
      )}
      {err && <p className="mt-1 text-xs text-rose-300">{err}</p>}
    </motion.div>
  )
}
