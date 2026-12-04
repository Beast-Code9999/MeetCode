import { Link } from 'react-router-dom'
import type { GroupStats } from '../../hooks/useStats'
import { frame, PANEL_DARK } from '../../lib/frame'
import { problemTitle } from '../../lib/problems'
import { Arcade } from '../pixel/kit'

/** SPEC §30 The crew in numbers for the window: big stat tiles (no chart needed). */
export function GroupNumbers({ stats }: { stats: GroupStats }) {
  const solves = stats.users.reduce((s, u) => s + u.solves, 0)
  const mp = stats.users.reduce((s, u) => s + u.mp_gain, 0)
  const active = stats.users.filter((u) => u.solves > 0).length
  const { busiest, popular, feared } = stats.group
  const day = busiest ? new Date(`${busiest.day}T00:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }) : null
  const tiles: [string, string | number, string][] = [
    ['🧩', solves, 'problems squashed'],
    ['💎', `+${mp}`, 'MP earned together'],
    ['🐊', `${active}/${stats.users.length}`, 'critters active'],
  ]
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(([e, v, l]) => (
          <div key={l} className="p-2 text-center" style={frame(PANEL_DARK, 2)}>
            <p className="text-lg" aria-hidden>{e}</p>
            <Arcade className="text-base text-zinc-50 tabular-nums">{v}</Arcade>
            <p className="font-ui text-[11px] text-zinc-400">{l}</p>
          </div>
        ))}
      </div>
      <ul className="space-y-1 font-ui text-sm text-zinc-300">
        {day && <li>📅 Busiest day: <b className="text-zinc-100">{day}</b> ({busiest!.n} solves)</li>}
        {popular && <li>🔥 Crowd favourite: <Link className="font-bold text-amber-300 hover:underline" to={`/problem/${popular.problem}`}>{problemTitle(popular.problem)}</Link> ({popular.n} solvers)</li>}
        {feared && <li>😱 Most feared: <Link className="font-bold text-rose-300 hover:underline" to={`/problem/${feared.problem}`}>{problemTitle(feared.problem)}</Link> ({feared.rate === 0 ? `nobody has passed it first try yet` : `only ${Math.round(feared.rate * 100)}% of first tries pass`}, all time)</li>}
      </ul>
    </div>
  )
}
