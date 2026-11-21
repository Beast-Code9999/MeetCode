// Supabase Edge Function (Deno): posts queued feed events to a Discord webhook (SPEC §11.6).
// Invoked once a minute by pg_cron (see supabase/cron.sql); can also be called by hand to test.
// Secrets: DISCORD_WEBHOOK_URL (required), APP_URL (optional, for links back to the app).
import { createClient } from 'jsr:@supabase/supabase-js@2'

interface QueuedEvent {
  queue_id: number
  type: string
  payload: Record<string, unknown>
  created_at: string
  actor_mp: number | null
}

const TIERS: [number, string, string, number][] = [
  [2400, 'MeetCode Legend', '👑', 0xf43f5e],
  [2000, '10x Engineer', '🚀', 0x0ea5e9],
  [1700, 'Algorithm Wizard', '🧙', 0x8b5cf6],
  [1450, 'Bug Hunter', '🐛', 0x84cc16],
  [1250, 'Code Monkey', '🐒', 0xf59e0b],
  [1100, 'Junior Dev', '🐣', 0xfacc15],
  [0, 'Hatchling', '🥚', 0xa8a29e],
]
const tierFor = (mp: number) => TIERS.find(([min]) => mp >= min)!

function describe(e: QueuedEvent): { emoji: string; text: string } {
  const p = e.payload as Record<string, string | number | null | undefined>
  const a = `**${p.actor_name ?? 'Someone'}**`
  const t = `**${p.target_name ?? 'someone'}**`
  switch (e.type) {
    case 'rank_up': return { emoji: '🎉', text: `${a} ranked up to **${p.tier}**!` }
    case 'first_blood': return { emoji: '🩸', text: `${a} drew First Blood on **${p.title}**` }
    case 'crown_steal': return { emoji: '👑', text: `${a} stole the crown on **${p.title}** from ${t}` }
    case 'duel_result':
      return p.draw ? { emoji: '🤝', text: `${a} and ${t} fought to a draw on **${p.title}**` }
        : { emoji: '⚔️', text: `${a} beat ${t} in a duel on **${p.title}** (+${p.mp} MP)${p.wager ? ` — wager: “${p.wager}”` : ''}` }
    case 'bounty_posted': return { emoji: '💰', text: `${a} posted a **${p.amount} MP** bounty on **${p.title}**${p.message ? `: “${p.message}”` : ''}` }
    case 'bounty_claimed': return { emoji: '💰', text: `${a} claimed ${t}'s **${p.amount} MP** bounty on **${p.title}**` }
    case 'streak_milestone': return { emoji: '🔥', text: `${a} hit a **${p.streak}-day streak**!` }
    case 'season_closed': {
      const podium = (e.payload.podium as { place: number; username: string; mp: number }[] | undefined) ?? []
      const medals = ['🏆', '🥈', '🥉']
      const lines = podium.map((r) => `${medals[r.place - 1]} **${r.username}** +${r.mp} MP`).join('\n')
      return { emoji: '🏁', text: `**Week ${p.week} is over!**\n${lines || 'Nobody scored — touch grass week.'}${p.debugger ? `\n🪲 Professional Debugger: **${p.debugger}**` : ''}` }
    }
    case 'battle_royale_result': {
      const w = (e.payload.winners as string[] | undefined) ?? []
      return { emoji: '🏟️', text: `Battle Royale over! ${w.map((x) => `**${x}**`).join(', ')} split the **${p.pot} MP** pot` }
    }
    default: return { emoji: '📣', text: `${a}: ${e.type}` }
  }
}

Deno.serve(async () => {
  const hook = Deno.env.get('DISCORD_WEBHOOK_URL')
  if (!hook) return new Response('DISCORD_WEBHOOK_URL not set', { status: 500 })
  const app = Deno.env.get('APP_URL') ?? ''
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data, error } = await sb.rpc('claim_discord_batch')
  if (error) return new Response(error.message, { status: 500 })
  const events = (data ?? []) as QueuedEvent[]
  if (events.length === 0) return new Response('nothing to send')

  let body: Record<string, unknown>
  if (events.length > 5) {
    // Rate-limit: batch everything into a single embed.
    body = {
      username: 'MeetCode',
      embeds: [{
        title: `📣 ${events.length} things just happened on MeetCode`,
        description: events.map((e) => { const d = describe(e); return `${d.emoji} ${d.text}` }).join('\n').slice(0, 4000),
        color: 0xfbbf24,
        url: app || undefined,
      }],
    }
  } else {
    body = {
      username: 'MeetCode',
      embeds: events.map((e) => {
        const d = describe(e)
        const [, tierName, tierEmoji, color] = tierFor(e.actor_mp ?? 1000)
        return {
          description: `${d.emoji} ${d.text}`,
          color,
          url: app || undefined,
          footer: e.actor_mp != null ? { text: `${tierEmoji} ${tierName} · ${e.actor_mp} MP` } : undefined,
          timestamp: e.created_at,
        }
      }),
    }
  }

  const res = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) return new Response(`Discord error ${res.status}: ${await res.text()}`, { status: 502 })
  await sb.rpc('mark_discord_sent', { p_ids: events.map((e) => e.queue_id) })
  return new Response(`sent ${events.length}`)
})
