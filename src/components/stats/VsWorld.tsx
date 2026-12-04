import { useMemo } from 'react'
import { frame, PANEL_DARK } from '../../lib/frame'
import { readiness, topicProblems } from '../../lib/roadmap'
import { crewCoverage, readyScore, topicCoverage, vsWorld, WORLD, type VsRow } from '../../lib/stats'
import { Arcade, PixelBar, PixelButton } from '../pixel/kit'
import { TopicRadar } from './TopicRadar'
import { ME_COLOR } from '../../lib/chartColors'

const WORLD_COLOR = '#78906f'
const pct = (x: number) => `${Math.round(x * 100)}%`

function Bars({ who, row }: { who: string; row: VsRow }) {
  const diff = Math.round((row.mine - row.world) * 100)
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between font-ui text-xs">
        <span className="font-bold text-zinc-200">{who} · {row.label === 'All' ? 'all problems' : row.label}</span>
        <span className={diff >= 0 ? 'font-bold text-croc-300' : 'font-bold text-rose-300'}>{diff >= 0 ? `✅ ${diff} pts above the world` : `${-diff} pts below the world`}</span>
      </div>
      {[[who, row.mine, ME_COLOR], ['World', row.world, WORLD_COLOR]].map(([l, v, c]) => (
        <div key={String(l)} className="flex items-center gap-2 font-ui text-[11px] text-zinc-400">
          <span className="w-10 shrink-0">{l}</span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-950">
            <span className="block h-full rounded-full" style={{ width: pct(v as number), background: c as string }} />
          </span>
          <span className="w-9 text-right text-zinc-200 tabular-nums">{pct(v as number)}</span>
        </div>
      ))}
      <p className="font-ui text-[10px] text-zinc-500">{row.n} first attempts compared</p>
    </div>
  )
}

/**
 * SPEC §30 🌍 You vs the world: a rough FAANG-readiness score, the NeetCode 150 checkpoint, your first-try pass
 * rate vs LeetCode's global acceptance on the same problems, and the topic radar (you vs the crew).
 */
export function VsWorld({ solved, crewSets, myFirstTries, crewFirstTries }: {
  solved: Set<string>
  crewSets: Set<string>[]
  myFirstTries: Record<string, boolean>
  crewFirstTries: Record<string, boolean>[]
}) {
  const ft = useMemo(() => {
    const v = Object.values(myFirstTries)
    return { tried: v.length, passed: v.filter(Boolean).length }
  }, [myFirstTries])
  const score = readyScore(solved, ft)
  const r = readiness(solved)
  const me = useMemo(() => topicCoverage(solved), [solved])
  const crew = useMemo(() => (crewSets.length ? crewCoverage(crewSets) : null), [crewSets])
  const mine = vsWorld([myFirstTries])
  const ours = vsWorld(crewFirstTries)
  const haveWorld = !!WORLD.snapshot && Object.keys(WORLD.rates).length > 0
  const next = score.weakest ? topicProblems(score.weakest.id).find((p) => p.core && !solved.has(p.id)) : undefined

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col items-center justify-center p-3 text-center" style={frame(PANEL_DARK, 2)}>
          <p className="font-ui text-[11px] font-bold text-zinc-400 uppercase">FAANG readiness</p>
          <Arcade className="text-3xl text-amber-300 tabular-nums">{score.score}</Arcade>
          <p className="font-ui text-xs text-zinc-400">out of 100</p>
        </div>
        <div className="space-y-2">
          <PixelBar value={r.done / r.total} height={10} tone="mango" label={`${r.emoji} ${r.label} · NeetCode 150: ${r.done}/${r.total}`} />
          <p className="text-sm text-zinc-300">{r.blurb}</p>
          {score.weakest && (
            <p className="font-ui text-sm text-zinc-300">
              🎯 Biggest gap: <b className="text-zinc-100">{score.weakest.emoji} {score.weakest.name}</b> ({score.weakest.done}/{score.weakest.total}).{' '}
              {next && <PixelButton size="sm" tone="mango" icon="sword" to={`/problem/${next.id}`} className="mt-1">Try {next.title}</PixelButton>}
            </p>
          )}
          <p className="font-ui text-[11px] text-zinc-500">A rough guide: 70% NeetCode 150 coverage, 15% Mediums & Hards, 15% first-try passes. Most people who finish the 150 feel ready for big-tech interviews.</p>
        </div>
      </div>

      <div>
        <p className="mb-1.5 font-ui text-xs font-bold text-zinc-400 uppercase">First try vs everyone on LeetCode</p>
        {haveWorld ? (
          mine.overall || ours.overall ? (
            <div className="space-y-3">
              {mine.overall && <Bars who="You" row={mine.overall} />}
              {mine.rows.length > 1 && <div className="grid gap-3 sm:grid-cols-3">{mine.rows.map((row) => <Bars key={row.label} who="You" row={row} />)}</div>}
              {ours.overall && crewFirstTries.length > 1 && <Bars who="Crew" row={ours.overall} />}
              <p className="font-ui text-[10px] text-zinc-500">World = LeetCode's public acceptance rate on the same problems (snapshot {WORLD.snapshot}). Yours = how often your first submit passed.</p>
            </div>
          ) : <p className="font-ui text-sm text-zinc-400">Solve a few problems and we'll compare your first tries with the world.</p>
        ) : (
          <p className="rounded-xl bg-zinc-950/60 px-3 py-2 font-ui text-sm text-zinc-300">
            🌍 Coming soon: how often you pass on the first try vs LeetCode's worldwide acceptance rate on the same problems. You've passed <b className="text-zinc-100">{ft.passed}/{ft.tried}</b> first tries so far.
          </p>
        )}
      </div>

      <div>
        <p className="mb-1.5 font-ui text-xs font-bold text-zinc-400 uppercase">Topic radar</p>
        <TopicRadar me={me} crew={crew} />
      </div>
    </div>
  )
}
