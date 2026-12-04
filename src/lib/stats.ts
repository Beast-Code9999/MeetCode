// SPEC §30 Stats & analytics: pure helpers (unit-tested) behind the Stats tab, the race chart,
// the weekly awards, rivalries and "you vs the world".
import acceptance from './leetcodeAcceptance.json'
import { BASE_MP, type Difficulty } from './ranking'
import { getProblem } from './problems'
import { CORE, TOPIC_LIST } from './roadmap'

export interface MpEvent { user_id: string; delta: number; created_at: string }
export interface Racer { id: string; username: string; mp: number }
export interface Pt { t: number; mp: number }

const ms = (s: string) => new Date(s).getTime()

/** Each racer's MP over time since `since`: replayed backwards from today's MP, so it needs no snapshots. */
export function raceSeries(racers: Racer[], events: MpEvent[], since: number, now: number): Map<string, Pt[]> {
  const out = new Map<string, Pt[]>()
  const mine = new Map<string, MpEvent[]>()
  for (const e of events) if (ms(e.created_at) >= since) (mine.get(e.user_id) ?? mine.set(e.user_id, []).get(e.user_id)!).push(e)
  for (const r of racers) {
    const evs = (mine.get(r.id) ?? []).sort((a, b) => ms(a.created_at) - ms(b.created_at))
    let mp = r.mp - evs.reduce((s, e) => s + e.delta, 0)
    const pts: Pt[] = [{ t: since, mp }]
    for (const e of evs) {
      mp += e.delta
      pts.push({ t: ms(e.created_at), mp })
    }
    pts.push({ t: now, mp: r.mp })
    out.set(r.id, pts)
  }
  return out
}

/** MP at a moment, from a step series. */
export function mpAt(pts: Pt[], t: number): number {
  let v = pts[0]?.mp ?? 0
  for (const p of pts) {
    if (p.t > t) break
    v = p.mp
  }
  return v
}

export interface Overtake { t: number; who: string; passed: string; rank: number }

/** Every time someone climbed past someone else since `since` (newest first). */
export function overtakes(racers: Racer[], events: MpEvent[], since: number): Overtake[] {
  const ids = new Set(racers.map((r) => r.id))
  const evs = events.filter((e) => ids.has(e.user_id) && ms(e.created_at) >= since).sort((a, b) => ms(a.created_at) - ms(b.created_at))
  const mp = new Map(racers.map((r) => [r.id, r.mp]))
  for (const e of evs) mp.set(e.user_id, mp.get(e.user_id)! - e.delta)
  const out: Overtake[] = []
  for (const e of evs) {
    const before = mp.get(e.user_id)!
    const after = before + e.delta
    mp.set(e.user_id, after)
    if (e.delta <= 0) continue
    for (const [v, m] of mp) if (v !== e.user_id && before <= m && after > m) out.push({ t: ms(e.created_at), who: e.user_id, passed: v, rank: 0 })
    const rank = 1 + [...mp].filter(([v, m]) => v !== e.user_id && m > after).length
    for (let i = out.length - 1; i >= 0 && out[i].rank === 0; i--) out[i].rank = rank
  }
  return out.reverse()
}

export interface Gap { target: Racer; gap: number; hint: string }

/** How far you are behind the next person up, in plain words. Null when you're #1 (or not on the board). */
export function gapToNext(racers: Racer[], meId: string | undefined): Gap | null {
  const board = [...racers].sort((a, b) => b.mp - a.mp)
  const i = board.findIndex((r) => r.id === meId)
  if (i <= 0) return null
  const me = board[i]
  // dead level with the player listed above you? that's the race; otherwise the next MP step up
  const target = board[i - 1].mp === me.mp ? board[i - 1] : [...board.slice(0, i)].reverse().find((r) => r.mp > me.mp)!
  const gap = target.mp - me.mp
  const need = gap + 1
  const hint =
    gap === 0 ? 'any solve puts you ahead'
    : need <= BASE_MP.Easy ? 'one Easy solve passes them'
    : need <= BASE_MP.Medium ? 'one Medium solve passes them'
    : need <= BASE_MP.Hard ? 'one Hard solve passes them'
    : `about ${Math.ceil(need / BASE_MP.Hard)} Hard solves`
  return { target, gap, hint }
}

/** The two players closest in MP (the race to watch). */
export function closestPair(racers: Racer[]): [Racer, Racer, number] | null {
  const b = [...racers].sort((x, y) => y.mp - x.mp)
  let best: [Racer, Racer, number] | null = null
  for (let i = 1; i < b.length; i++) {
    const g = b[i - 1].mp - b[i].mp
    if (!best || g < best[2]) best = [b[i - 1], b[i], g]
  }
  return best
}

