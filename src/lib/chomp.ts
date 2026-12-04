// SPEC §32 🐊 Chomp, the campfire host. A rule-based brain (no AI yet):
//  - eyes: posts computed from what really happened today (same for everyone, nothing stored);
//  - ears: replies to "@chomp …" (the asker's app writes the reply; chomp_reply stores it once);
//  - mood: how he sits at the campfire.
import type { FeedEvent } from './feed'
import { MODIFIERS, type ModifierKey } from './modifiers'

export type ChompKind = 'daily' | 'quiz' | 'first' | 'checkin' | 'wrap' | 'recap' | 'cheer' | 'poke'
export interface ChompPost {
  id: string
  at: string
  kind: ChompKind
  text: string
  problem?: string
  spoiler?: string
  /** a feed event this post replaces (shown once, in Chomp's voice) */
  voices?: number
  /** an interactive card under the text */
  card?: 'quiz' | 'dare'
}

export interface DailyInfo {
  day: string
  problem_id: string
  title?: string
  difficulty?: string
  modifier?: string | null
}

export interface CrewRow {
  id: string
  username: string
  streak: number
  last_active_day: string | null
  week_mp: number
}

export interface TodaySolve {
  user_id: string
  problem_id: string
  first_ac_at: string
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
const OFFSET = 9.5 * HOUR // Darwin is UTC+9:30, no daylight saving

/** The Darwin calendar date at a moment, as YYYY-MM-DD. */
export const darwinDate = (t: number) => new Date(t + OFFSET).toISOString().slice(0, 10)
/** A Darwin wall-clock time on a Darwin date, as a timestamp. */
export const darwinAt = (day: string, hours: number) => Date.parse(`${day}T00:00:00Z`) - OFFSET + hours * HOUR

/** Stable "random" pick (same for everyone on the same day). */
function pick<T>(list: readonly T[], seed: string): T {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return list[Math.abs(h) % list.length]
}

const names = (list: string[]) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)

const HELLOS = ['Morning, crew! 🌅', "G'day billabong! ☀️", 'Rise and grind, critters! 🐊', 'Wakey wakey, eggs and bakey! 🍳', 'New day, new bugs! 🐛']
const FIRSTS = [
  (n: string) => `🩸 ${n} cracked today's Daily first! Who's next?`,
  (n: string) => `🩸 First blood on the Daily goes to ${n}! The rest of you are on the menu 🍽️`,
  (n: string) => `🩸 ${n} just chomped the Daily. Fastest jaws in the billabong!`,
]
const RANKUPS = ['Look at you go! 🎉', 'Evolution complete! 🧬', 'The billabong bows 🙇', 'Big critter energy 💪']
export const RIDDLES: { text: string; answer: string }[] = [
  { text: 'I let you in at the back and out at the front. What am I?', answer: 'A queue! (first in, first out)' },
  { text: 'The more of me you take, the more you leave behind. What am I?', answer: 'Footsteps… or frames on the call stack 😉' },
  { text: "I double in size when I'm full, and nobody minds. What am I?", answer: 'A dynamic array (Python list, JS array)!' },
  { text: "I'm always sorted enough to keep my smallest on top. What am I?", answer: 'A min-heap!' },
  { text: 'I remember every answer so you never work it out twice. What am I?', answer: 'Memoisation (a cache)!' },
  { text: 'Two of us walk the same list, one twice as fast. If we ever meet, what did we find?', answer: 'A cycle! (Floyd\'s tortoise and hare)' },
  { text: 'I have keys but open no doors, and I find things in O(1). What am I?', answer: 'A hash map!' },
]
const POKES = [
  () => ({ text: "It's gone quiet around the fire… 🦗 Riddle time!", riddle: true }),
  () => ({ text: "Nobody's said a peep in ages. Who's brave enough to /duel someone? ⚔️", riddle: false }),
  () => ({ text: "Fire's burning low 🔥 Toss a log on: what problem are you stuck on right now?", riddle: false }),
  () => ({ text: "Quiet billabong… Start a /poll for tonight's problem? 📊", riddle: false }),
]

export interface ChompCtx {
  daily: DailyInfo | null
  /** first solves since Darwin midnight today (members only) */
  solves: TodaySolve[]
  crew: CrewRow[]
  events: FeedEvent[]
  lastMessageAt: string | null
  now: number
}

