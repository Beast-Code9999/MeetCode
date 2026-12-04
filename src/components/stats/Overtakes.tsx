import { timeAgo } from '../../lib/feed'
import type { Gap, Overtake } from '../../lib/stats'
import type { LeaderRow } from '../../lib/types'

/** SPEC §30 The overtake ticker + how far you are from the next spot. */
export function Overtakes({ list, byId, meId, gap, now }: { list: Overtake[]; byId: Map<string, LeaderRow>; meId?: string; gap: Gap | null; now: number }) {
  const name = (id: string) => (id === meId ? 'You' : (byId.get(id)?.username ?? 'someone'))
  return (
    <div className="space-y-2">
      {gap && (
        <p className="rounded-xl bg-zinc-950/60 px-3 py-2 font-ui text-sm text-zinc-200">
          🎯 {gap.gap === 0 ? <>You're dead level with <b className="text-zinc-50">{gap.target.username}</b>: {gap.hint}.</> : <>You're <b className="text-amber-300">{gap.gap} MP</b> behind <b className="text-zinc-50">{gap.target.username}</b>: {gap.hint}.</>}
        </p>
      )}
      {list.length === 0 ? (
        <p className="font-ui text-sm text-zinc-400">No overtakes in this window. The race is wide open. 🐊</p>
      ) : (
        <ul className="space-y-1" aria-label="Overtakes">
          {list.slice(0, 6).map((o) => {
            const mine = o.who === meId
            const victim = o.passed === meId
            return (
              <li key={`${o.t}-${o.who}-${o.passed}`} className={`flex items-center gap-2 rounded-lg px-2 py-1 font-ui text-sm ${mine ? 'bg-croc-900/60' : victim ? 'bg-rose-950/50' : ''}`}>
                <span aria-hidden>{mine ? '🚀' : victim ? '😤' : '🏃'}</span>
                <span className="min-w-0 flex-1 truncate text-zinc-200">
                  <b className="text-zinc-50">{name(o.who)}</b> passed <b className="text-zinc-50">{victim ? 'you' : name(o.passed)}</b>
                  <span className="text-zinc-400"> → #{o.rank}</span>
                </span>
                <span className="shrink-0 text-xs text-zinc-500">{timeAgo(new Date(o.t).toISOString(), now)} ago</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
