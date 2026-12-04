// SPEC §31 The campfire chat: message formatting, slash commands, polls, and the merged timeline
// (messages + game moments + Chomp's posts). Pure functions; the UI lives in components/chat/.
import type { FeedEvent } from './feed'
import { MODIFIERS, type ModifierKey } from './modifiers'

export interface ChatMessage {
  id: number
  room: string
  user_id: string
  body: string | null
  sticker: string | null
  reply_to: number | null
  deleted: boolean
  created_at: string
  /** client-only: when this tab received it live (drives campfire speech bubbles) */
  arrived?: number
}

// ───────────────────────────────────────────── formatting
export type Block = { kind: 'text'; text: string } | { kind: 'code'; lang: string; code: string }

/** Split ```fenced``` code blocks out of a message (an unclosed fence runs to the end). */
export function splitBlocks(body: string): Block[] {
  const out: Block[] = []
  const re = /```([a-zA-Z]*)[ \t]*\n?([\s\S]*?)(?:```|$)/g
  let last = 0
  for (let m = re.exec(body); m; m = re.exec(body)) {
    if (m.index === re.lastIndex) {
      re.lastIndex++
      continue
    }
    const before = body.slice(last, m.index)
    if (before.trim()) out.push({ kind: 'text', text: before.replace(/\n$/, '') })
    out.push({ kind: 'code', lang: (m[1] || 'python').toLowerCase(), code: m[2].replace(/\n$/, '') })
    last = re.lastIndex
  }
  const rest = body.slice(last)
  if (rest.trim() || !out.length) out.push({ kind: 'text', text: rest })
  return out
}

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'mention'; name: string }
  | { kind: 'problem'; id: string }
  | { kind: 'link'; href: string }
  | { kind: 'bold'; text: string }

