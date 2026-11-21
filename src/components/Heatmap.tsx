import { useMemo } from 'react'

/** Pixel activity calendar: one square per Darwin day, coloured by problems solved. */
export function Heatmap({ days, weeks = 20, now }: { days: { d: string; n: number }[]; weeks?: number; now: number }) {
  const cells = useMemo(() => {
    const map = new Map(days.map((x) => [x.d, x.n]))
    const today = new Date(now + 9.5 * 3600_000)
    today.setUTCHours(0, 0, 0, 0)
    const dow = (today.getUTCDay() + 6) % 7 // Mon = 0
    const start = new Date(today.getTime() - (weeks * 7 - 7 + dow) * 86400_000)
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const dt = new Date(start.getTime() + i * 86400_000)
      const key = dt.toISOString().slice(0, 10)
      return { key, n: map.get(key) ?? 0, future: dt > today }
    })
  }, [days, weeks, now])
  const color = (n: number) => (n === 0 ? '#1b2a22' : n === 1 ? '#2f6a1a' : n === 2 ? '#43a01f' : n <= 4 ? '#5cc531' : '#b0ec78')
  const total = days.reduce((s, x) => s + x.n, 0)
  const active = days.filter((x) => x.n > 0).length
  return (
    <div>
      <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
        {cells.map((c) => (
          <span key={c.key} title={`${c.key}: ${c.n} solved`} className="h-3 w-3" style={{ background: c.future ? 'transparent' : color(c.n), boxShadow: c.future ? undefined : 'inset 0 -2px 0 rgba(0,0,0,0.25)' }} />
        ))}
      </div>
      <p className="mt-2 font-ui text-xs text-zinc-400">
        {total} solves on {active} days · less <span className="inline-block h-2.5 w-2.5 bg-[#1b2a22]" /> <span className="inline-block h-2.5 w-2.5 bg-[#43a01f]" /> <span className="inline-block h-2.5 w-2.5 bg-[#b0ec78]" /> more
      </p>
    </div>
  )
}
