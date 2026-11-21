import { describe, expect, it } from 'vitest'
import { deepEqual } from './compare'

describe('deepEqual', () => {
  it('compares nested structures', () => {
    expect(deepEqual([[1, 6], [8, 10]], [[1, 6], [8, 10]])).toBe(true)
    expect(deepEqual([0, 1], [1, 0])).toBe(false)
    expect(deepEqual({ a: [1] }, { a: [1] })).toBe(true)
    expect(deepEqual(null, [])).toBe(false)
    expect(deepEqual(true, 1)).toBe(false)
    expect(deepEqual(0.1 + 0.2, 0.3)).toBe(true)
    expect(deepEqual([1, 2], [1, 2, 3])).toBe(false)
  })
})
