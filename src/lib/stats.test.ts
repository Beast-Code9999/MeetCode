import { describe, expect, it } from 'vitest'
import { CORE } from './roadmap'
import { awards, closestPair, duelRecord, fmtSecs, gapToNext, mpAt, overtakes, raceSeries, readyScore, topicCoverage, vsWorld, type UserStat } from './stats'

const T0 = Date.parse('2026-12-01T00:00:00Z')
const H = 3600_000
const at = (h: number) => new Date(T0 + h * H).toISOString()
const racers = [
  { id: 'a', username: 'amy', mp: 1100 },
  { id: 'b', username: 'bob', mp: 1080 },
  { id: 'c', username: 'cat', mp: 1000 },
]
// amy started at 1040 and gained 60; bob started at 1050 and gained 30; cat did nothing
const events = [
  { user_id: 'b', delta: 30, created_at: at(1) },
  { user_id: 'a', delta: 20, created_at: at(2) },
  { user_id: 'a', delta: 40, created_at: at(3) },
]

describe('race chart', () => {
  it('replays MP backwards from today', () => {
    const s = raceSeries(racers, events, T0, T0 + 10 * H)
    expect(s.get('a')!.map((p) => p.mp)).toEqual([1040, 1060, 1100, 1100])
    expect(s.get('b')![0].mp).toBe(1050)
    expect(s.get('c')!.map((p) => p.mp)).toEqual([1000, 1000])
    expect(mpAt(s.get('a')!, T0 + 2.5 * H)).toBe(1060)
  })
  it('ignores events before the window', () => {
    const s = raceSeries(racers, [{ user_id: 'a', delta: 500, created_at: at(-5) }, ...events], T0, T0 + 10 * H)
    expect(s.get('a')![0].mp).toBe(1040)
  })
})

describe('overtakes', () => {
  it('finds every pass, newest first, with the new rank', () => {
    // start: b 1050, a 1040, c 1000 → b +30 (1080) · a +20 (1060) · a +40 (1100, passes b → #1)
    const o = overtakes(racers, events, T0)
    expect(o).toEqual([{ t: T0 + 3 * H, who: 'a', passed: 'b', rank: 1 }])
  })
  it('counts moving off a tie as a pass', () => {
    const o = overtakes([{ id: 'x', username: 'x', mp: 1010 }, { id: 'y', username: 'y', mp: 1000 }], [{ user_id: 'x', delta: 10, created_at: at(1) }], T0)
    expect(o.map((x) => [x.who, x.passed])).toEqual([['x', 'y']])
  })
})

describe('gap to next', () => {
  it('says how many solves close the gap', () => {
    expect(gapToNext(racers, 'b')).toMatchObject({ gap: 20, hint: 'one Medium solve passes them' })
    expect(gapToNext(racers, 'c')).toMatchObject({ gap: 80, hint: 'about 2 Hard solves' })
    expect(gapToNext(racers, 'a')).toBeNull()
    expect(gapToNext([...racers, { id: 'd', username: 'd', mp: 1000 }], 'd')?.hint).toBe('any solve puts you ahead')
  })
  it('finds the closest race', () => {
    expect(closestPair(racers)?.slice(0, 2).map((r) => (r as { id: string }).id)).toEqual(['a', 'b'])
  })
})

const u = (id: string, x: Partial<UserStat>): UserStat => ({ id, solves: 0, mp_gain: 0, tried: 0, first_try: 0, night: 0, early: 0, fastest: null, grind: null, py: 0, js: 0, golf: 0, last_ac: null, ...x })

describe('awards', () => {
  const now = T0 + 30 * 24 * H
  const list = awards([
    u('a', { mp_gain: 120, night: 2, tried: 4, first_try: 3, fastest: { secs: 250, problem: 'two-sum' }, py: 3, js: 1, last_ac: new Date(now).toISOString() }),
    u('b', { mp_gain: 40, early: 1, tried: 5, first_try: 5, grind: { fails: 6, problem: 'lru-cache' }, golf: 2, last_ac: new Date(now - 9 * 24 * H).toISOString() }),
    u('c', {}),
  ], now)
  const by = Object.fromEntries(list.map((a) => [a.id, a]))
  it('crowns real winners only', () => {
    expect(by['on-fire']).toMatchObject({ winner: 'a', value: '+120 MP' })
    expect(by['night-owl'].winner).toBe('a')
    expect(by['early-croc'].winner).toBe('b')
    expect(by['speed-demon']).toMatchObject({ winner: 'a', value: '4m 10s' })
    expect(by['sniper']).toMatchObject({ winner: 'b', value: '100% first try' })
    expect(by['persistence']).toMatchObject({ winner: 'b', value: '6 misses' })
    expect(by['persistence'].blurb).toContain('LRU Cache')
    expect(by['code-golfer'].winner).toBe('b')
    expect(by['polyglot'].winner).toBe('a')
    expect(by['hibernating']).toMatchObject({ winner: 'b', value: '9 days', cheeky: true })
  })
  it('gives nothing for an empty week', () => {
    expect(awards([u('a', {}), u('b', {})], now)).toEqual([])
  })
  it('formats durations', () => {
    expect([fmtSecs(42), fmtSecs(605), fmtSecs(3720)]).toEqual(['42s', '10m 05s', '1h 2m'])
  })
})

describe('you vs the world', () => {
  it('compares first-try passes with global acceptance on the same problems', () => {
    const v = vsWorld([{ 'two-sum': true, 'valid-anagram': false, 'lru-cache': true, unknown: true }], { 'two-sum': 50, 'valid-anagram': 60, 'lru-cache': 40 })
    expect(v.overall).toMatchObject({ n: 3, mine: 2 / 3 })
    expect(v.overall!.world).toBeCloseTo(0.5)
    expect(v.rows.map((r) => r.label)).toEqual(['Easy', 'Medium'])
    expect(v.rows[0]).toMatchObject({ n: 2, mine: 0.5 })
  })
  it('is empty without data', () => {
    expect(vsWorld([{ 'two-sum': true }], {}).overall).toBeNull()
  })
  it('scores readiness from coverage, depth and first tries', () => {
    expect(readyScore(new Set(), null).score).toBe(0)
    const all = new Set(CORE.map((p) => p.id))
    expect(readyScore(all, null).score).toBe(100)
    expect(readyScore(all, { tried: 10, passed: 5 }).score).toBe(93)
    expect(readyScore(all, null).weakest).toBeNull()
    expect(readyScore(new Set(['two-sum']), null).weakest).not.toBeNull()
    const cov = topicCoverage(new Set(['two-sum']))
    expect(cov.find((t) => t.id === 'arrays-hashing')!.done).toBe(1)
    expect(cov.reduce((s, t) => s + t.total, 0)).toBe(CORE.length)
  })
})

describe('duel record', () => {
  it('finds your nemesis and favourite victim', () => {
    const d = (challenger: string, opponent: string, winner: string | null) => ({ challenger, opponent, winner, status: 'finished' })
    const r = duelRecord('me', [d('me', 'x', 'x'), d('x', 'me', 'x'), d('me', 'y', 'me'), d('me', 'y', 'me'), d('me', 'x', 'me'), d('me', 'z', null)])
    expect(r.nemesis).toMatchObject({ id: 'x', l: 2, w: 1 })
    expect(r.victim).toMatchObject({ id: 'y', w: 2 })
  })
})
