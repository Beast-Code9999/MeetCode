import { describe, expect, it } from 'vitest'
import {
  buildTimeline, chompPosts, flipBody, highlight, linkedProblems, mentions, parseCommand, parsePoll, pollBody, rollBody,
  splitBlocks, splitInline, suggestCommands, type ChatMessage,
} from './chat'
import type { FeedEvent } from './feed'

const isProblem = (id: string) => ['two-sum', 'valid-anagram'].includes(id)
const msg = (id: number, user: string, at: string, body = 'hi'): ChatMessage => ({ id, room: 'swamp', user_id: user, body, sticker: null, reply_to: null, deleted: false, created_at: at })

describe('formatting', () => {
  it('splits fenced code blocks', () => {
    expect(splitBlocks('look:\n```py\nx = 1\n```\nnice')).toEqual([
      { kind: 'text', text: 'look:' }, { kind: 'code', lang: 'py', code: 'x = 1' }, { kind: 'text', text: '\nnice' },
    ])
    expect(splitBlocks('plain')).toEqual([{ kind: 'text', text: 'plain' }])
    expect(splitBlocks('```\nunclosed')).toEqual([{ kind: 'code', lang: 'python', code: 'unclosed' }])
  })
  it('finds inline code, mentions, problems, links and bold', () => {
    const parts = splitInline('@Sam try `dict` on https://meetcode.app/problem/two-sum or https://x.io/a. **gg**', isProblem)
    expect(parts).toEqual([
      { kind: 'mention', name: 'sam' }, { kind: 'text', text: ' try ' }, { kind: 'code', text: 'dict' }, { kind: 'text', text: ' on ' },
      { kind: 'problem', id: 'two-sum' }, { kind: 'text', text: ' or ' }, { kind: 'link', href: 'https://x.io/a' }, { kind: 'text', text: '. ' },
      { kind: 'bold', text: 'gg' },
    ])
    expect(splitInline('/problem/nope', isProblem)).toEqual([{ kind: 'text', text: '/problem/nope' }])
  })
  it('lists linked problems once, max 2', () => {
    expect(linkedProblems('see /problem/two-sum and /problem/two-sum and /problem/valid-anagram', isProblem)).toEqual(['two-sum', 'valid-anagram'])
    expect(linkedProblems(null, isProblem)).toEqual([])
  })
  it('highlights python and js', () => {
    const py = highlight('def f(x):  # hi\n    return "a" + 1', 'python')
    expect(py.filter((t) => t.k !== 'plain').map((t) => `${t.k}:${t.s}`)).toEqual(['kw:def', 'fn:f', 'com:# hi', 'kw:return', 'str:"a"', 'num:1'])
    const js = highlight('const n = nums.map(x => x) // ok', 'js')
    expect(js.filter((t) => t.k !== 'plain').map((t) => `${t.k}:${t.s}`)).toEqual(['kw:const', 'fn:map', 'com:// ok'])
    expect(highlight('a b', 'python').map((t) => t.s).join('')).toBe('a b')
  })
  it('detects mentions of me', () => {
    expect(mentions('yo @beast_code!', 'beast_code')).toBe(true)
    expect(mentions('yo @beast_code2', 'beast_code')).toBe(false)
  })
})

describe('commands', () => {
  it('parses a command and its target', () => {
    expect(parseCommand('/hype @Miguel for that DP')).toEqual({ cmd: 'hype', target: 'miguel', rest: 'for that DP' })
    expect(parseCommand('/roll 20')).toEqual({ cmd: 'roll', target: null, rest: '20' })
    expect(parseCommand('hello /hype')).toBeNull()
    expect(suggestCommands('/po').map((c) => c.name)).toEqual(['poll'])
    expect(suggestCommands('/poll x')).toEqual([])
  })
  it('builds and parses polls', () => {
    const body = pollBody('Tonight? | DP | Graphs')
    expect(typeof body).toBe('string')
    expect(parsePoll(body as string)).toEqual({ question: 'Tonight?', options: ['DP', 'Graphs'] })
    expect(pollBody('Only a question | one')).toHaveProperty('error')
    expect(pollBody('q|a|b|c|d|e')).toHaveProperty('error')
    expect(parsePoll('just chatting')).toBeNull()
  })
  it('rolls and flips', () => {
    expect(rollBody('20', () => 0.999)).toBe('🎲 rolled a d20: **20**')
    expect(rollBody('', () => 0)).toBe('🎲 rolled a d6: **1**')
    expect(flipBody(() => 0.1)).toContain('Heads')
  })
})

