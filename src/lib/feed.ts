// Human text for feed_events (SPEC §11.1). The Discord function has its own copy.
import { badgeMeta } from './badges'
import { tierByName } from './ranking'

export interface FeedEvent {
  id: number
  type: string
  actor: string | null
  target: string | null
  payload: Record<string, unknown>
  created_at: string
}

type P = Record<string, string | number | boolean | null | undefined>

export function describeFeed(e: FeedEvent): { emoji: string; text: string; shame?: boolean } {
  const p = e.payload as P
  const a = String(p.actor_name ?? 'Someone')
  const t = String(p.target_name ?? 'someone')
  switch (e.type) {
    case 'rank_up': return { emoji: tierByName(String(p.tier))?.emoji ?? '🎉', text: `${a} ranked up to ${p.tier}!` }
    case 'first_blood': return { emoji: '🩸', text: `${a} drew First Blood on ${p.title}` }
    case 'crown_steal': return { emoji: '👑', text: `${a} stole the crown on ${p.title} from ${t}` }
    case 'duel_result':
      return p.draw ? { emoji: '🤝', text: `${a} and ${t} drew on ${p.title}` }
        : { emoji: '⚔️', text: `${a} beat ${t} in a duel (+${p.mp} MP)${p.wager ? ` · wager: “${p.wager}”` : ''}` }
    case 'bounty_posted': return { emoji: '💰', text: `${a} put a ${p.amount} MP bounty on ${p.title}${p.message ? `: “${p.message}”` : ''}` }
    case 'bounty_claimed': return { emoji: '💰', text: `${a} claimed ${t}'s ${p.amount} MP bounty on ${p.title}` }
    case 'streak_milestone': return { emoji: '🔥', text: `${a} hit a ${p.streak}-day streak!` }
    case 'badge': { const b = badgeMeta(String(p.badge)); return { emoji: b.emoji, text: `${a} earned ${b.name}` } }
    case 'season_closed': return { emoji: '🏁', text: `Week ${p.week} closed — ${(e.payload.podium as { username: string }[] | undefined)?.[0]?.username ?? 'nobody'} is Champion 🏆${p.debugger ? ` · 🪲 ${p.debugger} is Professional Debugger` : ''}` }
    case 'shame':
      return p.kind === 'timeout'
        ? { emoji: '🐢', text: `${a}'s solution took the scenic route on ${p.title} (timed out)`, shame: true }
        : { emoji: '💀', text: `${a} is in a fight with ${p.title} and losing (${p.count} WA)`, shame: true }
    case 'quest_complete': return { emoji: String(p.emoji ?? '🗺️'), text: `${a} conquered ${p.quest}!` }
    case 'rival_overtake': return { emoji: '😤', text: `${a} just overtook their rival ${t}` }
    case 'prestige': return { emoji: '⭐', text: `${a} prestiged! Now ⭐×${p.prestige}` }
    case 'group_goal': return { emoji: '🤝', text: `Group goal smashed: ${p.progress}/${p.target} — +30 MP for ${p.players} players` }
    case 'clean_coder': return { emoji: '🧼', text: `${a} wrote the most-🔥'd solution of the week (${p.title})` }
    case 'arena_scheduled': return { emoji: '🏟️', text: `${a} scheduled a Battle Royale` }
    case 'battle_royale_result': {
      const w = (e.payload.winners as string[] | undefined) ?? []
      return { emoji: '🏟️', text: `Battle Royale: ${w.join(', ') || 'nobody'} split the ${p.pot} MP pot` }
    }
    default: return { emoji: '📣', text: `${a} did something (${e.type})` }
  }
}

export const FEED_REACTIONS = ['🔥', '🤡', '🧠', '💀', '😂'] as const
export const SOLUTION_REACTIONS = ['🔥', '🧠', '🤡', '😈'] as const

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}