/** Everything Chomp has said today, in his own words. Same inputs → same posts for everyone. */
export function chompPosts({ daily, solves, crew, events, lastMessageAt, now }: ChompCtx): ChompPost[] {
  const out: ChompPost[] = []
  const today = darwinDate(now)
  const name = (id: string) => crew.find((c) => c.id === id)?.username ?? 'Someone'
  const at = (hours: number) => new Date(Math.min(now, darwinAt(today, hours))).toISOString()
  const reached = (hours: number) => now >= darwinAt(today, hours)

  if (daily) {
    const mod = daily.modifier && daily.modifier in MODIFIERS ? MODIFIERS[daily.modifier as ModifierKey] : null
    const fresh = daily.day === today
    out.push({
      id: `daily-${daily.day}`,
      at: fresh ? at(6.5) : new Date(Math.min(now, darwinAt(daily.day, 6.5))).toISOString(),
      kind: 'daily',
      problem: daily.problem_id,
      card: fresh ? 'dare' : undefined,
      text: `${pick(HELLOS, daily.day)} Today's Daily is ${daily.title ?? daily.problem_id}${daily.difficulty ? ` (${daily.difficulty})` : ''}${mod ? `, with a twist: ${mod.emoji} ${mod.name}` : ''}. Solve it for +50% MP!`,
    })
  }
  out.push({ id: `quiz-${today}`, at: at(10), kind: 'quiz', card: 'quiz', text: pick(["🧠 Quiz time! First right answer wins 15 🪙. One guess each!", '🧠 Brain snack! First correct answer gets 15 🪙. No take-backs!', '🧠 Pop quiz, critters! 15 🪙 to the first right answer.'], today) })

  if (daily?.day === today) {
    const solvers = solves.filter((s) => s.problem_id === daily.problem_id).sort((a, b) => a.first_ac_at.localeCompare(b.first_ac_at))
    if (solvers[0]) {
      // the matching First Blood moment (if any) is said in Chomp's voice instead
      const fb = events.find((e) => e.type === 'first_blood' && e.payload.problem_id === daily.problem_id && darwinDate(Date.parse(e.created_at)) === today)
      out.push({ id: `first-${today}`, at: new Date(Date.parse(solvers[0].first_ac_at) + 1000).toISOString(), kind: 'first', voices: fb?.id, text: pick(FIRSTS, today)(name(solvers[0].user_id)) })
    }
    if (reached(12.5) && crew.length > 1) {
      const done = new Set(solvers.map((s) => s.user_id))
      const lazy = crew.filter((c) => !done.has(c.id)).map((c) => c.username)
      out.push({
        id: `checkin-${today}`, at: at(12.5), kind: 'checkin',
        text: done.size === 0
          ? "☀️ Lunch check: half the day gone and nobody's touched the Daily. I'm starving here 🐊"
          : lazy.length === 0
            ? "☀️ Lunch check: EVERYONE has done the Daily already?! Legends, the lot of you 🏆"
            : `☀️ Lunch check: ${done.size} of ${crew.length} have done the Daily. ${names(lazy.slice(0, 3))}${lazy.length > 3 ? ' and co' : ''}, it's waiting for you 👀`,
      })
    }
  }

  if (reached(20.5)) {
    const by = new Map<string, number>()
    for (const s of solves) by.set(s.user_id, (by.get(s.user_id) ?? 0) + 1)
    const top = [...by].sort((a, b) => b[1] - a[1] || name(a[0]).localeCompare(name(b[0])))[0]
    const risky = crew.filter((c) => c.streak >= 2 && c.last_active_day !== today).map((c) => `${c.username} (${c.streak})`)
    const head = top ? `🌙 Wrap-up: today's MVP is ${name(top[0])} with ${top[1]} solve${top[1] === 1 ? '' : 's'}! ${solves.length} problems chomped all up.` : '🌙 Wrap-up: zero solves today… Tomorrow we feast 🍖'
    out.push({ id: `wrap-${today}`, at: at(20.5), kind: 'wrap', text: risky.length ? `${head} 🔥 Streaks at risk: ${names(risky)}. Midnight is coming!` : head })
  }

  // Sunday evening: the week's race before the season closes at midnight
  if (new Date(`${today}T00:00:00Z`).getUTCDay() === 0 && reached(19)) {
    const board = crew.filter((c) => c.week_mp > 0).sort((a, b) => b.week_mp - a.week_mp)
    out.push({
      id: `recap-${today}`, at: at(19), kind: 'recap',
      text: board.length === 0
        ? "🏁 Last day of the week and nobody's on the board. Someone grab the crown before midnight!"
        : board.length === 1
          ? `🏁 Week's nearly done! ${board[0].username} leads with +${board[0].week_mp} MP, and nobody else is even on the board 😱 Season closes at midnight!`
          : `🏁 Week's nearly done! ${board[0].username} leads with +${board[0].week_mp} MP, ${board[1].username} is ${board[0].week_mp - board[1].week_mp} behind. Season closes at midnight!`,
    })
  }

  // big moments in Chomp's voice (replacing the plain game-moment line)
  for (const e of events) {
    const t = Date.parse(e.created_at)
    if (now - t > 3 * DAY) continue
    const a = String(e.payload.actor_name ?? 'Someone')
    if (e.type === 'rank_up') out.push({ id: `cheer-${e.id}`, at: e.created_at, kind: 'cheer', voices: e.id, text: `⬆️ ${a} just ranked up to ${String(e.payload.tier)}! ${pick(RANKUPS, String(e.id))}` })
    else if (e.type === 'streak_milestone') out.push({ id: `cheer-${e.id}`, at: e.created_at, kind: 'cheer', voices: e.id, text: `🔥 ${a} hit a ${String(e.payload.streak)}-day streak! That's dedication. I can't even commit to a nap.` })
  }

  // after 36 quiet hours, a poke
  const last = lastMessageAt ? Date.parse(lastMessageAt) : null
  const QUIET = 36 * HOUR
  if (last === null || now - last > QUIET) {
    const t = last === null ? now : last + QUIET
    const p = pick(POKES, String(Math.floor(t / DAY)))()
    const r = p.riddle ? pick(RIDDLES, String(Math.floor(t / DAY))) : null
    out.push({ id: `poke-${Math.floor(t / HOUR)}`, at: new Date(t).toISOString(), kind: 'poke', text: r ? `${p.text} ${r.text}` : p.text, spoiler: r?.answer })
  }
  return out
}