const INLINE = /(`[^`\n]+`)|(@[A-Za-z0-9_]{3,20})|((?:https?:\/\/[^\s/]+)?\/problem\/([a-z0-9-]+))|(https?:\/\/[^\s<>"]+[^\s<>".,!?)])|(\*\*([^*\n]+)\*\*)/g

/** Inline code, @mentions, problem links (full URL or /problem/id), plain links and **bold**. */
export function splitInline(text: string, isProblem: (id: string) => boolean): Inline[] {
  const out: Inline[] = []
  let last = 0
  const push = (s: string) => {
    if (!s) return
    const prev = out[out.length - 1]
    if (prev?.kind === 'text') prev.text += s
    else out.push({ kind: 'text', text: s })
  }
  for (const m of text.matchAll(INLINE)) {
    push(text.slice(last, m.index))
    last = m.index + m[0].length
    if (m[1]) out.push({ kind: 'code', text: m[1].slice(1, -1) })
    else if (m[2]) out.push({ kind: 'mention', name: m[2].slice(1).toLowerCase() })
    else if (m[3] && isProblem(m[4])) out.push({ kind: 'problem', id: m[4] })
    else if (m[5]) out.push({ kind: 'link', href: m[5] })
    else if (m[6]) out.push({ kind: 'bold', text: m[7] })
    else push(m[0])
  }
  push(text.slice(last))
  return out
}

/** Problems linked in a message (each shows as a card under it), max 2. */
export function linkedProblems(body: string | null, isProblem: (id: string) => boolean): string[] {
  if (!body) return []
  const ids = [...body.matchAll(/(?:^|[\s(])(?:https?:\/\/[^\s/]+)?\/problem\/([a-z0-9-]+)/g)].map((m) => m[1]).filter(isProblem)
  return [...new Set(ids)].slice(0, 2)
}

export type TokenKind = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'plain'
const KW = {
  python: new Set('def return if elif else for while in not and or is None True False class import from as with try except finally raise lambda yield pass break continue global nonlocal assert del async await'.split(' ')),
  javascript: new Set('function return if else for while of in let const var new class extends import from export default try catch finally throw typeof instanceof null undefined true false this break continue switch case do async await yield'.split(' ')),
}

/** A tiny highlighter for chat snippets (Monaco is far too heavy to load just for chat). */
export function highlight(code: string, lang: string): { k: TokenKind; s: string }[] {
  const js = lang === 'js' || lang === 'javascript' || lang === 'ts' || lang === 'typescript'
  const kw = js ? KW.javascript : KW.python
  const re = js
    ? /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)/g
    : /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)/g
  const out: { k: TokenKind; s: string }[] = []
  let last = 0
  const plain = (s: string) => {
    if (!s) return
    const prev = out[out.length - 1]
    if (prev?.k === 'plain') prev.s += s
    else out.push({ k: 'plain', s })
  }
  for (const m of code.matchAll(re)) {
    plain(code.slice(last, m.index))
    last = m.index + m[0].length
    if (m[1]) out.push({ k: 'com', s: m[0] })
    else if (m[2]) out.push({ k: 'str', s: m[0] })
    else if (m[3]) out.push({ k: 'num', s: m[0] })
    else if (m[4]) out.push({ k: kw.has(m[4]) ? 'kw' : 'fn', s: m[0] })
    else if (kw.has(m[0])) out.push({ k: 'kw', s: m[0] })
    else plain(m[0])
  }
  plain(code.slice(last))
  return out
}

// ───────────────────────────────────────────── slash commands
export interface CommandDef {
  name: string
  args: string
  blurb: string
}
export const COMMANDS: CommandDef[] = [
  { name: 'duel', args: '@mate', blurb: 'Challenge a mate to a duel ⚔️' },
  { name: 'hype', args: '@mate [why]', blurb: 'Hype a mate (+XP for them) 🙌' },
  { name: 'nudge', args: '@mate', blurb: "Poke a mate who hasn't coded today 👉" },
  { name: 'poll', args: 'Question | option | option', blurb: 'Start a poll (up to 4 options) 📊' },
  { name: 'roll', args: '[sides]', blurb: 'Roll a die 🎲' },
  { name: 'flip', args: '', blurb: 'Flip a coin 🪙' },
  { name: 'shrug', args: '[text]', blurb: '¯\\_(ツ)_/¯' },
]

export interface ParsedCommand {
  cmd: string
  /** first @mention in the args, lowercased */
  target: string | null
  /** args with the target removed */
  rest: string
}

export function parseCommand(input: string): ParsedCommand | null {
  const m = input.trim().match(/^\/([a-z]+)\b\s*([\s\S]*)$/i)
  if (!m) return null
  const args = m[2].trim()
  const t = args.match(/@([A-Za-z0-9_]{3,20})/)
  return { cmd: m[1].toLowerCase(), target: t ? t[1].toLowerCase() : null, rest: (t ? args.replace(t[0], '') : args).trim() }
}

/** Commands matching what's typed so far ("/po" → poll). */
export function suggestCommands(input: string): CommandDef[] {
  const m = input.match(/^\/([a-z]*)$/i)
  return m ? COMMANDS.filter((c) => c.name.startsWith(m[1].toLowerCase())) : []
}

export const POLL_EMOJI = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'] as const
const POLL_HEAD = '📊 POLL: '

/** "Which tonight? | DP | Graphs" → the stored body (readable anywhere, even in a pop-up). */
export function pollBody(rest: string): string | { error: string } {
  const parts = rest.split('|').map((s) => s.trim()).filter(Boolean)
  if (parts.length < 3) return { error: 'Try: /poll Which problem tonight? | Two Sum | 3Sum' }
  if (parts.length > 5) return { error: 'Polls have up to 4 options' }
  const [q, ...opts] = parts
  return `${POLL_HEAD}${q.slice(0, 120)}\n${opts.map((o, i) => `${POLL_EMOJI[i]} ${o.slice(0, 60)}`).join('\n')}`
}

export function parsePoll(body: string | null): { question: string; options: string[] } | null {
  if (!body?.startsWith(POLL_HEAD)) return null
  const [first, ...lines] = body.split('\n')
  const options = lines.map((l, i) => (l.startsWith(POLL_EMOJI[i] ?? '\0') ? l.slice(POLL_EMOJI[i].length).trim() : null))
  if (options.length < 2 || options.some((o) => o === null)) return null
  return { question: first.slice(POLL_HEAD.length), options: options as string[] }
}

export function rollBody(rest: string, rnd = Math.random): string {
  const n = Math.round(Number(rest.replace(/^d/i, '')))
  const sides = Number.isFinite(n) && n >= 2 && n <= 1000 ? n : 6
  return `🎲 rolled a d${sides}: **${1 + Math.floor(rnd() * sides)}**`
}

export const flipBody = (rnd = Math.random) => `🪙 flipped a coin: **${rnd() < 0.5 ? 'Heads' : 'Tails'}**`

// ───────────────────────────────────────────── Chomp's posts
export interface ChompPost {
  id: string
  at: string
  kind: 'daily' | 'poke'
  text: string
  problem?: string
  spoiler?: string
}

export interface DailyInfo {
  day: string
  problem_id: string
  title?: string
  difficulty?: string
  modifier?: string | null
}

const HELLOS = ['Morning, crew! 🌅', "G'day billabong! ☀️", 'Rise and grind, critters! 🐊', 'Wakey wakey, eggs and bakey! 🍳', 'New day, new bugs! 🐛']
const POKES: { text: string; spoiler?: string }[] = [
  { text: "It's gone quiet around the fire… 🦗 Riddle: I let you in at the back and out at the front. What am I?", spoiler: 'A queue! (FIFO)' },
  { text: 'Nobody\'s said a peep in ages. Who\'s brave enough to /duel someone? ⚔️' },
  { text: 'Riddle: the more of me you take, the more you leave behind. What am I?', spoiler: 'Footsteps… or recursive calls on the stack 😉' },
  { text: 'Fire\'s burning low 🔥 Toss a log on: what problem are you stuck on right now?' },
  { text: 'Riddle: I double in size when I\'m full, and nobody minds. What am I?', spoiler: 'A dynamic array (Python list, JS array)!' },
  { text: 'Quiet billabong… Start a /poll for tonight\'s problem? 📊' },
  { text: "Riddle: I'm always sorted, yet I keep my smallest on top. What am I?", spoiler: 'A min-heap!' },
]

const dayIndex = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
/** 06:30 Darwin time on a Darwin calendar day (UTC+9:30). */
const darwinMorning = (day: string) => Date.parse(`${day}T00:00:00Z`) - 9.5 * 3_600_000 + 6.5 * 3_600_000

/** Chomp announces the Daily Problem and pokes the group when the chat goes quiet (same for everyone). */
export function chompPosts(daily: DailyInfo | null, lastMessageAt: string | null, now: number): ChompPost[] {
  const out: ChompPost[] = []
  if (daily) {
    const i = dayIndex(daily.day)
    const mod = daily.modifier && daily.modifier in MODIFIERS ? MODIFIERS[daily.modifier as ModifierKey] : null
    out.push({
      id: `daily-${daily.day}`,
      at: new Date(Math.min(now, darwinMorning(daily.day))).toISOString(),
      kind: 'daily',
      problem: daily.problem_id,
      text: `${HELLOS[((i % HELLOS.length) + HELLOS.length) % HELLOS.length]} Today's Daily is ${daily.title ?? daily.problem_id}${daily.difficulty ? ` (${daily.difficulty})` : ''}${mod ? `, with a twist: ${mod.emoji} ${mod.name}` : ''}. Solve it for +50% MP!`,
    })
  }
  const last = lastMessageAt ? Date.parse(lastMessageAt) : null
  const QUIET = 36 * 3_600_000
  if (last === null || now - last > QUIET) {
    const at = last === null ? now : last + QUIET
    const p = POKES[Math.abs(Math.floor(at / 86_400_000)) % POKES.length]
    out.push({ id: `poke-${Math.floor(at / 3_600_000)}`, at: new Date(at).toISOString(), kind: 'poke', text: p.text, spoiler: p.spoiler })
  }
  return out
}

