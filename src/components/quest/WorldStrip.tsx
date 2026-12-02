import { useEffect, useRef } from 'react'
import { frame } from '../../lib/frame'
import type { WorldState } from '../../lib/questMap'

/** The 18 worlds as a scrollable trail of tokens: conquered 👑, open, or locked. */
export function WorldStrip({ worlds, selected, onSelect }: { worlds: WorldState[]; selected: string; onSelect: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>(`[data-world="${selected}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [selected])
  return (
    <div ref={box} className="no-scrollbar flex snap-x gap-1 overflow-x-auto px-1 py-2" role="tablist" aria-label="Worlds">
      {worlds.map((w, i) => {
        const on = w.quest.id === selected
        const face = w.cleared ? { edge: '#6b4507', fill: '#ffc53d', light: '#ffe08a' } : w.unlocked ? { edge: '#0b1a0f', fill: 'var(--color-croc-500)', light: 'var(--color-croc-400)' } : { edge: '#05080a', fill: '#1a2128', light: '#222b33' }
        return (
          <div key={w.quest.id} className="flex shrink-0 snap-center items-center">
            {i > 0 && <span className={`h-1 w-4 rounded-full ${worlds[i - 1].cleared ? 'bg-amber-300' : 'bg-zinc-700'}`} aria-hidden />}
            <button
              data-world={w.quest.id}
              role="tab"
              aria-selected={on}
              onClick={() => onSelect(w.quest.id)}
              title={w.unlocked ? `${w.quest.name}: ${w.done}/${w.total}` : `${w.quest.name}: clear ${w.needs.join(' and ')} first`}
              className={`px-press flex w-[4.75rem] flex-col items-center gap-0.5 rounded-xl p-1 ${on ? 'bg-zinc-800 ring-2 ring-amber-300' : ''}`}
            >
              <span className={`relative flex h-11 w-11 items-center justify-center text-2xl ${w.unlocked ? '' : 'grayscale'}`} style={frame(face, 2, '#050b07', 999)}>
                {w.unlocked ? w.quest.emoji : '🔒'}
                {w.cleared && <span className="absolute -top-2 -right-1 text-sm">👑</span>}
              </span>
              <span className={`w-full truncate text-center font-ui text-[10px] leading-tight font-bold ${w.unlocked ? 'text-zinc-100' : 'text-zinc-500'}`}>{w.quest.name}</span>
              <span className="h-1 w-10 overflow-hidden rounded-full bg-zinc-800">
                <span className="block h-full bg-amber-300" style={{ width: `${(w.done / w.total) * 100}%` }} />
              </span>
            </button>
          </div>
        )
      })}
    </div>
  )
}
