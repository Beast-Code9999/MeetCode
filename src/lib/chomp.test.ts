import { describe, expect, it } from 'vitest'
import { chompMood, chompPosts, chompReply, darwinAt, darwinDate, parseChomp, type ChompCtx, type CrewRow, type ReplyCtx } from './chomp'
import type { FeedEvent } from './feed'

const crew: CrewRow[] = [
  { id: 'a', username: 'miguel', streak: 5, last_active_day: '2026-12-04', week_mp: 120 },
  { id: 'b', username: 'sam', streak: 3, last_active_day: '2026-12-03', week_mp: 40 },
  { id: 'c', username: 'jess', streak: 0, last_active_day: null, week_mp: 0 },
]
const daily = { day: '2026-12-04', problem_id: 'two-sum', title: 'Two Sum', difficulty: 'Easy', modifier: 'no_loops' }
// Fri 4 Dec 2026, Darwin wall clock
const at = (h: number) => darwinAt('2026-12-04', h)
const ctx = (over: Partial<ChompCtx> = {}): ChompCtx => ({ daily, solves: [], crew, events: [], lastMessageAt: new Date(at(9)).toISOString(), now: at(9), ...over })
const kinds = (c: ChompCtx) => chompPosts(c).map((p) => p.kind)

describe('Darwin time', () => {
  it('converts', () => {
    expect(darwinDate(Date.parse('2026-12-03T15:00:00Z'))).toBe('2026-12-04') // 00:30 Darwin
    expect(new Date(at(6.5)).toISOString()).toBe('2026-12-03T21:00:00.000Z')
  })
})

describe('Chomp posts', () => {
  it('posts the daily (with the dare) and the quiz in the morning', () => {
    const posts = chompPosts(ctx())
    expect(posts.map((p) => p.kind)).toEqual(['daily', 'quiz'])
    expect(posts[0]).toMatchObject({ card: 'dare', problem: 'two-sum' })
    expect(posts[0].text).toContain('Two Sum (Easy)')
    expect(posts[1]).toMatchObject({ card: 'quiz', at: new Date(at(9)).toISOString() }) // 10:00 not reached yet → now
  })
  it('notices the first daily solve', () => {
    const p = chompPosts(ctx({ solves: [{ user_id: 'b', problem_id: 'two-sum', first_ac_at: new Date(at(8.2)).toISOString() }, { user_id: 'a', problem_id: 'two-sum', first_ac_at: new Date(at(8.5)).toISOString() }] }))
    const first = p.find((x) => x.kind === 'first')!
    expect(first.text).toContain('sam')
  })
  it('checks in at lunch and wraps up in the evening', () => {
    const solves = [{ user_id: 'a', problem_id: 'two-sum', first_ac_at: new Date(at(8)).toISOString() }, { user_id: 'a', problem_id: 'x', first_ac_at: new Date(at(9)).toISOString() }]
    const noon = chompPosts(ctx({ solves, now: at(13), lastMessageAt: new Date(at(12)).toISOString() }))
    expect(noon.find((p) => p.kind === 'checkin')!.text).toMatch(/1 of 3 have done the Daily\. sam and jess/)
    const eve = chompPosts(ctx({ solves, now: at(21), lastMessageAt: new Date(at(20)).toISOString() }))
    const wrap = eve.find((p) => p.kind === 'wrap')!
    expect(wrap.text).toContain("today's MVP is miguel with 2 solves")
    expect(wrap.text).toContain('Streaks at risk: sam (3)')
    expect(kinds(ctx({ now: at(11) }))).not.toContain('checkin')
  })
  it('recaps the week on Sunday evening', () => {
    const sun = darwinAt('2026-12-06', 19.5)
    const p = chompPosts(ctx({ daily: null, now: sun, lastMessageAt: new Date(sun).toISOString() }))
    expect(p.find((x) => x.kind === 'recap')!.text).toContain('miguel leads with +120 MP, sam is 80 behind')
    expect(kinds(ctx({ now: at(21) }))).not.toContain('recap')
  })
  it('voices rank-ups and pokes quiet chats', () => {
    const ev: FeedEvent = { id: 7, type: 'rank_up', actor: 'a', target: null, payload: { actor_name: 'miguel', tier: 'Junior Dev' }, created_at: new Date(at(8)).toISOString() }
    const p = chompPosts(ctx({ events: [ev] }))
    expect(p.find((x) => x.kind === 'cheer')).toMatchObject({ voices: 7 })
    expect(kinds(ctx({ lastMessageAt: new Date(at(9) - 40 * 3_600_000).toISOString() }))).toContain('poke')
  })
  it('is the same for everyone', () => {
    expect(chompPosts(ctx())).toEqual(chompPosts(ctx()))
  })
})

describe('mood', () => {
  it('is hungry after noon with no solves, happy when half the crew solved', () => {
    expect(chompMood([], 3, at(14)).pose).toBe('sad')
    expect(chompMood([{ user_id: 'a', problem_id: 'x', first_ac_at: '' }, { user_id: 'b', problem_id: 'y', first_ac_at: '' }], 3, at(14)).pose).toBe('happy')
    expect(chompMood([], 3, at(23.5)).pose).toBe('sleep')
  })
})

describe('@chomp', () => {
  it('parses commands', () => {
    expect(parseChomp('@chomp roast me')).toBe('roast')
    expect(parseChomp("@Chomp who's winning?")).toBe('standings')
    expect(parseChomp('@chomp give me a hint')).toBe('hint')
    expect(parseChomp('@chomp')).toBe('help')
    expect(parseChomp('hey @chomp hint')).toBeNull()
    expect(parseChomp('@chompy hint')).toBeNull()
  })
  const rc = (over: Partial<ReplyCtx> = {}): ReplyCtx => ({
    me: { id: 'b', username: 'sam', mp: 1100, streak: 3, solved: 12 }, crew, daily, dailyDone: false,
    dailyTopic: { name: 'Arrays & Hashing', blurb: 'Hash maps and sets: trade memory for O(1) lookups.' },
    next: { id: 'valid-anagram', title: 'Valid Anagram', topic: 'Arrays & Hashing' }, seed: 's1', ...over,
  })
  it('hints without spoilers', () => {
    expect(chompReply('hint', rc())).toContain('an **Arrays & Hashing** problem')
    expect(chompReply('hint', rc({ dailyDone: true }))).toContain('/problem/valid-anagram')
  })
  it('reads the standings', () => {
    expect(chompReply('standings', rc())).toBe('📊 This week: 1. miguel +120 · 2. **you** +40 · 3. jess +0. You\'re 80 MP behind miguel.')
  })
  it('roasts, riddles and helps', () => {
    expect(chompReply('roast', rc()).length).toBeGreaterThan(10)
    expect(chompReply('riddle', rc())).toMatch(/\|\|.+\|\|/)
    expect(chompReply('help', rc())).toContain('@chomp roast me')
    expect(chompReply('next', rc())).toContain('/problem/valid-anagram')
  })
})