// ───────────────────────────────────────────── the timeline
export type Item =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'new'; key: string }
  | { kind: 'msg'; key: string; msg: ChatMessage; grouped: boolean }
  | { kind: 'moment'; key: string; event: FeedEvent }
  | { kind: 'chomp'; key: string; post: ChompPost }

const localDay = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export function dayLabel(t: number, now: number): string {
  if (localDay(t) === localDay(now)) return 'Today'
  if (localDay(t) === localDay(now - 86_400_000)) return 'Yesterday'
  return new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * Messages + game moments + Chomp's posts in time order, with day dividers and a "new since you left" line.
 * Moments only fill the span the loaded messages cover (older ones would float above the history).
 */
export function buildTimeline({ messages, moments = [], chomp = [], lastSeenId = null, meId, now }: {
  messages: ChatMessage[]
  moments?: FeedEvent[]
  chomp?: ChompPost[]
  lastSeenId?: number | null
  meId?: string
  now: number
}): Item[] {
  const from = messages.length ? Date.parse(messages[0].created_at) : -Infinity
  type Row = { t: number; order: number; item: Item }
  const rows: Row[] = []
  messages.forEach((m, i) => {
    const prev = messages[i - 1]
    const t = Date.parse(m.created_at)
    const grouped = !!prev && prev.user_id === m.user_id && t - Date.parse(prev.created_at) < 120_000
    rows.push({ t, order: 1, item: { kind: 'msg', key: `m${m.id}`, msg: m, grouped } })
  })
  for (const e of moments) {
    const t = Date.parse(e.created_at)
    if (t >= from) rows.push({ t, order: 0, item: { kind: 'moment', key: `e${e.id}`, event: e } })
  }
  for (const p of chomp) {
    const t = Date.parse(p.at)
    if (t >= from || p.kind === 'poke') rows.push({ t, order: 2, item: { kind: 'chomp', key: `c${p.id}`, post: p } })
  }
  rows.sort((a, b) => a.t - b.t || a.order - b.order)

  const out: Item[] = []
  let day = ''
  let marked = lastSeenId === null
  let lastSpeaker: string | null = null
  for (const r of rows) {
    const d = localDay(r.t)
    if (d !== day) {
      day = d
      out.push({ kind: 'day', key: `d${d}`, label: dayLabel(r.t, now) })
      lastSpeaker = null
    }
    if (!marked && r.item.kind === 'msg' && r.item.msg.id > lastSeenId! && r.item.msg.user_id !== meId) {
      marked = true
      out.push({ kind: 'new', key: 'new' })
      lastSpeaker = null
    }
    if (r.item.kind === 'msg') {
      // a moment or divider in between breaks a run of grouped messages
      const item = { ...r.item, grouped: r.item.grouped && lastSpeaker === r.item.msg.user_id }
      out.push(item)
      lastSpeaker = r.item.msg.user_id
    } else {
      out.push(r.item)
      lastSpeaker = null
    }
  }
  return out
}

/** Does this message @mention `username`? */
export const mentions = (body: string | null, username: string | null | undefined) =>
  !!body && !!username && new RegExp(`@${username}(?![A-Za-z0-9_])`, 'i').test(body)
