// SPEC §27 The roadmap to interview-ready: the NeetCode 150 topic order (each topic builds on the ones
// before it), plus warm-ups and extras. Every problem has a topic and an order within it.
import { PROBLEMS, type Problem } from './problems'

export interface Topic {
  id: string
  name: string
  emoji: string
  /** one line: what you learn here */
  blurb: string
  /** topics that should come first (the roadmap's arrows) */
  after: string[]
}

export const TOPIC_LIST: Topic[] = [
  { id: 'arrays-hashing', name: 'Arrays & Hashing', emoji: '🧺', blurb: 'Hash maps and sets: trade memory for O(1) lookups.', after: [] },
  { id: 'two-pointers', name: 'Two Pointers', emoji: '👉', blurb: 'Walk a sorted array from both ends (or at two speeds).', after: ['arrays-hashing'] },
  { id: 'stack', name: 'Stack', emoji: '🥞', blurb: 'Last in, first out: brackets, expressions, monotonic stacks.', after: ['arrays-hashing'] },
  { id: 'sliding-window', name: 'Sliding Window', emoji: '🪟', blurb: 'Grow and shrink a window over a string or array.', after: ['two-pointers'] },
  { id: 'binary-search', name: 'Binary Search', emoji: '🔎', blurb: 'Halve the search space, including searching on the answer.', after: ['two-pointers'] },
  { id: 'linked-list', name: 'Linked List', emoji: '🔗', blurb: 'Pointer surgery, fast and slow pointers, dummy heads.', after: ['two-pointers'] },
  { id: 'trees', name: 'Trees', emoji: '🌳', blurb: 'DFS and BFS on binary trees and binary search trees.', after: ['binary-search', 'linked-list'] },
  { id: 'tries', name: 'Tries', emoji: '🔤', blurb: 'Prefix trees for fast word and prefix lookups.', after: ['trees'] },
  { id: 'heap', name: 'Heap / Priority Queue', emoji: '⛰️', blurb: 'Always grab the smallest (or largest) next item.', after: ['trees'] },
  { id: 'backtracking', name: 'Backtracking', emoji: '🧭', blurb: 'Build choices one at a time; undo and try the next.', after: ['trees'] },
  { id: 'graphs', name: 'Graphs', emoji: '🕸️', blurb: 'Grids and networks: DFS, BFS, topological sort, union-find.', after: ['backtracking'] },
  { id: 'advanced-graphs', name: 'Advanced Graphs', emoji: '🗺️', blurb: 'Shortest paths and spanning trees: Dijkstra, Prim, Bellman-Ford.', after: ['heap', 'graphs'] },
  { id: '1d-dp', name: '1-D Dynamic Programming', emoji: '🪜', blurb: 'Break a problem into overlapping subproblems along one axis.', after: ['backtracking'] },
  { id: '2d-dp', name: '2-D Dynamic Programming', emoji: '🧮', blurb: 'Grids, two strings, knapsacks and intervals.', after: ['graphs', '1d-dp'] },
  { id: 'greedy', name: 'Greedy', emoji: '🍯', blurb: 'Take the locally best step, and prove it is globally best.', after: ['heap'] },
  { id: 'intervals', name: 'Intervals', emoji: '📏', blurb: 'Sort by start (or end), then sweep.', after: ['heap'] },
  { id: 'math-geometry', name: 'Math & Geometry', emoji: '📐', blurb: 'Matrices, digits and coordinates.', after: ['graphs'] },
  { id: 'bit-manipulation', name: 'Bit Manipulation', emoji: '🔢', blurb: 'XOR, masks and shifts.', after: ['1d-dp'] },
]

export const TOPIC = new Map(TOPIC_LIST.map((t) => [t.id, t]))
export const topicName = (id?: string) => (id ? (TOPIC.get(id)?.name ?? id) : '')

const DIFF = { Easy: 0, Medium: 1, Hard: 2 } as const

/** Problems of a topic in roadmap order (by `order`, then difficulty). */
export function topicProblems(topic: string): Problem[] {
  return PROBLEMS.filter((p) => p.topic === topic).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || DIFF[a.difficulty] - DIFF[b.difficulty])
}

/** The whole path in order: topic by topic. */
export const ROADMAP: Problem[] = TOPIC_LIST.flatMap((t) => topicProblems(t.id))
export const CORE = ROADMAP.filter((p) => p.core)

/** Recommended next problem: the first unsolved core problem on the path (then extras). */
export function nextUp(solved: Set<string>): Problem | undefined {
  return CORE.find((p) => !solved.has(p.id)) ?? ROADMAP.find((p) => !solved.has(p.id))
}

export interface Readiness {
  done: number
  total: number
  label: string
  emoji: string
  blurb: string
}

/** Interview readiness from how much of the NeetCode 150 you have solved. */
export function readiness(solved: Set<string>): Readiness {
  const done = CORE.filter((p) => solved.has(p.id)).length
  const total = CORE.length
  const pct = total ? done / total : 0
  const steps = [
    { at: 0, emoji: '🥚', label: 'Just hatched', blurb: 'Start with Arrays & Hashing. Every expert began right here.' },
    { at: 0.1, emoji: '🐣', label: 'Finding your feet', blurb: 'Hash maps and two pointers are clicking. Keep going down the path.' },
    { at: 0.3, emoji: '🐊', label: 'Phone-screen ready', blurb: 'You can handle most Easy and many Medium questions.' },
    { at: 0.55, emoji: '💪', label: 'Onsite contender', blurb: 'Trees, graphs and backtracking are in your toolkit.' },
    { at: 0.8, emoji: '🚀', label: 'Almost interview-ready', blurb: 'Polish DP and advanced graphs, then do timed mocks.' },
    { at: 1, emoji: '👑', label: 'FAANG ready', blurb: 'You have solved the whole NeetCode 150. Go get that offer.' },
  ]
  const s = [...steps].reverse().find((x) => pct >= x.at) ?? steps[0]
  return { done, total, ...s }
}