/** How Chomp sits at the campfire: fed and happy when the crew is solving, hungry when nobody has. */
export function chompMood(solves: TodaySolve[], crewSize: number, now: number): { pose: 'happy' | 'idle' | 'sad' | 'sleep'; label: string } {
  const h = ((now + OFFSET) % DAY) / HOUR
  const solvers = new Set(solves.map((s) => s.user_id)).size
  if (h >= 23 || h < 5) return { pose: 'sleep', label: 'Chomp is snoozing' }
  if (crewSize > 0 && solvers >= Math.max(1, Math.ceil(crewSize / 2))) return { pose: 'happy', label: 'Chomp is well fed 😋' }
  if (solvers === 0 && h >= 12) return { pose: 'sad', label: 'Chomp is hungry… solve something! 🍖' }
  return { pose: 'idle', label: 'Chomp is keeping the fire going' }
}

// ───────────────────────────────────────────── @chomp
export const CHOMP_COMMANDS = [
  { name: 'hint', blurb: "a nudge on today's Daily (no spoilers)" },
  { name: 'next', blurb: 'your next problem on the roadmap' },
  { name: 'standings', blurb: "who's winning this week" },
  { name: 'roast me', blurb: 'a cheeky jab built from your stats 😈' },
  { name: 'riddle', blurb: 'a coding riddle' },
  { name: 'fact', blurb: 'a nerdy fact' },
] as const

export type ChompCmd = 'hint' | 'next' | 'standings' | 'roast' | 'riddle' | 'fact' | 'help'

/** "@chomp roast me" → 'roast'. Null when the message isn't for Chomp. */
export function parseChomp(body: string | null): ChompCmd | null {
  const m = body?.match(/^\s*@chomp\b\s*(.*)$/is)
  if (!m) return null
  const t = m[1].toLowerCase()
  if (/\bhint|stuck|help me\b/.test(t)) return 'hint'
  if (/\bnext|what should i\b/.test(t)) return 'next'
  if (/\bstanding|winning|leader|board|rank/.test(t)) return 'standings'
  if (/\broast|insult|rate me/.test(t)) return 'roast'
  if (/\briddle|puzzle/.test(t)) return 'riddle'
  if (/\bfact|teach|learn/.test(t)) return 'fact'
  return 'help'
}

export interface ReplyCtx {
  me: { id: string; username: string; mp: number; streak: number; solved: number }
  crew: CrewRow[]
  daily: DailyInfo | null
  dailyDone: boolean
  dailyTopic: { name: string; blurb: string } | null
  next: { id: string; title: string; topic: string } | null
  /** used to vary riddles/facts per message */
  seed: string
}

