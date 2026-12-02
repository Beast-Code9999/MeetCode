import { Link } from 'react-router-dom'
import { frame, PANEL_DARK } from '../lib/frame'
import type { Problem } from '../lib/problems'
import { nextUp, readiness, TOPIC, TOPIC_LIST, topicProblems } from '../lib/roadmap'
import { Chip, PixelBar, PixelButton, PixelCard } from './pixel/kit'

const DOT = { Easy: 'bg-croc-400', Medium: 'bg-amber-400', Hard: 'bg-hibiscus-400' } as const

function Pill({ p, done, next }: { p: Problem; done: boolean; next: boolean }) {
  return (
    <Link
      to={`/problem/${p.id}`}
      title={`${p.title} · ${p.difficulty}${p.core ? ' · NeetCode 150' : ' · extra practice'}`}
      className={`flex max-w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 font-ui text-xs font-bold transition hover:brightness-125 ${done ? 'text-croc-200' : p.core ? 'text-zinc-100' : 'text-zinc-400'} ${next ? 'ring-2 ring-amber-300' : ''}`}
      style={{ background: done ? 'color-mix(in srgb, var(--color-croc-700) 45%, transparent)' : 'var(--color-zinc-900)', border: `1px ${p.core ? 'solid' : 'dashed'} var(--color-zinc-700)` }}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[p.difficulty]}`} />
      <span className="truncate">{done ? '✓ ' : ''}{p.title}</span>
    </Link>
  )
}

/** SPEC §27: the path from first Easy to interview-ready, topic by topic in NeetCode order. */
export function Roadmap({ solved }: { solved: Set<string> }) {
  const r = readiness(solved)
  const next = nextUp(solved)
  return (
    <div className="space-y-4">
      <PixelCard>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className="text-5xl" aria-hidden>{r.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="font-ui text-xs font-bold tracking-wide text-zinc-400 uppercase">Interview readiness</p>
            <p className="font-display text-2xl">{r.label}</p>
            <PixelBar className="mt-1" value={r.done / r.total} height={10} label={`${r.done} / ${r.total} NeetCode 150`} />
            <p className="mt-1 text-sm text-zinc-300">{r.blurb}</p>
          </div>
          {next && (
            <div className="shrink-0 sm:text-right">
              <p className="font-ui text-xs text-zinc-400">Next on your path</p>
              <PixelButton to={`/problem/${next.id}`} tone="mango" icon="bolt">{next.title}</PixelButton>
              <p className="mt-1 font-ui text-xs text-zinc-400">{TOPIC.get(next.topic ?? '')?.emoji} {TOPIC.get(next.topic ?? '')?.name} · {next.difficulty}</p>
            </div>
          )}
        </div>
      </PixelCard>

      <p className="px-1 text-sm text-zinc-300">
        Work down the path: each topic builds on the ones before it. Solid outlines are the <b className="text-white">NeetCode 150</b>, the classic interview set; dashed ones are warm-ups and extra practice.
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        {TOPIC_LIST.map((t, i) => {
          const list = topicProblems(t.id)
          const core = list.filter((p) => p.core)
          const coreDone = core.filter((p) => solved.has(p.id)).length
          const extraDone = list.filter((p) => !p.core && solved.has(p.id)).length
          const complete = core.length > 0 && coreDone === core.length
          return (
            <section key={t.id} className="min-w-0 p-3" style={frame(PANEL_DARK, 2)}>
              <div className="flex items-start gap-2">
                <span className="font-ui text-xs font-black text-zinc-500 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="flex flex-wrap items-center gap-2 text-lg">
                    <span>{t.emoji} {t.name}</span>
                    {complete && <Chip tone="croc">✓ Mastered</Chip>}
                  </h2>
                  <p className="text-xs text-zinc-400">{t.blurb}{t.after.length > 0 && <> Builds on {t.after.map((a) => TOPIC.get(a)?.name).join(' + ')}.</>}</p>
                </div>
                <span className="font-ui text-sm font-bold text-zinc-300 tabular-nums">{coreDone}/{core.length}</span>
              </div>
              <PixelBar className="mt-2" value={core.length ? coreDone / core.length : 0} height={6} />
              {extraDone > 0 && <p className="mt-1 font-ui text-[11px] text-zinc-400">+{extraDone} extra{extraDone === 1 ? '' : 's'} solved</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {list.map((p) => <Pill key={p.id} p={p} done={solved.has(p.id)} next={next?.id === p.id} />)}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
