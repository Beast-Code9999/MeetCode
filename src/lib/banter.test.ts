import { describe, expect, it } from 'vitest'
import { banterLines, daysBetween, darwinDate, topLines, type BanterCtx } from './banter'

const base: BanterCtx = {
  name: 'beast_code', hour: 14, weekday: 3, weather: 'clear', season: 'wet',
  mp: 1000, streak: 0, bestStreak: 0, freezes: 0, coins: 0, prestige: 0, solved: 5, weekMp: 0, idleDays: 1,
  isGuest: false, rank: 2, total: 3,
}
const ctx = (o: Partial<BanterCtx>): BanterCtx => ({ ...base, ...o })
const best = (o: Partial<BanterCtx>) => topLines(ctx(o)).best.join(' | ')
const all = (o: Partial<BanterCtx>) => banterLines(ctx(o)).map((l) => l.text).join(' | ')

describe("Chomp's banter", () => {
  it('warns about a streak at risk in the evening, but not once you solved today', () => {
    expect(best({ streak: 12, bestStreak: 20, idleDays: 1, hour: 20 })).toMatch(/12-day streak dies at midnight|12 days of streak/)
    expect(all({ streak: 12, bestStreak: 20, idleDays: 0, hour: 20 })).not.toMatch(/dies at midnight|nothing chomped today/)
  })
  it('mentions freezes accurately', () => {
    expect(all({ streak: 4, idleDays: 1, hour: 21, freezes: 2 })).toMatch(/2 streak freezes/)
    expect(all({ streak: 4, idleDays: 1, hour: 21, freezes: 0 })).toMatch(/No freezes left/)
  })
  it('celebrates hot streaks and personal bests', () => {
    expect(best({ streak: 9, bestStreak: 9, idleDays: 0 })).toMatch(/9/)
    expect(all({ streak: 9, bestStreak: 9, idleDays: 0 })).toMatch(/personal best streak/)
    expect(all({ streak: 40, bestStreak: 40, idleDays: 0 })).toMatch(/postcode|Scientists/)
  })
  it('names the player you can overtake, with the real gap', () => {
    expect(best({ mp: 1185, above: { username: 'kev', mp: 1200 } })).toMatch(/kev/)
    expect(best({ mp: 1185, above: { username: 'kev', mp: 1200 } })).toMatch(/15/)
  })
  it('the leader hears footsteps', () => {
    expect(best({ rank: 1, mp: 1300, below: { username: 'sarah', mp: 1290 } })).toMatch(/sarah is 10 MP behind/)
  })
  it('is honest about last place, new players and long breaks', () => {
    expect(best({ rank: 3, total: 3 })).toMatch(/Last place|Bottom of the board/)
    expect(best({ solved: 0, idleDays: null })).toMatch(/First time|Fresh egg/)
    expect(best({ idleDays: 20 })).toMatch(/20 days/)
  })
  it('spots an evolution coming up', () => {
    expect(best({ mp: 1080 })).toMatch(/20 MP from .*Junior Dev|20 MP to Junior Dev/)
  })
  it('keeps score with your rival', () => {
    expect(all({ mp: 1000, rival: { username: 'tom', mp: 1050 } })).toMatch(/tom is 50 MP ahead|beating you by 50/)
    expect(all({ mp: 1100, rival: { username: 'tom', mp: 1050 } })).toMatch(/50 MP ahead of your rival tom/)
  })
  it('knows the daily, the weather and the hour', () => {
    expect(all({ daily: { title: 'Two Sum', difficulty: 'Easy', solved: false } })).toMatch(/an Easy: "Two Sum"/)
    expect(all({ daily: { title: 'Two Sum', difficulty: 'Easy', solved: true } })).not.toMatch(/sitting there unsolved/)
    expect(all({ weather: 'storm' })).toMatch(/Storm|Thunder|Lightning/)
    expect(all({ hour: 1 })).toMatch(/basically morning/)
  })
  it('never claims a streak you do not have', () => {
    for (const streak of [0, 1, 2]) expect(all({ streak, bestStreak: streak, idleDays: 1, hour: 21 })).not.toMatch(/\d+-day streak!|days on fire|lifestyle/)
    expect(all({ streak: 0, idleDays: 1, hour: 21 })).not.toMatch(/dies at midnight/)
  })
  it('always has something to say, and every line fits in the bubble', () => {
    const scenarios: Partial<BanterCtx>[] = [{}, { streak: 30, bestStreak: 30, idleDays: 0 }, { rank: 1, below: { username: 'a_very_long_name_xx', mp: 999 } }, { isGuest: true, coins: 400 }, { weather: 'rainbow', season: 'dry', hour: 6 }]
    for (const s of scenarios) {
      const t = topLines(ctx(s))
      expect(t.best.length).toBeGreaterThan(0)
      for (const l of banterLines(ctx(s))) expect(l.text.length).toBeLessThanOrEqual(115)
    }
  })
  it('a brand-new player at the starting 1000 MP gets welcomed, not a tie or last-place jab', () => {
    const t = best({ solved: 0, idleDays: null, mp: 1000, rank: 3, total: 3, above: { username: 'kev', mp: 1000 } })
    expect(t).toMatch(/First time|Fresh egg/)
    expect(all({ solved: 0, idleDays: null, mp: 1000, rank: 3, total: 3, above: { username: 'kev', mp: 1000 } })).not.toMatch(/dead level|Last place|Bottom of the board/)
  })
  it('never says someone is "0 MP ahead" or "0 MP behind"', () => {
    for (const solved of [0, 4]) for (const mp of [1000, 1240]) {
      expect(all({ solved, mp, above: { username: 'kev', mp } })).not.toMatch(/\b0 MP/)
      expect(all({ solved, mp, rank: 1, below: { username: 'kev', mp } })).not.toMatch(/\b0 MP/)
    }
    expect(all({ solved: 4, mp: 1240, rank: 1, below: { username: 'kev', mp: 1240 } })).toMatch(/tied for first with kev/)
  })
  it('works out Darwin dates', () => {
    expect(darwinDate(new Date('2026-12-01T15:00:00Z'))).toBe('2026-12-02') // 00:30 in Darwin
    expect(daysBetween('2026-11-28', '2026-12-02')).toBe(4)
  })
})
