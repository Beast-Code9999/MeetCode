import { describe, expect, it } from 'vitest'
import { computeSolveMp, nextTier, streakMultiplier, tierFor, TIERS } from './ranking'

describe('tierFor', () => {
  it('maps every boundary exactly', () => {
    for (let i = 0; i < TIERS.length; i++) {
      const t = TIERS[i]
      expect(tierFor(t.minMp).name).toBe(t.name)
      if (i > 0) expect(tierFor(t.minMp - 1).name).toBe(TIERS[i - 1].name)
    }
  })
  it('handles 0, the 1000 start and huge values', () => {
    expect(tierFor(0).name).toBe('Hatchling')
    expect(tierFor(1000).name).toBe('Hatchling')
    expect(tierFor(99999).name).toBe('MeetCode Legend')
  })
  it('nextTier', () => {
    expect(nextTier(1000)?.name).toBe('Junior Dev')
    expect(nextTier(2400)).toBeNull()
  })
})

describe('computeSolveMp', () => {
  it('base by difficulty', () => {
    expect(computeSolveMp({ difficulty: 'Easy', firstSolve: true, bonuses: [] })).toBe(20)
    expect(computeSolveMp({ difficulty: 'Medium', firstSolve: true, bonuses: [] })).toBe(40)
    expect(computeSolveMp({ difficulty: 'Hard', firstSolve: true, bonuses: [] })).toBe(80)
  })
  it('re-solve gives 0', () => {
    expect(computeSolveMp({ difficulty: 'Hard', firstSolve: false, bonuses: ['first_blood'] })).toBe(0)
  })
  it('single bonuses', () => {
    expect(computeSolveMp({ difficulty: 'Easy', firstSolve: true, bonuses: ['first_blood'] })).toBe(30)
    expect(computeSolveMp({ difficulty: 'Easy', firstSolve: true, bonuses: ['speed'] })).toBe(25)
    expect(computeSolveMp({ difficulty: 'Easy', firstSolve: true, bonuses: ['clean'] })).toBe(25)
  })
  it('all Phase-1 combos (first blood / speed / clean)', () => {
    const fb = 'first_blood' as const, sp = 'speed' as const, cl = 'clean' as const
    expect(computeSolveMp({ difficulty: 'Medium', firstSolve: true, bonuses: [fb, sp] })).toBe(70)
    expect(computeSolveMp({ difficulty: 'Medium', firstSolve: true, bonuses: [fb, cl] })).toBe(70)
    expect(computeSolveMp({ difficulty: 'Medium', firstSolve: true, bonuses: [sp, cl] })).toBe(60)
    expect(computeSolveMp({ difficulty: 'Medium', firstSolve: true, bonuses: [fb, sp, cl] })).toBe(80)
    expect(computeSolveMp({ difficulty: 'Easy', firstSolve: true, bonuses: [sp, cl] })).toBe(30)
    expect(computeSolveMp({ difficulty: 'Easy', firstSolve: true, bonuses: [fb, sp] })).toBe(35)
  })
  it('caps total bonus at +100%', () => {
    expect(
      computeSolveMp({ difficulty: 'Hard', firstSolve: true, bonuses: ['first_blood', 'daily', 'speed', 'clean', 'comeback'] }),
    ).toBe(160)
  })
  it('SPEC §3.3 example: Medium + First Blood + Clean on a 7-day streak = 84', () => {
    expect(computeSolveMp({ difficulty: 'Medium', firstSolve: true, bonuses: ['first_blood', 'clean'], streak: 7 })).toBe(84)
  })
  it('streak multiplier bands', () => {
    expect([0, 2, 3, 6, 7, 29, 30, 100].map(streakMultiplier)).toEqual([1, 1, 1.1, 1.1, 1.2, 1.2, 1.3, 1.3])
  })
})

import { crownBeats, eloDelta, isComeback } from './ranking'

describe('eloDelta', () => {
  it('equal ratings → 16', () => expect(eloDelta(1000, 1000)).toBe(16))
  it('clamps to [5, 40]', () => {
    expect(eloDelta(2400, 1000)).toBe(5)
    expect(eloDelta(1000, 2400)).toBe(32)
    expect(eloDelta(1000, 1200)).toBe(24)
  })
})

describe('crownBeats', () => {
  it('needs ≥10% faster', () => {
    expect(crownBeats(90, 500, 100, 10)).toBe(true)
    expect(crownBeats(91, 1, 100, 10)).toBe(false)
  })
  it('tie on runtime → shorter code wins', () => {
    expect(crownBeats(100, 9, 100, 10)).toBe(true)
    expect(crownBeats(100, 10, 100, 10)).toBe(false)
  })
  it('0 ms holders can only be beaten on code length', () => {
    expect(crownBeats(0, 999, 0, 10)).toBe(false)
    expect(crownBeats(0, 9, 0, 10)).toBe(true)
  })
})

describe('isComeback', () => {
  it('ties never count', () => expect(isComeback(1000, [1000, 1000, 1000, 1000])).toBe(false))
  it('strict bottom of 3', () => expect(isComeback(1000, [1000, 1100, 1200])).toBe(true))
  it('needs 3+ players', () => expect(isComeback(1000, [1000, 1500])).toBe(false))
  it('bottom quarter of 8', () => {
    const all = [900, 950, 1000, 1100, 1200, 1300, 1400, 1500]
    expect(isComeback(900, all)).toBe(true)
    expect(isComeback(950, all)).toBe(true)
    expect(isComeback(1000, all)).toBe(false)
  })
})
