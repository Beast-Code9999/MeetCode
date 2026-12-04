import { useMemo, useRef, useState } from 'react'
import { ME_COLOR, SERIES } from '../../lib/chartColors'
import { mpAt, raceSeries, type MpEvent, type Pt, type Racer } from '../../lib/stats'

const OTHER = '#536a53'
const SURFACE = '#15231c'

interface Line { id: string; name: string; color: string; me: boolean; pts: Pt[]; labelled: boolean }

/**
 * SPEC §30 📈 The rating race: everyone's MP as step lines over the window. You plus the four nearest players are
 * coloured and labelled; everyone else is a quiet grey line. Crosshair tooltip on hover, table view below.
 */
export function RaceChart({ racers, events, since, now, meId, order }: { racers: Racer[]; events: MpEvent[]; since: number; now: number; meId?: string; order: string[] }) {
  const ref = useRef<SVGSVGElement>(null)
  const [hoverT, setHoverT] = useState<number | null>(null)
  const [focus, setFocus] = useState<string | null>(null)

  const lines = useMemo<Line[]>(() => {
    const series = raceSeries(racers, events, since, now)
    const board = [...racers].sort((a, b) => b.mp - a.mp)
    const myIdx = board.findIndex((r) => r.id === meId)
    // colour the players nearest to you (or the top 4 when you're not racing)
    const near = myIdx < 0 ? board.slice(0, 4) : [...board].filter((r) => r.id !== meId).sort((a, b) => Math.abs(a.mp - board[myIdx].mp) - Math.abs(b.mp - board[myIdx].mp)).slice(0, 4)
    // colour follows the player (stable join order), never their rank
    const coloured = near.map((r) => r.id).sort((a, b) => order.indexOf(a) - order.indexOf(b))
    return board.map((r) => {
      const me = r.id === meId
      const ci = coloured.indexOf(r.id)
      return { id: r.id, name: me ? 'You' : r.username, me, color: me ? ME_COLOR : ci >= 0 ? SERIES[ci] : OTHER, pts: series.get(r.id)!, labelled: me || ci >= 0 }
    })
  }, [racers, events, since, now, meId, order])

  const W = 720, H = 260, P = { l: 46, r: 92, t: 14, b: 26 }
  const all = lines.flatMap((l) => l.pts.map((p) => p.mp))
  const lo = Math.min(...all), hi = Math.max(...all)
  // round, readable gridlines (…, 1500, 2000, …) that always contain every line
  const step = [25, 50, 100, 250, 500, 1000].find((s) => (hi - lo) / s <= 4) ?? 2500
  const y0 = Math.max(0, Math.floor((lo - 1) / step) * step), y1 = Math.ceil((hi + 1) / step) * step
  const x = (t: number) => P.l + ((t - since) / Math.max(1, now - since)) * (W - P.l - P.r)
  const y = (v: number) => P.t + (1 - (v - y0) / Math.max(1, y1 - y0)) * (H - P.t - P.b)
  const path = (pts: Pt[]) => pts.map((p, i) => (i === 0 ? `M${x(p.t).toFixed(1)},${y(p.mp).toFixed(1)}` : `H${x(p.t).toFixed(1)}V${y(p.mp).toFixed(1)}`)).join('')
  const ticks = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step)
  const short = now - since < 2 * 86400_000
  const fmt = (t: number) => (short ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }))

  // direct labels at the right edge, nudged apart so they never overlap
  const labels = useMemo(() => {
    const ls = lines.filter((l) => l.labelled).map((l) => ({ l, y: y(l.pts[l.pts.length - 1].mp) })).sort((a, b) => a.y - b.y)
    for (let i = 1; i < ls.length; i++) if (ls[i].y - ls[i - 1].y < 13) ls[i].y = ls[i - 1].y + 13
    return ls
  }, [lines, y0, y1]) // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const px = ((e.clientX - r.left) / r.width) * W
    const t = since + ((px - P.l) / (W - P.l - P.r)) * (now - since)
    setHoverT(Math.max(since, Math.min(now, t)))
  }
  const hover = hoverT === null ? null : lines.filter((l) => l.labelled || l.id === focus).map((l) => ({ l, mp: mpAt(l.pts, hoverT) })).sort((a, b) => b.mp - a.mp)
  const drawOrder = [...lines].sort((a, b) => Number(a.labelled) - Number(b.labelled) || Number(a.me) - Number(b.me) || Number(a.id === focus) - Number(b.id === focus))

  if (racers.length < 2) return <p className="p-6 text-center font-ui text-sm text-zinc-400">The race starts when a mate joins. Invite one! 🐊</p>

  return (
    <div>
      {/* legend: always there for 2+ players, so colour is never the only cue */}
      <div className="mb-1.5 flex flex-wrap gap-x-3 gap-y-1 font-ui text-xs text-zinc-300" role="list" aria-label="Legend">
        {lines.filter((l) => l.labelled).map((l) => (
          <button key={l.id} role="listitem" onMouseEnter={() => setFocus(l.id)} onMouseLeave={() => setFocus(null)} className="flex items-center gap-1.5">
            <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: l.color }} />
            <span className={l.me ? 'font-bold text-zinc-100' : ''}>{l.name}</span>
          </button>
        ))}
        {lines.some((l) => !l.labelled) && <span className="flex items-center gap-1.5 text-zinc-400"><span className="inline-block h-[2px] w-4" style={{ background: OTHER }} /> everyone else</span>}
      </div>
      <div className="relative">
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none" onPointerMove={onMove} onPointerLeave={() => setHoverT(null)} role="img"
          aria-label={`MP race: ${lines.map((l) => `${l.name} ${l.pts[l.pts.length - 1].mp}`).join(', ')}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="#22332a" strokeWidth={1} />
              <text x={P.l - 6} y={y(v) + 4} textAnchor="end" fill="#78906f" fontSize={10}>{v}</text>
            </g>
          ))}
          {drawOrder.map((l) => (
            <path key={l.id} d={path(l.pts)} fill="none" stroke={l.color} strokeWidth={l.labelled || l.id === focus ? 2 : 1.5} strokeOpacity={focus && focus !== l.id ? 0.25 : l.labelled ? 1 : 0.6} strokeLinejoin="round" />
          ))}
          {labels.map(({ l, y: ly }) => (
            <g key={l.id}>
              <circle cx={x(now)} cy={y(l.pts[l.pts.length - 1].mp)} r={4} fill={l.color} stroke={SURFACE} strokeWidth={2} />
              <text x={W - P.r + 8} y={ly + 4} fill={l.me ? '#f4f9ef' : '#cfdec6'} fontSize={11} fontWeight={l.me ? 800 : 600}>{l.name.length > 11 ? l.name.slice(0, 10) + '…' : l.name}</text>
            </g>
          ))}
          {hover && hoverT !== null && (
            <g>
              <line x1={x(hoverT)} x2={x(hoverT)} y1={P.t} y2={H - P.b} stroke="#78906f" strokeWidth={1} strokeDasharray="3 3" />
              {hover.map(({ l, mp }) => <circle key={l.id} cx={x(hoverT)} cy={y(mp)} r={4} fill={l.color} stroke={SURFACE} strokeWidth={2} />)}
            </g>
          )}
          <text x={P.l} y={H - 7} fill="#78906f" fontSize={10}>{fmt(since)}</text>
          <text x={(P.l + W - P.r) / 2} y={H - 7} textAnchor="middle" fill="#78906f" fontSize={10}>{fmt((since + now) / 2)}</text>
          <text x={W - P.r} y={H - 7} textAnchor="end" fill="#78906f" fontSize={10}>now</text>
        </svg>
        {hover && hoverT !== null && (
          <div className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-ui text-xs shadow-lg"
            style={{ left: `${(x(hoverT) / W) * 100}%`, transform: `translateX(${x(hoverT) > W / 2 ? '-108%' : '8%'})` }}>
            <p className="mb-1 text-zinc-400">{new Date(hoverT).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
            {hover.map(({ l, mp }) => (
              <p key={l.id} className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: l.color }} />
                <span className={`flex-1 ${l.me ? 'font-bold text-zinc-100' : 'text-zinc-300'}`}>{l.name}</span>
                <span className="font-bold text-zinc-100 tabular-nums">{mp}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-1 font-ui text-xs text-zinc-400">
        <summary className="cursor-pointer hover:text-zinc-200">Show as a table</summary>
        <table className="mt-1 w-full text-left">
          <thead><tr className="text-zinc-500"><th className="py-0.5 font-normal">Player</th><th className="font-normal">Start</th><th className="font-normal">Now</th><th className="font-normal">Change</th></tr></thead>
          <tbody>
            {lines.map((l) => {
              const a = l.pts[0].mp, b = l.pts[l.pts.length - 1].mp
              return (
                <tr key={l.id} className="text-zinc-200 tabular-nums">
                  <td className="py-0.5">{l.name}</td><td>{a}</td><td>{b}</td>
                  <td className={b > a ? 'text-croc-300' : b < a ? 'text-rose-300' : 'text-zinc-500'}>{b > a ? '+' : ''}{b - a}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </details>
    </div>
  )
}
