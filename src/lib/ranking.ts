// Ranking rules — mirrors SPEC.md §3/§4. Keep in sync with tier_for() / submit_result() in supabase/functions.sql.

export type Difficulty = 'Easy' | 'Medium' | 'Hard'

export interface Tier {
  name: string
  emoji: string
  minMp: number
  /** Tailwind text colour class (Legend uses the animated shimmer class). */
  color: string
}

export const TIERS: readonly Tier[] = [
  { minMp: 0, name: 'Hatchling', emoji: '🥚', color: 'text-stone-400' },
  { minMp: 1100, name: 'Junior Dev', emoji: '🐣', color: 'text-yellow-400' },
  { minMp: 1250, name: 'Code Monkey', emoji: '🐒', color: 'text-amber-500' },
  { minMp: 1450, name: 'Bug Hunter', emoji: '🐛', color: 'text-lime-500' },
  { minMp: 1700, name: 'Algorithm Wizard', emoji: '🧙', color: 'text-violet-500' },
  { minMp: 2000, name: '10x Engineer', emoji: '🚀', color: 'text-sky-500' },
  { minMp: 2400, name: 'MeetCode Legend', emoji: '👑', color: 'legend-shimmer' },
]

export function tierFor(mp: number): Tier {
  let tier = TIERS[0]
  for (const t of TIERS) if (mp >= t.minMp) tier = t
  return tier
}

/** 0 (Hatchling) … 6 (MeetCode Legend). */
export function tierIndex(mp: number): number {
  return TIERS.indexOf(tierFor(mp))
}

export function tierByName(name: string): Tier | undefined {
  return TIERS.find((t) => t.name === name)
}

export function nextTier(mp: number): Tier | null {
  return TIERS.find((t) => t.minMp > mp) ?? null
}

export const BASE_MP: Record<Difficulty, number> = { Easy: 20, Medium: 40, Hard: 80 }

export type BonusKey = 'first_blood' | 'speed' | 'clean' | 'daily' | 'modifier' | 'comeback'

export const BONUSES: Record<BonusKey, { pct: number; emoji: string; label: string }> = {
  first_blood: { pct: 0.5, emoji: '🩸', label: 'First Blood' },
  speed: { pct: 0.25, emoji: '⚡', label: 'Speed' },
  clean: { pct: 0.25, emoji: '✨', label: 'Clean' },
  daily: { pct: 0.5, emoji: '📅', label: 'Daily' },
  modifier: { pct: 0.25, emoji: '🎲', label: 'Modifier' },
  comeback: { pct: 0.2, emoji: '💪', label: 'Comeback' },
}

export function streakMultiplier(streak: number): number {
  if (streak >= 30) return 1.3
  if (streak >= 7) return 1.2
  if (streak >= 3) return 1.1
  return 1.0
}

export interface SolveMpInput {
  difficulty: Difficulty
  firstSolve: boolean
  bonuses: BonusKey[]
  streak?: number
}

/** mp = round(base × (1 + min(Σbonuses, 1.0)) × streak_mult); re-solves give 0. */
export function computeSolveMp({ difficulty, firstSolve, bonuses, streak = 0 }: SolveMpInput): number {
  if (!firstSolve) return 0
  const base = BASE_MP[difficulty]
  // Sum in integer percent to avoid float drift (0.5 + 0.25 + ...).
  const pct = Math.min(bonuses.reduce((s, b) => s + Math.round(BONUSES[b].pct * 100), 0), 100)
  return Math.round((base * (100 + pct) * Math.round(streakMultiplier(streak) * 100)) / 10000)
}

/** SPEC §7.2 Elo transfer. Mirror of elo_delta() in supabase/functions.sql. */
export function eloDelta(winnerMp: number, loserMp: number): number {
  const expected = 1 / (1 + Math.pow(10, (loserMp - winnerMp) / 400))
  return Math.min(40, Math.max(5, Math.round(32 * (1 - expected))))
}

/** SPEC §13 crown steal: ≥10% faster, or same runtime with shorter code. Mirror of crown_beats(). */
export function crownBeats(newRt: number, newLen: number, oldRt: number, oldLen: number): boolean {
  return (newRt < oldRt && newRt <= oldRt * 0.9) || (newRt === oldRt && newLen < oldLen)
}

/** SPEC §3.2 comeback: ≥75% of the other players strictly above you (≥3 players). Mirror of is_comeback(). */
export function isComeback(myMp: number, allMps: number[]): boolean {
  const total = allMps.length
  const above = allMps.filter((m) => m > myMp).length
  return total >= 3 && above >= (total - 1) * 0.75
}

export const FIRST_SOLVE_XP: Record<Difficulty, number> = { Easy: 30, Medium: 60, Hard: 120 }
export const FIRST_SOLVE_COINS: Record<Difficulty, number> = { Easy: 5, Medium: 10, Hard: 20 }
export const XP_PER_LEVEL = 100
export const PASS_LEVELS = 30
export const DUEL_MINUTES: Record<Difficulty, number> = { Easy: 15, Medium: 25, Hard: 40 }