describe('Chomp', () => {
  const daily = { day: '2026-12-04', problem_id: 'two-sum', title: 'Two Sum', difficulty: 'Easy', modifier: 'no_loops' }
  it('announces the daily at 06:30 Darwin (or now, if earlier)', () => {
    const now = Date.parse('2026-12-04T05:00:00Z')
    const [p] = chompPosts(daily, '2026-12-04T04:00:00Z', now)
    expect(p.kind).toBe('daily')
    expect(p.at).toBe('2026-12-03T21:00:00.000Z')
    expect(p.text).toContain('Two Sum (Easy)')
    expect(p.text).toContain('No Loops')
    expect(chompPosts(daily, null, Date.parse('2026-12-03T20:00:00Z'))[0].at).toBe('2026-12-03T20:00:00.000Z')
  })
  it('pokes when the chat has been quiet for 36h', () => {
    const now = Date.parse('2026-12-04T05:00:00Z')
    expect(chompPosts(null, '2026-12-03T20:00:00Z', now)).toEqual([])
    const [poke] = chompPosts(null, '2026-12-01T00:00:00Z', now)
    expect(poke.kind).toBe('poke')
    expect(poke.at).toBe('2026-12-02T12:00:00.000Z')
    expect(chompPosts(null, null, now)[0].kind).toBe('poke')
  })
})

describe('timeline', () => {
  const now = Date.parse('2026-12-04T12:00:00')
  const ev = (id: number, at: string): FeedEvent => ({ id, type: 'first_blood', actor: 'b', target: null, payload: {}, created_at: at })
  it('merges messages, moments and Chomp with day dividers', () => {
    const items = buildTimeline({
      messages: [msg(1, 'a', '2026-12-03T10:00:00'), msg(2, 'a', '2026-12-03T10:01:00'), msg(3, 'b', '2026-12-04T09:00:00')],
      moments: [ev(9, '2026-12-03T10:00:30'), ev(8, '2026-12-01T00:00:00')],
      now,
    })
    expect(items.map((i) => i.kind)).toEqual(['day', 'msg', 'moment', 'msg', 'day', 'msg'])
    expect(items[0]).toMatchObject({ label: 'Yesterday' })
    expect(items[4]).toMatchObject({ label: 'Today' })
    // the moment broke the run, so message 2 shows its header again
    expect(items[3]).toMatchObject({ grouped: false })
  })
  it('groups quick runs from the same player', () => {
    const items = buildTimeline({ messages: [msg(1, 'a', '2026-12-04T10:00:00'), msg(2, 'a', '2026-12-04T10:01:00'), msg(3, 'a', '2026-12-04T10:05:00')], now })
    expect(items.filter((i) => i.kind === 'msg').map((i) => (i as { grouped: boolean }).grouped)).toEqual([false, true, false])
  })
  it('marks where the unread messages start (not your own)', () => {
    const messages = [msg(1, 'a', '2026-12-04T10:00:00'), msg(2, 'me', '2026-12-04T10:01:00'), msg(3, 'b', '2026-12-04T10:02:00')]
    const items = buildTimeline({ messages, lastSeenId: 1, meId: 'me', now })
    expect(items.map((i) => i.kind)).toEqual(['day', 'msg', 'msg', 'new', 'msg'])
    expect(buildTimeline({ messages, lastSeenId: 3, meId: 'me', now }).some((i) => i.kind === 'new')).toBe(false)
    expect(buildTimeline({ messages, lastSeenId: null, meId: 'me', now }).some((i) => i.kind === 'new')).toBe(false)
  })
})
