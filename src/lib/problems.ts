import type { Difficulty } from './ranking'
import type { CompareMode } from '../runners/compare'
import type { ProblemSpec } from '../runners/types'
import questsJson from '../../problems/quests.json'

export type Language = 'python' | 'javascript'

export interface TestCase {
  input: unknown[]
  expected: unknown
}

export interface Example {
  /** index into `tests` (examples are real tests, so they're verified like every other test) */
  test: number
  explanation?: string
}

export interface Problem {
  id: string
  title: string
  difficulty: Difficulty
  topic?: string
  /** position on the roadmap within its topic (SPEC §27) */
  order?: number
  /** part of the NeetCode 150 core path (false = warm-up / extra practice) */
  core?: boolean
  /** argument names, shown LeetCode-style: `nums = [2,7,11,15], target = 9` */
  params?: string[]
  description: string
  examples?: Example[]
  constraints?: string[]
  followUp?: string
  /** the idea that cracks it, revealed after you solve (e.g. "Hash map of value → index") */
  pattern?: string
  functionName: string
  starterCode: Record<Language, string>
  tests: TestCase[]
  spec?: ProblemSpec
  compare?: CompareMode
}

/** A quest world (SPEC §28): one roadmap topic. Clear the levels, beat the boss, open the next worlds. */
export interface Quest {
  id: string
  name: string
  emoji: string
  /** roadmap topic this world teaches */
  topic: string
  /** scenery for the world map */
  biome: string
  tagline: string
  bossName: string
  /** levels in order (NeetCode 150 core problems) */
  problemIds: string[]
  /** the hardest problem: the boss battle */
  bossId: string
  /** optional ? blocks: warm-ups and extra practice */
  bonusIds: string[]
  /** optional challenges along the way, paid in coins + XP (§28.4) */
  sideQuests: SideQuest[]
}

export interface SideQuest {
  id: string
  kind: 'bonus' | 'clean' | 'polyglot' | 'speed'
  title: string
  emoji: string
  text: string
  need: number
  problemIds: string[]
  coins: number
  xp: number
}

// hints.json is deliberately excluded: hints are unlocked server-side (💡 power-up).
const modules = import.meta.glob<Problem>(['../../problems/*.json', '!../../problems/quests.json', '!../../problems/hints.json'], {
  eager: true,
  import: 'default',
})

const ORDER: Record<Difficulty, number> = { Easy: 0, Medium: 1, Hard: 2 }

export const PROBLEMS: Problem[] = Object.values(modules).sort(
  (a, b) => ORDER[a.difficulty] - ORDER[b.difficulty] || a.title.localeCompare(b.title),
)

const BY_ID = new Map(PROBLEMS.map((p) => [p.id, p]))
export const getProblem = (id: string) => BY_ID.get(id)
export const problemTitle = (id: string | null | undefined) => (id ? (BY_ID.get(id)?.title ?? id) : '')

export const QUESTS: Quest[] = questsJson as Quest[]
export const questOf = (problemId: string) =>
  QUESTS.find((q) => q.problemIds.includes(problemId) || q.bossId === problemId)
export const isBoss = (problemId: string) => QUESTS.some((q) => q.bossId === problemId)


/** two_sum → twoSum (JS naming convention; JSON stores the Python name). */
export const jsName = (snake: string) => snake.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

export const functionNameFor = (p: Problem, lang: Language) => (lang === 'python' ? p.functionName : jsName(p.functionName))
