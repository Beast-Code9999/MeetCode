import { describe, expect, it } from 'vitest'
import { getProblem } from '../problems'
import { callAt, exprBeforeDot, exprType, lookupPy, paramTypes, pyMembers, searchRef, sigParams } from './engine'
import { JS_REF } from './javascript'
import { PY_REF } from './python'

const code = `
from collections import Counter, deque
import heapq
def solve(nums: List[int], s: str, k):
    seen = set()
    count = {}
    words = s.split()
    letters = Counter(s)
    q = deque([0])
    grid = [[0] * 3 for _ in range(3)]
    out = []
    name = "x"
    lower = s.lower()
    for ch in s:
        pass
`

describe('code hints engine (§29)', () => {
  it('guesses types from hints, assignments, calls, loops and the problem inputs', () => {
    expect(exprType('nums', code)).toBe('list')
    expect(exprType('s', code)).toBe('str')
    expect(exprType('seen', code)).toBe('set')
    expect(exprType('count', code)).toBe('dict')
    expect(exprType('words', code)).toBe('list') // s.split() returns a list
    expect(exprType('letters', code)).toBe('Counter')
    expect(exprType('q', code)).toBe('deque')
    expect(exprType('grid', code)).toBe('list')
    expect(exprType('lower', code)).toBe('str')
    expect(exprType('ch', code)).toBe('str')
    expect(exprType('heapq', code)).toBe('heapq')
    expect(exprType('"abc"', code)).toBe('str')
    expect(exprType('s.strip()', code)).toBe('str')
    expect(exprType('k', code, { k: 'int' })).toBe('int')
    expect(exprType('mystery', code)).toBeNull()
  })
  it('reads parameter types from the problem itself', () => {
    expect(paramTypes(getProblem('two-sum'))).toEqual({ nums: 'list', target: 'int' })
    expect(paramTypes(getProblem('valid-anagram'))).toEqual({ s: 'str', t: 'str' })
    expect(paramTypes(getProblem('invert-tree')).root).toBe('TreeNode')
  })
  it('finds what is before the dot and which call the cursor is in', () => {
    expect(exprBeforeDot('    x = nums.')).toBe('nums')
    expect(exprBeforeDot('    if self.cache.')).toBe('self.cache')
    expect(exprBeforeDot('    s.lower().')).toBe('s.lower()')
    expect(exprBeforeDot('    grid[r].')).toBe('grid[r]')
    expect(callAt('    sorted(nums, ')).toEqual({ name: 'sorted', receiver: null, arg: 1 })
    expect(callAt('    heapq.heappush(h, (d, ')).toEqual({ name: 'heappush', receiver: 'heapq', arg: 1 })
    expect(sigParams('sorted(iterable, key=None, reverse=False)')).toEqual(['iterable', 'key=None', 'reverse=False'])
  })
  it('looks up the right method for the type (list.pop vs dict.pop)', () => {
    expect(lookupPy('pop', 'list')?.doc).toMatch(/index/)
    expect(lookupPy('pop', 'dict')?.doc).toMatch(/key/)
    expect(lookupPy('len', null)?.owner).toBe('builtin')
    expect(pyMembers('Counter').some((e) => e.name === 'most_common') && pyMembers('Counter').some((e) => e.name === 'get')).toBe(true)
  })
  it('search finds entries by purpose, not just name', () => {
    expect(searchRef(PY_REF, 'reverse').some((e) => e.name === 'reversed')).toBe(true)
    expect(searchRef(PY_REF, 'frequency').some((e) => e.name === 'Counter')).toBe(true)
    expect(searchRef(JS_REF, 'last')[0]).toBeTruthy()
  })
  it('every entry is complete', () => {
    for (const e of [...PY_REF, ...JS_REF]) {
      expect(e.name && e.sig && e.doc && e.owner, e.sig).toBeTruthy()
      expect(e.doc.length, e.sig).toBeLessThan(220)
    }
  })
  it('covers every built-in, method and module the reference solutions use', () => {
    const files = import.meta.glob<string>('../../../problems/solutions/*.py', { query: '?raw', import: 'default', eager: true })
    const src = Object.values(files).join('\n')
    expect(Object.keys(files).length).toBeGreaterThan(170)
    const names = new Set(PY_REF.map((e) => e.name))
    const builtins = [...src.matchAll(/(?<![.\w])(len|range|enumerate|zip|sorted|reversed|min|max|sum|abs|any|all|map|list|dict|set|tuple|str|int|float|bool|ord|chr|divmod|iter|next)\(/g)].map((m) => m[1])
    const methods = [...src.matchAll(/\.([a-z_]+)\(/g)].map((m) => m[1]).filter((m) => !['_walk', 'serialize', 'deserialize', 'encode', 'decode'].includes(m))
    const missing = [...new Set([...builtins, ...methods])].filter((n) => !names.has(n))
    expect(missing).toEqual([])
  })
})
