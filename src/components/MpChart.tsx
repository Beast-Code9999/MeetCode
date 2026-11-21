import { useMemo, useRef, useState } from 'react'

interface Point { t: number; mp: number; delta: number; reason: string }

/**
 * MP history (SPEC §19.2): single-series step area. 2px line, recessive grid,
 * crosshair + tooltip on hover, table fallback. Text uses ink tokens, not the series colour.
 */
export function MpChart({ events, start = 1000, since }: { events: { delta: number; reason: string; created_at: string }[]; start?: number; since?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const points = useMemo<Point[]>(() => {
    let mp = start
    // Start at the player's join time (or just before their first event).
    const firstEvent = events.length ? new Date(events[0].created_at).getTime() : 0
    const first = since ? Math.min(new Date(since).getTime(), firstEvent - 1000) : firstEvent - 60_000
    const out: Point[] = [{ t: first, mp, delta: 0, reason: 'start' }]
    for (const e of events) {
      mp = e.reason === 'prestige_reset' ? 1000 : mp + e.delta
      out.push({ t: new Date(e.created_at).getTime(), mp, delta: e.delta, reason: e.reason })
    }
    return out
  }, [events, start, since])

  const W = 640, H = 200, P = { l: 44, r: 12, t: 12, b: 24 }
  const t0 = points[0].t, t1 = Math.max(points[points.length - 1].t, t0 + 1)
  const lo = Math.min(...points.map((p) => p.mp)), hi = Math.max(...points.map((p) => p.mp))
  const pad = Math.max(20, (hi - lo) * 0.1)
  const y0 = Math.max(0, lo - pad), y1 = hi + pad
  const x = (t: number) => P.l + ((t - t0) / (t1 - t0)) * (W - P.l - P.r)
  const y = (v: number) => P.t + (1 - (v - y0) / (y1 - y0)) * (H - P.t - P.b)
  const line = points.map((p, i) => (i === 0 ? `M${x(p.t)},${y(p.mp)}` : `H${x(p.t)}V${y(p.mp)}`)).join('')
  const area = `${line}H${x(t1)}V${y(y0)}H${x(t0)}Z`
  const ticks = [y0, (y0 + y1) / 2, y1].map(Math.round)
  const short = t1 - t0 < 2 * 86400_000
  const fmt = (t: number) => (short ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date(t).toLocaleDateString())

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const px = ((e.clientX - r.left) / r.width) * W
    let best = 0
    points.forEach((p, i) => { if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i })
    setHover(best)
  }
  const hp = hover !== null ? points[hover] : null

  if (events.length === 0) return <p className="p-6 text-center text-sm text-zinc-500">No MP history yet.</p>

  return (
    <div>
      <div className="relative">
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="MP over time">
          {ticks.map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="currentColor" className="text-zinc-800" strokeWidth={1} />
              <text x={P.l - 6} y={y(v) + 4} textAnchor="end" className="fill-zinc-500 text-[10px]">{v}</text>
            </g>
          ))}
          <path d={area} className="fill-amber-400/10" />
          <path d={line} fill="none" className="stroke-amber-400" strokeWidth={2} strokeLinejoin="round" />
          {hp && (
            <g>
              <line x1={x(hp.t)} x2={x(hp.t)} y1={P.t} y2={H - P.b} className="stroke-zinc-500" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={x(hp.t)} cy={y(hp.mp)} r={4} className="fill-amber-400 stroke-zinc-900" strokeWidth={2} />
            </g>
          )}
          <text x={P.l} y={H - 6} className="fill-zinc-500 text-[10px]">{fmt(t0)}</text>
          <text x={W - P.r} y={H - 6} textAnchor="end" className="fill-zinc-500 text-[10px]">{fmt(t1)}</text>
        </svg>
        {hp && (
          <div className="pointer-events-none absolute top-0 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs shadow-lg"
            style={{ left: `${(x(hp.t) / W) * 100}%`, transform: `translateX(${x(hp.t) > W / 2 ? '-105%' : '5%'})` }}>
            <p className="font-bold text-zinc-100 tabular-nums">{hp.mp} MP</p>
            <p className="text-zinc-400">{hp.reason === 'start' ? 'start' : `${hp.delta > 0 ? '+' : ''}${hp.delta} · ${hp.reason.replace('_', ' ')}`}</p>
            <p className="text-zinc-500">{new Date(hp.t).toLocaleString()}</p>
          </div>
        )}
      </div>
      <details className="mt-2 text-xs text-zinc-400">
        <summary className="cursor-pointer">Table view</summary>
        <table className="mt-2 w-full">
          <thead><tr className="text-left text-zinc-500"><th>When</th><th>Reason</th><th className="text-right">Δ</th><th className="text-right">MP</th></tr></thead>
          <tbody>
            {points.slice(1).reverse().slice(0, 50).map((p, i) => (
              <tr key={i} className="border-t border-zinc-800"><td>{new Date(p.t).toLocaleString()}</td><td>{p.reason.replace('_', ' ')}</td><td className="text-right tabular-nums">{p.delta > 0 ? '+' : ''}{p.delta}</td><td className="text-right tabular-nums">{p.mp}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
