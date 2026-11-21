import { describe, expect, it } from 'vitest'
import { checkModifier } from './modifiers'

const base = { priorSubmits: 0, openedAt: null }

describe('checkModifier', () => {
  it('no_loops', () => {
    expect(checkModifier('no_loops', { ...base, language: 'python', code: 'def f(n):\n    return sum(map(int, n))' })).toBe(true)
    expect(checkModifier('no_loops', { ...base, language: 'python', code: 'def f(n):\n    for x in n: pass' })).toBe(false)
    expect(checkModifier('no_loops', { ...base, language: 'python', code: '# for while\ndef f(): return 1' })).toBe(true)
    expect(checkModifier('no_loops', { ...base, language: 'javascript', code: 'const forEach = 1 // while' })).toBe(true)
    expect(checkModifier('no_loops', { ...base, language: 'javascript', code: 'while (x) {}' })).toBe(false)
    expect(checkModifier('no_loops', { ...base, language: 'javascript', code: '/* for */ x.map(f)' })).toBe(true)
  })
  it('short_king counts non-empty lines', () => {
    expect(checkModifier('short_king', { ...base, language: 'python', code: 'x\n\n\n'.repeat(10) })).toBe(true)
    expect(checkModifier('short_king', { ...base, language: 'python', code: 'x\n'.repeat(11) })).toBe(false)
  })
  it('language days', () => {
    expect(checkModifier('js_day', { ...base, language: 'javascript', code: '' })).toBe(true)
    expect(checkModifier('snake_day', { ...base, language: 'javascript', code: '' })).toBe(false)
  })
  it('one_shot', () => {
    expect(checkModifier('one_shot', { ...base, language: 'python', code: '' })).toBe(true)
    expect(checkModifier('one_shot', { ...base, priorSubmits: 1, language: 'python', code: '' })).toBe(false)
  })
  it('speedrun', () => {
    const now = new Date('2026-01-01T00:10:00Z')
    expect(checkModifier('speedrun', { ...base, language: 'python', code: '', openedAt: new Date('2026-01-01T00:01:00Z'), now })).toBe(true)
    expect(checkModifier('speedrun', { ...base, language: 'python', code: '', openedAt: new Date('2025-12-31T23:59:00Z'), now })).toBe(false)
    expect(checkModifier('speedrun', { ...base, language: 'python', code: '', now })).toBe(false)
  })
  it('no_comments', () => {
    expect(checkModifier('no_comments', { ...base, language: 'javascript', code: 'let a = 1' })).toBe(true)
    expect(checkModifier('no_comments', { ...base, language: 'javascript', code: 'let a = 1 // hi' })).toBe(false)
    expect(checkModifier('no_comments', { ...base, language: 'python', code: 'x = 1  # hi' })).toBe(false)
  })
})
