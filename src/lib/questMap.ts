// SPEC §28 Quest worlds: state of the map from the set of problems a player has solved.
// A world opens when every world it builds on (the roadmap's arrows) is cleared; inside a world, levels open
// one after another and the boss opens once every level is cleared.
import { getProblem, QUESTS, type Problem, type Quest } from './problems'
import { TOPIC } from './roadmap'

export interface LevelState {
  id: string
  problem: Problem
  index: number
  boss: boolean
  solved: boolean
  open: boolean
}

export interface WorldState {
  quest: Quest
  index: number
  unlocked: boolean
  cleared: boolean
  levels: LevelState[]
  bonus: { id: string; problem: Problem; solved: boolean }[]
  done: number
  total: number
  /** names of the worlds that must be cleared first */
  needs: string[]
}

const worldOfTopic = (topic: string) => QUESTS.find((q) => q.topic === topic)

export function worldStates(solved: Set<string>): WorldState[] {
  const cleared = new Set(QUESTS.filter((q) => [...q.problemIds, q.bossId].every((id) => solved.has(id))).map((q) => q.id))
  return QUESTS.map((quest, index) => {
    const prereq = (TOPIC.get(quest.topic)?.after ?? []).map(worldOfTopic).filter((q): q is Quest => !!q)
    const unlocked = prereq.every((q) => cleared.has(q.id))
    const ids = [...quest.problemIds, quest.bossId]
    const levels: LevelState[] = ids.map((id, i) => {
      const boss = id === quest.bossId
      const isSolved = solved.has(id)
      const open = unlocked && (isSolved || (boss ? quest.problemIds.every((x) => solved.has(x)) : i === 0 || solved.has(ids[i - 1])))
      return { id, problem: getProblem(id)!, index: i, boss, solved: isSolved, open }
    })
    return {
      quest, index, unlocked, cleared: cleared.has(quest.id), levels,
      bonus: quest.bonusIds.map((id) => ({ id, problem: getProblem(id)!, solved: solved.has(id) })),
      done: levels.filter((l) => l.solved).length, total: levels.length,
      needs: prereq.filter((q) => !cleared.has(q.id)).map((q) => q.name),
    }
  })
}

/** The world to show first: the first open, unfinished one (or the last world once everything is done). */
export function currentWorld(states: WorldState[]): WorldState {
  return states.find((w) => w.unlocked && !w.cleared) ?? states.find((w) => !w.cleared) ?? states[states.length - 1]
}

/** Where the player stands: the first open, unsolved level (else the last one they cleared). */
export function currentLevel(world: WorldState): LevelState | undefined {
  return world.levels.find((l) => l.open && !l.solved) ?? [...world.levels].reverse().find((l) => l.solved) ?? world.levels[0]
}

/** All quest levels in map order (world by world), for "what changed since last time". */
export const QUEST_LEVEL_IDS: string[] = QUESTS.flatMap((q) => [...q.problemIds, q.bossId])

/** Levels cleared since the player last saw the map, in map order. */
export function newlyCleared(seen: Set<string>, solved: Set<string>): string[] {
  return QUEST_LEVEL_IDS.filter((id) => solved.has(id) && !seen.has(id))
}

export function worldOf(levelId: string): Quest | undefined {
  return QUESTS.find((q) => q.problemIds.includes(levelId) || q.bossId === levelId)
}
