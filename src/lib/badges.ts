// SPEC §18 badge catalogue (evaluated server-side in evaluate_badges()).
import { QUESTS } from './problems'

export interface BadgeMeta {
  emoji: string
  name: string
  description: string
}

export const BADGES: Record<string, BadgeMeta> = {
  first_blood: { emoji: '🩸', name: 'First Blood', description: 'Drew first blood on a problem' },
  vampire: { emoji: '🧛', name: 'Vampire', description: '10 first bloods' },
  night_owl: { emoji: '🦉', name: 'Night Owl', description: 'Solved something between midnight and 4am' },
  early_bird: { emoji: '🐓', name: 'Early Bird', description: 'Solved something between 5 and 7am' },
  polyglot: { emoji: '🌐', name: 'Polyglot', description: 'Solved the same problem in Python and JS' },
  comeback_kid: { emoji: '💪', name: 'Comeback Kid', description: 'Won a duel while 200+ MP behind' },
  perfectionist: { emoji: '✨', name: 'Perfectionist', description: '10 first-submit solves in a row' },
  gladiator: { emoji: '⚔️', name: 'Gladiator', description: '10 duel wins' },
  undefeated: { emoji: '🗡️', name: 'Undefeated', description: '5 duel wins in a row' },
  bounty_hunter: { emoji: '💰', name: 'Bounty Hunter', description: 'Claimed 5 bounties' },
  high_roller: { emoji: '🎰', name: 'High Roller', description: 'Posted a 200 MP bounty' },
  monarch: { emoji: '👑', name: 'Monarch', description: 'Held 10 crowns at once' },
  on_fire: { emoji: '🔥', name: 'On Fire', description: '7-day streak' },
  inferno: { emoji: '🔥🔥', name: 'Inferno', description: '30-day streak' },
  eternal_flame: { emoji: '🔥🔥🔥', name: 'Eternal Flame', description: '100-day streak' },
  last_one_standing: { emoji: '🏟️', name: 'Last One Standing', description: 'Won a Battle Royale solo' },
  clean_coder: { emoji: '🧼', name: 'Clean Coder', description: "Most-🔥'd solution of the week" },
  explorer: { emoji: '🗺️', name: 'Explorer', description: 'Completed 3 quests' },
  completionist: { emoji: '🎖️', name: 'Completionist', description: 'Solved every problem on the site' },
}
for (const q of QUESTS) {
  BADGES[`quest:${q.id}`] = { emoji: q.emoji, name: q.name, description: `Conquered ${q.name}` }
}

export const badgeMeta = (key: string): BadgeMeta => BADGES[key] ?? { emoji: '🏅', name: key, description: '' }
