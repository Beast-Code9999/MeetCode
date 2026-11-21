import { Link } from 'react-router-dom'
import { MODIFIERS, type ModifierKey } from '../lib/modifiers'
import { DIFFICULTY_STYLE, type DailyProblem } from '../lib/types'
import { formatDuration, useNow } from '../hooks/useNow'
import { darwinDayStart } from '../lib/time'
import { frame } from '../lib/frame'
import { Chip } from './pixel/kit'

export function ModifierBadge({ modifier, big = false }: { modifier: string; big?: boolean }) {
  const m = MODIFIERS[modifier as ModifierKey]
  if (!m) return null
  return (
    <div className={big ? 'p-3' : 'p-2'} style={frame({ edge: '#2d1872', fill: '#2a1a4a', light: '#3a2566', dark: '#21143b' }, 2)}>
      <p className={`font-ui font-bold text-violet-200 ${big ? 'text-lg' : ''}`}>
        🎲 {m.emoji} {m.name}
      </p>
      <p className="text-sm text-zinc-200">{m.rule}</p>
      <p className="mt-0.5 font-ui text-[11px] text-violet-300">Respect it on today's daily → +25% MP</p>
    </div>
  )
}

/** SPEC §19.1 "Today" card: Daily Problem + modifier. */
export function DailyCard({ daily, solved }: { daily: DailyProblem | null; solved: boolean }) {
  const now = useNow(1000)
  const nextDay = darwinDayStart(new Date(now)).getTime() + 86400_000
  if (!daily) return <div className="h-24 animate-pulse bg-zinc-950" />
  return (
    <div className="space-y-2">
      <Link to={`/problem/${daily.problem_id}`} className="block p-3 transition hover:brightness-110" style={frame({ edge: '#6b4507', fill: '#3a2a0e', light: '#4d3812', dark: '#2e210b' }, 2)}>
        <div className="flex items-center justify-between font-ui text-xs">
          <span className="font-bold tracking-wider text-amber-300 uppercase">📅 Daily problem</span>
          <span className="text-zinc-300 tabular-nums">new in {formatDuration(nextDay - now)}</span>
        </div>
        <p className="mt-1 font-ui text-lg font-bold">{daily.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className={`px-1.5 font-ui text-xs ring-1 ${DIFFICULTY_STYLE[daily.difficulty]}`}>{daily.difficulty}</span>
          <Chip tone="mango">+50% MP</Chip>
          <Chip tone="mango">+10 🪙</Chip>
          {solved && <Chip tone="croc">✓ chomped</Chip>}
        </div>
      </Link>
      <ModifierBadge modifier={daily.modifier} />
    </div>
  )
}
