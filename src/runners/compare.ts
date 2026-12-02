/** Deep structural equality for JSON-like values; floats compared with a small tolerance. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
  }
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]))
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/** How a problem's answers are compared (LeetCode's "return the answer in any order"). */
export type CompareMode = 'exact' | 'any-order' | 'any-order-nested' | 'topo-order' | 'alien-order' | 'longest-palindrome'

const key = (v: unknown) => JSON.stringify(v)
const sortAll = (xs: unknown[]) => [...xs].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))

/** any-order: the outer list's order doesn't matter. any-order-nested: nor does each inner list's. */
export function normalize(v: unknown, mode: CompareMode = 'exact'): unknown {
  if (mode === 'exact' || !Array.isArray(v)) return v
  return sortAll(mode === 'any-order-nested' ? v.map((x) => (Array.isArray(x) ? sortAll(x) : x)) : v)
}

/** Course Schedule II: any order that respects every prerequisite [a, b] (b before a) is right; [] when impossible. */
function validTopo(actual: unknown, expected: unknown, [n, prereqs]: unknown[]): boolean {
  if (!Array.isArray(actual) || !Array.isArray(expected)) return false
  if (expected.length === 0) return actual.length === 0
  if (actual.length !== n || new Set(actual).size !== n || actual.some((x) => !Number.isInteger(x) || x < 0 || x >= (n as number))) return false
  const at = new Map(actual.map((c, i) => [c, i]))
  return (prereqs as [number, number][]).every(([a, b]) => at.get(b)! < at.get(a)!)
}

/** Alien Dictionary: any letter order consistent with the sorted word list is right; "" when no order exists. */
export function alienRules(words: string[]): { letters: Set<string>; edges: [string, string][]; ok: boolean } {
  const letters = new Set(words.join(''))
  const edges: [string, string][] = []
  for (let i = 0; i + 1 < words.length; i++) {
    const [a, b] = [words[i], words[i + 1]]
    let j = 0
    while (j < a.length && j < b.length && a[j] === b[j]) j++
    if (j < a.length && j < b.length) edges.push([a[j], b[j]])
    else if (a.length > b.length) return { letters, edges, ok: false } // "abc" before "ab" is impossible
  }
  return { letters, edges, ok: true }
}
function validAlien(actual: unknown, expected: unknown, [words]: unknown[]): boolean {
  if (typeof actual !== 'string') return false
  if (expected === '') return actual === ''
  const { letters, edges } = alienRules(words as string[])
  if (actual.length !== letters.size || new Set(actual).size !== letters.size || [...actual].some((c) => !letters.has(c))) return false
  return edges.every(([x, y]) => actual.indexOf(x) < actual.indexOf(y))
}

export function judgeEqual(actual: unknown, expected: unknown, mode: CompareMode = 'exact', input: unknown[] = []): boolean {
  if (mode === 'topo-order') return validTopo(actual, expected, input)
  if (mode === 'alien-order') return validAlien(actual, expected, input)
  if (mode === 'longest-palindrome') // any palindromic substring of s that is as long as the best
    return typeof actual === 'string' && typeof expected === 'string' && actual.length === expected.length && (input[0] as string).includes(actual) && [...actual].reverse().join('') === actual
  return deepEqual(normalize(actual, mode), normalize(expected, mode))
}
