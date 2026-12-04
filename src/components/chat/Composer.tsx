import { useMemo, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../../hooks/useAuth'
import { useGuest } from '../../hooks/useCtx'
import { useLeaderboard } from '../../hooks/useLeaderboard'
import { useSocial } from '../../hooks/useSocial'
import { CHOMP_COMMANDS } from '../../lib/chomp'
import { COMMANDS, flipBody, parseCommand, pollBody, rollBody, suggestCommands, type ChatMessage } from '../../lib/chat'
import { frame, PANEL_DARK } from '../../lib/frame'
import { STICKERS } from '../../lib/stickers'
import type { LeaderRow } from '../../lib/types'
import { Avatar } from '../Avatar'
import { ChallengeModal } from '../ChallengeModal'
import { CritterAvatar } from '../pixel/Croc'
import { PixelButton } from '../pixel/kit'
import { PixelIcon } from '../pixel/PixelIcon'

interface Props {
  send: (body: string | null, sticker?: string | null, replyTo?: number | null) => Promise<number | null>
  reply: ChatMessage | null
  replyName?: string
  clearReply: () => void
  onTyping: () => void
  onSent: () => void
  /** a text message went out (Chomp listens for @chomp) */
  onPosted?: (id: number, body: string) => void
  placeholder: string
}

/** The chat input: @mentions, /commands, stickers of your own critter, replies. */
export function Composer({ send, reply, replyName, clearReply, onTyping, onSent, onPosted, placeholder }: Props) {
  const { profile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { rows } = useLeaderboard()
  const { hype, nudge } = useSocial()
  const [text, setText] = useState('')
  const [stickers, setStickers] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [duel, setDuel] = useState<LeaderRow | null>(null)

  const mention = text.match(/@([A-Za-z0-9_]{0,20})$/)
  const people = useMemo(
    () => (mention ? rows.filter((r) => r.username.startsWith(mention[1].toLowerCase()) && r.id !== profile?.id).slice(0, 5) : []),
    [mention, rows, profile?.id],
  )
  const cmds = suggestCommands(text)
  // 🐊 Chomp in the @ list, then his commands once you've called him
  const chompName = !!mention && 'chomp'.startsWith(mention[1].toLowerCase()) && /^\s*@[a-z]*$/i.test(text)
  const chompAsk = text.match(/^\s*@chomp\s+([a-z' ]*)$/i)
  const chompCmds = chompAsk ? CHOMP_COMMANDS.filter((c) => c.name.startsWith(chompAsk[1].toLowerCase())) : []

  const finish = (ok: boolean) => {
    if (!ok) return
    setText('')
    setHint(null)
    clearReply()
    onSent()
  }
  const post = async (body: string) => {
    const id = await send(body, null, reply?.id ?? null)
    finish(id !== null)
    if (id !== null) onPosted?.(id, body)
  }

  /** returns true when the text was a command (handled or explained) */
  const runCommand = async (raw: string): Promise<boolean> => {
    const c = parseCommand(raw)
    if (!c) return false
    const who = c.target ? rows.find((r) => r.username === c.target) : undefined
    const needWho = () => {
      setHint(c.target ? `No mate called @${c.target}. Check the spelling?` : `Who? Try /${c.cmd} @name`)
      return true
    }
    switch (c.cmd) {
      case 'duel':
        if (!who) return needWho()
        if (who.id === profile?.id) {
          setHint('Duelling yourself is just called practice 😅')
          return true
        }
        setDuel(who)
        finish(true)
        return true
      case 'hype':
        if (!who) return needWho()
        await hype(who.id, who.username, c.rest || undefined)
        finish(true)
        return true
      case 'nudge':
        if (!who) return needWho()
        await nudge(who.id, who.username)
        finish(true)
        return true
      case 'poll': {
        const b = pollBody(c.rest)
        if (typeof b !== 'string') {
          setHint(b.error)
          return true
        }
        await post(b)
        return true
      }
      case 'roll':
        await post(rollBody(c.rest))
        return true
      case 'flip':
        await post(flipBody())
        return true
      case 'shrug':
        await post(`${c.rest} ¯\\_(ツ)_/¯`.trim())
        return true
      default:
        setHint(`Unknown command /${c.cmd}. Try ${COMMANDS.map((x) => `/${x.name}`).join(', ')}`)
        return true
    }
  }

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    const body = text.trim()
    if (!body) return
    if (body.startsWith('/') && (await runCommand(body))) return
    await post(body)
  }
  const sendSticker = async (id: string) => {
    setStickers(false)
    finish((await send(null, id, reply?.id ?? null)) !== null)
  }

  if (isGuest)
    return (
      <button onClick={() => openSignup('chat with the swamp')} className="px-press mt-2 flex w-full items-center justify-center gap-2 px-3 py-2.5 font-ui text-sm font-bold text-zinc-200" style={{ ...frame(PANEL_DARK, 2), borderStyle: 'dashed' }}>
        <PixelIcon name="lock" size={16} /> Sign up to chat (guests can read along)
      </button>
    )

  return (
    <form onSubmit={(e) => void submit(e)} className="relative mt-2">
      <AnimatePresence>
        {stickers && (
          <motion.div key="stickers" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute bottom-full left-0 z-20 mb-2 grid w-full max-w-sm grid-cols-5 gap-1 p-2" style={frame(PANEL_DARK, 2, '#050b07')}>
            {Object.entries(STICKERS).map(([id, s]) => (
              <button key={id} type="button" onClick={() => void sendSticker(id)} className="flex flex-col items-center rounded-xl p-1 hover:bg-zinc-800" title={s.label}>
                <CritterAvatar species={profile?.croc?.species} skin={profile?.croc?.skin} hat={s.hat ?? null} pose={s.pose} size={44} bg="transparent" ring="transparent" />
                <span className="font-ui text-[10px] text-zinc-400">{s.label}</span>
              </button>
            ))}
          </motion.div>
        )}
        {(people.length > 0 || chompName) && (
          <motion.div key="people" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute bottom-full left-10 z-20 mb-2 w-64 p-1" style={frame(PANEL_DARK, 2, '#050b07')}>
            {people.map((r) => (
              <button key={r.id} type="button" onClick={() => setText(text.replace(/@([A-Za-z0-9_]{0,20})$/, `@${r.username} `))} className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-zinc-700">
                <Avatar user={r} size={22} />
                <span className="font-ui text-sm">@{r.username}</span>
              </button>
            ))}
            {chompName && (
              <button type="button" onClick={() => setText('@chomp ')} aria-label="Ask Chomp" className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-zinc-700">
                <CritterAvatar pose="wink" size={22} bg="transparent" ring="transparent" />
                <span className="font-ui text-sm">@chomp</span><span className="font-ui text-xs text-zinc-400">the host: ask him things</span>
              </button>
            )}
          </motion.div>
        )}
        {chompCmds.length > 0 && (
          <motion.div key="chomp" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute bottom-full left-10 z-20 mb-2 w-80 max-w-[calc(100%-2.5rem)] p-1" style={frame(PANEL_DARK, 2, '#050b07')} role="listbox" aria-label="Chomp's commands">
            {chompCmds.map((c) => (
              <button key={c.name} type="button" role="option" aria-selected={false} onClick={() => setText(`@chomp ${c.name}`)} className="flex w-full items-baseline gap-2 px-2 py-1 text-left hover:bg-zinc-700">
                <span className="font-mono text-sm font-bold text-croc-300">{c.name}</span>
                <span className="truncate font-ui text-xs text-zinc-400">{c.blurb}</span>
              </button>
            ))}
          </motion.div>
        )}
        {cmds.length > 0 && (
          <motion.div key="cmds" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute bottom-full left-10 z-20 mb-2 w-80 max-w-[calc(100%-2.5rem)] p-1" style={frame(PANEL_DARK, 2, '#050b07')} role="listbox" aria-label="Commands">
            {cmds.map((c) => (
              <button key={c.name} type="button" role="option" aria-selected={false} onClick={() => setText(`/${c.name} `)} className="flex w-full items-baseline gap-2 px-2 py-1 text-left hover:bg-zinc-700">
                <span className="font-mono text-sm font-bold text-amber-300">/{c.name}</span>
                <span className="truncate font-ui text-xs text-zinc-400">{c.args && <span className="text-zinc-300">{c.args} · </span>}{c.blurb}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {reply && (
        <div className="mb-1 flex items-center gap-2 text-xs text-zinc-400">
          ↪ replying to <b className="text-zinc-200">{replyName}</b>
          <button type="button" onClick={clearReply} className="text-zinc-500 hover:text-white" aria-label="Cancel reply">✕</button>
        </div>
      )}
      <div className="flex items-stretch gap-2">
        <button type="button" onClick={() => setStickers((s) => !s)} className="shrink-0 px-2.5" style={frame(PANEL_DARK, 2)} aria-label="Stickers" title="Stickers">
          <PixelIcon name="gift" size={18} />
        </button>
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setHint(null)
            if (e.target.value.trim() && !e.target.value.startsWith('/')) onTyping()
          }}
          size={1} /* no intrinsic 20ch width: let flex size it, so the row never props a narrow screen open */
          maxLength={500}
          placeholder={placeholder}
          aria-label="Message"
          className="min-w-0 flex-1 bg-zinc-950 px-3 py-2 text-[15px] text-zinc-50 outline-none placeholder:text-zinc-500"
          style={frame(PANEL_DARK, 2)}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return
            if (chompCmds[0]) {
              e.preventDefault()
              setText(`@chomp ${chompCmds[0].name}`)
            } else if (chompName && !people[0]) {
              e.preventDefault()
              setText('@chomp ')
            } else if (people[0]) {
              e.preventDefault()
              setText(text.replace(/@([A-Za-z0-9_]{0,20})$/, `@${people[0].username} `))
            } else if (cmds[0]) {
              e.preventDefault()
              setText(`/${cmds[0].name} `)
            }
          }}
        />
        <PixelButton type="submit" icon="chat" disabled={!text.trim()}>
          Send
        </PixelButton>
      </div>
      {hint && <p className="mt-1 font-ui text-xs text-amber-200" role="alert">{hint}</p>}
      {duel && <ChallengeModal open opponentId={duel.id} opponentName={duel.username} onClose={() => setDuel(null)} />}
    </form>
  )
}
