import { describe, expect, it } from 'vitest'
import { bugGrids, bugName, bugPalette } from './bugs'
import { QUESTS } from './problems'
import { CORE } from './roadmap'
import { currentLevel, currentWorld, newlyCleared, QUEST_LEVEL_IDS, worldStates } from './questMap'

const all = (ids: string[]) => new Set(ids)
const worldIds = (id: string) => {
  const q = QUESTS.find((x) => x.id === id)!
  return [...q.problemIds, q.bossId]
}

describe('quest worlds (§28)', () => {
  it('are the 18 roadmap topics, covering the NeetCode 150 exactly once', () => {
    expect(QUESTS).toHaveLength(18)
    expect(new Set(QUEST_LEVEL_IDS)).toEqual(new Set(CORE.map((p) => p.id)))
    expect(QUEST_LEVEL_IDS).toHaveLength(150)
  })
  it('each boss is the hardest problem in its world', () => {
    const rank = { Easy: 0, Medium: 1, Hard: 2 }
    for (const w of worldStates(new Set())) {
      const boss = w.levels.find((l) => l.boss)!
      expect(Math.max(...w.levels.map((l) => rank[l.problem.difficulty])), w.quest.id).toBe(rank[boss.problem.difficulty])
      expect(w.levels[w.levels.length - 1].boss).toBe(true)
    }
  })
  it('starts with only Hash Harbour open, and only its first level', () => {
    const s = worldStates(new Set())
    expect(s.filter((w) => w.unlocked).map((w) => w.quest.id)).toEqual(['hash-harbour'])
    expect(s[0].levels.filter((l) => l.open).map((l) => l.index)).toEqual([0])
    expect(currentWorld(s).quest.id).toBe('hash-harbour')
  })
  it('opens levels one at a time, and the boss last', () => {
    const ids = worldIds('hash-harbour')
    const s = worldStates(all(ids.slice(0, 3)))
    expect(s[0].levels.filter((l) => l.open).length).toBe(4)
    expect(currentLevel(s[0])?.index).toBe(3)
    expect(s[0].levels.find((l) => l.boss)!.open).toBe(false)
    expect(worldStates(all(ids.slice(0, -1)))[0].levels.find((l) => l.boss)!.open).toBe(true)
  })
  it('beating a boss opens the worlds that build on it (branching like the roadmap)', () => {
    const s = worldStates(all(worldIds('hash-harbour')))
    expect(s.find((w) => w.quest.id === 'hash-harbour')!.cleared).toBe(true)
    expect(s.filter((w) => w.unlocked && !w.cleared).map((w) => w.quest.id).sort()).toEqual(['stack-swamp', 'twin-rivers'])
    expect(s.find((w) => w.quest.id === 'tree-temple')!.needs).toEqual(expect.arrayContaining(['Binary Billabong', 'Linked List Lagoon']))
  })
  it('remembers what you have already seen, so only new kills are celebrated', () => {
    const ids = worldIds('hash-harbour')
    expect(newlyCleared(all(ids.slice(0, 2)), all(ids.slice(0, 4)))).toEqual(ids.slice(2, 4))
    expect(newlyCleared(all(ids), all(ids))).toEqual([])
  })
})

describe('side quests (§28.4)', () => {
  it('every world has 4 side quests about its own problems, with real rewards', () => {
    const ids = new Set<string>()
    for (const q of QUESTS) {
      expect(q.sideQuests, q.id).toHaveLength(4)
      const own = new Set([...q.problemIds, q.bossId, ...q.bonusIds])
      for (const sq of q.sideQuests) {
        expect(ids.has(sq.id)).toBe(false)
        ids.add(sq.id)
        expect(sq.problemIds.every((id) => own.has(id)), sq.id).toBe(true)
        expect(sq.need).toBeLessThanOrEqual(sq.problemIds.length)
        expect(sq.coins).toBeGreaterThan(0)
        expect(sq.xp).toBeGreaterThan(0)
      }
    }
  })
})

describe('bugs (§28)', () => {
  it('every level has a stable, well-formed Bug and every boss a bigger one', () => {
    for (const id of QUEST_LEVEL_IDS) {
      const [a, b] = bugGrids(id)
      expect(a.every((r) => r.length === a[0].length) && b.every((r) => r.length === b[0].length)).toBe(true)
      expect(bugGrids(id)[0]).toBe(a) // cached + deterministic
      expect(bugName(id)).toMatch(/\w/)
    }
    for (const q of QUESTS) {
      const [boss] = bugGrids(q.bossId, true)
      expect(boss.length).toBeGreaterThan(bugGrids(q.problemIds[0])[0].length)
      expect(boss.every((r) => r.length === boss[0].length)).toBe(true)
      expect(Object.keys(bugPalette(q.id, true))).toContain('C')
    }
  })
})
