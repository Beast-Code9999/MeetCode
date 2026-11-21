import { describe, expect, it } from 'vitest'
import { darwinDayStart, darwinWeekStart } from './time'

describe('Darwin day/week boundaries', () => {
  it('day flips at 14:30 UTC', () => {
    expect(darwinDayStart(new Date('2026-11-18T14:29:59Z')).toISOString()).toBe('2026-11-17T14:30:00.000Z')
    expect(darwinDayStart(new Date('2026-11-18T14:30:00Z')).toISOString()).toBe('2026-11-18T14:30:00.000Z')
  })
  it('week starts Monday 00:00 Darwin', () => {
    // Wed 18 Nov 2026 10:00 Darwin → Mon 16 Nov 00:00 Darwin = Sun 15 Nov 14:30 UTC
    expect(darwinWeekStart(new Date('2026-11-18T00:30:00Z')).toISOString()).toBe('2026-11-15T14:30:00.000Z')
    // Sun 22 Nov 23:59 Darwin still belongs to the same week
    expect(darwinWeekStart(new Date('2026-11-22T14:29:00Z')).toISOString()).toBe('2026-11-15T14:30:00.000Z')
    // Mon 23 Nov 00:00 Darwin starts a new week
    expect(darwinWeekStart(new Date('2026-11-22T14:30:00Z')).toISOString()).toBe('2026-11-22T14:30:00.000Z')
  })
})
