// LeetCode-style display of test inputs: `nums = [2,7,11,15], target = 9`.
import type { Problem } from './problems'

export const show = (v: unknown) => JSON.stringify(v)

/** Each argument as "name = value". Cycle lists show their `pos` the way LeetCode does. */
export function formatArgs(p: Pick<Problem, 'params' | 'spec'>, input: unknown[]): string {
  const names = p.params ?? input.map((_, i) => `arg${i + 1}`)
  return input
    .map((v, i) => {
      if (p.spec?.args?.[i] === 'cycle-list' && Array.isArray(v)) return `${names[i]} = ${show(v[0])}, pos = ${show(v[1])}`
      return `${names[i] ?? `arg${i + 1}`} = ${show(v)}`
    })
    .join(', ')
}

/** Plain-language note on how the judge compares answers, shown under the examples. */
export function compareNote(p: Pick<Problem, 'compare' | 'spec'>): string | null {
  switch (p.compare) {
    case 'any-order':
      return 'Any order of the answer is accepted.'
    case 'any-order-nested':
      return 'Any order is accepted, for the list and for each item inside it.'
    case 'topo-order':
    case 'alien-order':
    case 'longest-palindrome':
      return 'Any valid answer is accepted.'
    default:
      return p.spec?.inPlace !== undefined ? 'Your function changes the input in place; the judge checks it afterwards.' : null
  }
}