const FACTS = [
  'The first "computer bug" was a real moth, taped into a Harvard logbook in 1947 🦋',
  'Python is named after Monty Python, not the snake 🐍 (I checked with my cousin).',
  'JavaScript was written in 10 days in 1995. It shows sometimes 😅',
  "Quicksort was invented by Tony Hoare in 1959, while he was a student in Moscow.",
  "Dijkstra designed his shortest-path algorithm in about 20 minutes, in a café, without pen or paper ☕",
  'A hash map with a good hash function does lookups in O(1) on average. That\'s why it solves half of all Easy problems.',
  "Git was written by Linus Torvalds in about two weeks in 2005.",
  'Binary search is famous for being easy to get wrong: a bug in Java\'s version went unnoticed for about 9 years.',
  'Python\'s sort is Timsort: it spots already-sorted runs, so nearly sorted data sorts in close to O(n).',
  "The word 'algorithm' comes from al-Khwarizmi, a 9th-century Persian mathematician.",
]

/** Chomp's answer to an @chomp message. */
export function chompReply(cmd: ChompCmd, c: ReplyCtx): string {
  const board = [...c.crew].sort((a, b) => b.week_mp - a.week_mp || a.username.localeCompare(b.username))
  const rank = board.findIndex((r) => r.id === c.me.id) + 1
  const mine = board.find((r) => r.id === c.me.id)
  switch (cmd) {
    case 'hint':
      if (!c.daily) return "No Daily today?! Something's fishy 🐟 Try `@chomp next` instead."
      if (c.dailyDone) return `You already chomped today's Daily 😎 ${c.next ? `Try /problem/${c.next.id} next!` : 'Go duel someone!'}`
      return `🕵️ Psst… ${c.daily.title ?? 'today\'s Daily'} is a${/^[AEIOU]/i.test(c.dailyTopic?.name ?? '') ? 'n' : ''} **${c.dailyTopic?.name ?? 'tricky'}** problem. ${c.dailyTopic?.blurb ?? 'Think about what you\'ve already seen.'} That's all you get from me!`
    case 'next':
      return c.next ? `🗺️ Next on your roadmap: /problem/${c.next.id} (${c.next.topic}). Go get it, ${c.me.username}!` : "👑 You've finished the whole roadmap?! I have nothing left to teach you. Go /duel someone."
    case 'standings': {
      if (!board.some((r) => r.week_mp > 0)) return "📊 Nobody's scored this week yet. The crown is just lying there… 👑"
      const top = board.slice(0, 5).map((r, i) => `${i + 1}. ${r.id === c.me.id ? '**you**' : r.username} +${r.week_mp}`).join(' · ')
      const tail = rank > 5 && mine ? ` … ${rank}. **you** +${mine.week_mp}` : ''
      const gap = rank > 1 && mine ? ` You're ${board[rank - 2].week_mp - mine.week_mp} MP behind ${board[rank - 2].username}.` : rank === 1 ? " You're on top. Don't get comfy 👀" : ''
      return `📊 This week: ${top}${tail}.${gap}`
    }
    case 'roast': {
      const lines: string[] = []
      if (mine && mine.week_mp === 0) lines.push('0 MP this week? Even the mozzies are working harder than you 🦟')
      if (c.me.streak === 0) lines.push('A streak of zero. Bold strategy, let\'s see if it pays off 🔥❌')
      if (c.me.streak >= 7) lines.push(`A ${c.me.streak}-day streak… do you even go outside? 🌞`)
      if (rank === board.length && board.length > 2) lines.push(`Last on the board this week. Plenty of room to climb, champ 🧗`)
      if (rank === 1) lines.push(`Top of the board, ${c.me.username}? Enjoy it while it lasts. ${board[1]?.username ?? 'Someone'} is coming for you 👀`)
      if (c.me.solved < 10) lines.push(`${c.me.solved} problems solved. My breakfast had more variety 🍳`)
      if (c.me.solved >= 50) lines.push(`${c.me.solved} solves and you still use print() to debug, don't you 😏`)
      lines.push(`I'd roast your code, ${c.me.username}, but it's already been through the judge 🔥`)
      return pick(lines, c.seed)
    }
    case 'riddle': {
      const r = pick(RIDDLES, c.seed)
      return `🧩 ${r.text} Answer: ||${r.answer}||`
    }
    case 'fact':
      return `🤓 ${pick(FACTS, c.seed)}`
    default:
      return `🐊 You rang? I know: ${CHOMP_COMMANDS.map((x) => `\`@chomp ${x.name}\``).join(', ')}.`
  }
}