// ── awards ─────────────────────────────────────────────────────────────────
export interface UserStat {
  id: string
  solves: number
  mp_gain: number
  tried: number
  first_try: number
  night: number
  early: number
  fastest: { secs: number; problem: string } | null
  grind: { fails: number; problem: string } | null
  py: number
  js: number
  golf: number
  last_ac: string | null
}

export interface Award { id: string; emoji: string; title: string; winner: string; value: string; blurb: string; cheeky?: boolean }

export const fmtSecs = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`)
const title = (id: string) => getProblem(id)?.title ?? id
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Pick the best player by a score (higher wins; ties go to whoever comes first). */
function best<T>(xs: T[], score: (x: T) => number | null): T | null {
  let top: T | null = null
  let s0 = -Infinity
  for (const x of xs) {
    const s = score(x)
    if (s !== null && s > s0) {
      s0 = s
      top = x
    }
  }
  return top
}

/** The awards for a time window. Each needs a real winner (no "0 solves" trophies). */
export function awards(users: UserStat[], now: number, minFirstTry = 3): Award[] {
  const out: Award[] = []
  const add = (a: Award | null) => a && out.push(a)
  const fire = best(users, (u) => (u.mp_gain > 0 ? u.mp_gain : null))
  add(fire && { id: 'on-fire', emoji: '🔥', title: 'On Fire', winner: fire.id, value: `+${fire.mp_gain} MP`, blurb: 'Most MP gained' })
  const owl = best(users, (u) => (u.night > 0 ? u.night : null))
  add(owl && { id: 'night-owl', emoji: '🦉', title: 'Night Owl', winner: owl.id, value: plural(owl.night, 'solve'), blurb: 'Most solves after midnight' })
  const early = best(users, (u) => (u.early > 0 ? u.early : null))
  add(early && { id: 'early-croc', emoji: '🌅', title: 'Early Croc', winner: early.id, value: plural(early.early, 'solve'), blurb: 'Most solves from 5 to 8am' })
  const speed = best(users, (u) => (u.fastest ? -u.fastest.secs : null))
  add(speed?.fastest ? { id: 'speed-demon', emoji: '⚡', title: 'Speed Demon', winner: speed.id, value: fmtSecs(speed.fastest.secs), blurb: `Fastest solve: ${title(speed.fastest.problem)}` } : null)
  const sniper = best(users, (u) => (u.tried >= minFirstTry ? u.first_try / u.tried + u.tried / 1e6 : null))
  add(sniper && { id: 'sniper', emoji: '🎯', title: 'Sniper', winner: sniper.id, value: `${Math.round((100 * sniper.first_try) / sniper.tried)}% first try`, blurb: `Best first-try rate (${minFirstTry}+ problems)` })
  const grind = best(users, (u) => (u.grind ? u.grind.fails : null))
  add(grind?.grind ? { id: 'persistence', emoji: '🔨', title: 'Never Gives Up', winner: grind.id, value: `${grind.grind.fails} ${grind.grind.fails === 1 ? 'miss' : 'misses'}`, blurb: `…then beat ${title(grind.grind.problem)}` } : null)
  const golf = best(users, (u) => (u.golf > 0 ? u.golf : null))
  add(golf && { id: 'code-golfer', emoji: '🩳', title: 'Code Golfer', winner: golf.id, value: plural(golf.golf, 'problem'), blurb: 'Shortest working code on shared problems' })
  const poly = best(users, (u) => (u.py > 0 && u.js > 0 ? Math.min(u.py, u.js) : null))
  add(poly && { id: 'polyglot', emoji: '🗣️', title: 'Polyglot', winner: poly.id, value: `${poly.py} 🐍 · ${poly.js} 🟨`, blurb: 'Solves in both Python and JavaScript' })
  const DAY = 86400_000
  const sleepy = best(users, (u) => (u.last_ac && now - ms(u.last_ac) > 5 * DAY ? now - ms(u.last_ac) : null))
  add(sleepy?.last_ac ? { id: 'hibernating', emoji: '🧊', title: 'Hibernating', winner: sleepy.id, value: `${Math.floor((now - ms(sleepy.last_ac)) / DAY)} days`, blurb: 'Since their last solve. Someone nudge them!', cheeky: true } : null)
  return out
}

// ── you vs the world ───────────────────────────────────────────────────────
export interface WorldData { source: string; snapshot: string | null; rates: Record<string, number> }
export const WORLD = acceptance as WorldData

export interface VsRow { label: string; n: number; mine: number; world: number }

/** Your first-try pass rate vs LeetCode's global acceptance rate on the same problems. */
export function vsWorld(firstTries: Record<string, boolean>[], rates: Record<string, number> = WORLD.rates): { rows: VsRow[]; overall: VsRow | null } {
  const acc: Record<string, { n: number; pass: number; world: number }> = {}
  for (const ft of firstTries)
    for (const [id, passed] of Object.entries(ft)) {
      const r = rates[id]
      const d = getProblem(id)?.difficulty
      if (r === undefined || !d) continue
      for (const k of [d, 'All']) {
        const a = (acc[k] ??= { n: 0, pass: 0, world: 0 })
        a.n++
        a.pass += passed ? 1 : 0
        a.world += r / 100
      }
    }
  const row = (k: string): VsRow | null => (acc[k] ? { label: k, n: acc[k].n, mine: acc[k].pass / acc[k].n, world: acc[k].world / acc[k].n } : null)
  return { rows: (['Easy', 'Medium', 'Hard'] as Difficulty[]).map(row).filter((r): r is VsRow => !!r), overall: row('All') }
}

export interface TopicCov { id: string; name: string; emoji: string; done: number; total: number; pct: number }

/** How much of each NeetCode 150 topic a player has solved. */
export function topicCoverage(solved: Set<string>): TopicCov[] {
  return TOPIC_LIST.map((t) => {
    const ps = CORE.filter((p) => p.topic === t.id)
    const done = ps.filter((p) => solved.has(p.id)).length
    return { id: t.id, name: t.name, emoji: t.emoji, done, total: ps.length, pct: ps.length ? done / ps.length : 0 }
  }).filter((t) => t.total > 0)
}

/** Average coverage across several players (the crew's shape). */
export function crewCoverage(sets: Set<string>[]): TopicCov[] {
  const each = sets.map(topicCoverage)
  return topicCoverage(new Set()).map((t, i) => {
    const pct = each.length ? each.reduce((s, c) => s + c[i].pct, 0) / each.length : 0
    return { ...t, pct, done: Math.round(pct * t.total) }
  })
}

export interface ReadyScore { score: number; coverage: number; depth: number; accuracy: number | null; weakest: TopicCov | null }

/**
 * A rough "FAANG readiness" score out of 100: 70% how much of the NeetCode 150 you've done, 15% how many of its
 * Mediums and Hards, 15% how often you pass on the first try (when we know it). A guide, not a promise.
 */
export function readyScore(solved: Set<string>, firstTry: { tried: number; passed: number } | null): ReadyScore {
  const coverage = CORE.length ? CORE.filter((p) => solved.has(p.id)).length / CORE.length : 0
  const mh = CORE.filter((p) => p.difficulty !== 'Easy')
  const depth = mh.length ? mh.filter((p) => solved.has(p.id)).length / mh.length : 0
  const accuracy = firstTry && firstTry.tried >= 3 ? firstTry.passed / firstTry.tried : null
  const score = Math.round(100 * (accuracy === null ? (0.7 * coverage + 0.15 * depth) / 0.85 : 0.7 * coverage + 0.15 * depth + 0.15 * accuracy))
  // weakest: the earliest topic on the roadmap that is least covered (so the advice follows the path)
  const cov = topicCoverage(solved)
  const weakest = cov.length ? cov.reduce((w, t) => (t.pct < w.pct ? t : w)) : null
  return { score, coverage, depth, accuracy, weakest: weakest && weakest.pct < 1 ? weakest : null }
}

/** Duel record against each opponent, from your own finished duels. */
export function duelRecord(meId: string, duels: { challenger: string; opponent: string; winner: string | null; status: string }[]) {
  const by = new Map<string, { w: number; l: number }>()
  for (const d of duels) {
    if (d.status !== 'finished' || !d.winner) continue
    const other = d.challenger === meId ? d.opponent : d.challenger
    const r = by.get(other) ?? { w: 0, l: 0 }
    if (d.winner === meId) r.w++
    else r.l++
    by.set(other, r)
  }
  const list = [...by].map(([id, r]) => ({ id, ...r }))
  const nemesis = best(list, (x) => (x.l > 0 ? x.l * 1000 - x.w : null))
  const victim = best(list, (x) => (x.w > 0 ? x.w * 1000 - x.l : null))
  return { nemesis, victim }
}
