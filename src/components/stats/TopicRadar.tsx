import { useState } from 'react'
import type { TopicCov } from '../../lib/stats'
import { ME_COLOR, SERIES } from '../../lib/chartColors'

const CREW = SERIES[0]

/**
 * SPEC §30 🕸️ Topic radar: how much of each NeetCode 150 topic you've done vs the crew's average.
 * The outer dashed ring is the finish line (every problem in that topic). Hover a spoke for the numbers.
 */
export function TopicRadar({ me, crew, crewLabel = 'Crew average' }: { me: TopicCov[]; crew: TopicCov[] | null; crewLabel?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const S = 300, C = S / 2, R = 112
  const n = me.length
  const ang = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2
  const pt = (i: number, v: number) => [C + Math.cos(ang(i)) * R * v, C + Math.sin(ang(i)) * R * v] as const
  const poly = (cov: TopicCov[]) => cov.map((t, i) => pt(i, Math.max(0.02, t.pct)).join(',')).join(' ')
  const h = hover !== null ? { t: me[hover], c: crew?.[hover] } : null
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start">
      <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[300px] shrink-0" role="img" aria-label="Topic radar: share of each NeetCode 150 topic solved">
        {[0.25, 0.5, 0.75].map((r) => <polygon key={r} points={me.map((_, i) => pt(i, r).join(',')).join(' ')} fill="none" stroke="#22332a" strokeWidth={1} />)}
        <polygon points={me.map((_, i) => pt(i, 1).join(',')).join(' ')} fill="none" stroke="#78906f" strokeWidth={1.5} strokeDasharray="4 4" />
        {me.map((_, i) => <line key={i} x1={C} y1={C} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} stroke={hover === i ? '#78906f' : '#22332a'} strokeWidth={1} />)}
        {crew && <polygon points={poly(crew)} fill={CREW} fillOpacity={0.12} stroke={CREW} strokeWidth={2} strokeLinejoin="round" />}
        <polygon points={poly(me)} fill={ME_COLOR} fillOpacity={0.18} stroke={ME_COLOR} strokeWidth={2} strokeLinejoin="round" />
        {me.map((t, i) => {
          const [x, y] = pt(i, 1.13)
          return (
            <g key={t.id} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} className="cursor-default">
              <circle cx={x} cy={y} r={13} fill="transparent" />
              <text x={x} y={y + 5} textAnchor="middle" fontSize={14} opacity={hover === null || hover === i ? 1 : 0.45}>{t.emoji}</text>
            </g>
          )
        })}
      </svg>
      <div className="w-full min-w-0 space-y-2 font-ui text-xs">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-zinc-300">
          <span className="flex items-center gap-1.5"><span className="inline-block h-[3px] w-4 rounded-full" style={{ background: ME_COLOR }} /> You</span>
          {crew && <span className="flex items-center gap-1.5"><span className="inline-block h-[3px] w-4 rounded-full" style={{ background: CREW }} /> {crewLabel}</span>}
          <span className="flex items-center gap-1.5 text-zinc-400"><span className="inline-block w-4 border-t-2 border-dashed border-zinc-500" /> NeetCode 150 finish line</span>
        </div>
        <p className="min-h-[2.5rem] rounded-lg bg-zinc-950/60 px-2 py-1.5 text-zinc-300">
          {h ? <><b className="text-zinc-100">{h.t.emoji} {h.t.name}</b>: you {h.t.done}/{h.t.total}{h.c ? ` · crew avg ${Math.round(h.c.pct * h.t.total * 10) / 10}` : ''}</> : 'Hover an emoji to see a topic. The bigger your shape, the more ground you cover.'}
        </p>
        <details className="text-zinc-400">
          <summary className="cursor-pointer hover:text-zinc-200">Show as a table</summary>
          <table className="mt-1 w-full text-left">
            <thead><tr className="text-zinc-500"><th className="py-0.5 font-normal">Topic</th><th className="font-normal">You</th>{crew && <th className="font-normal">Crew</th>}</tr></thead>
            <tbody>
              {me.map((t, i) => (
                <tr key={t.id} className="text-zinc-200 tabular-nums">
                  <td className="py-0.5">{t.emoji} {t.name}</td><td>{t.done}/{t.total}</td>{crew && <td>{Math.round(crew[i].pct * 100)}%</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
    </div>
  )
}
