import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useBounties } from '../hooks/useBounties'
import { useCrowns } from '../hooks/useCrowns'
import { useAuth } from '../hooks/useAuth'
import { useDaily } from '../hooks/useDaily'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useSolves } from '../hooks/useSolves'
import { frame, PANEL_DARK } from '../lib/frame'
import { isBoss, PROBLEMS, questOf } from '../lib/problems'
import { TOPIC, TOPIC_LIST } from '../lib/roadmap'
import { Roadmap } from '../components/Roadmap'
import { BASE_MP, type Difficulty } from '../lib/ranking'
import { Avatar } from '../components/Avatar'
import { Chomp } from '../components/pixel/Croc'
import { Chip, PixelBar, PixelButton, PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'
import { input } from '../components/styles'

type Status = 'all' | 'solved' | 'unsolved'
type CrownFilter = 'all' | 'mine' | 'unclaimed' | 'others'
const DIFF_TONE = { Easy: 'croc', Medium: 'mango', Hard: 'hibiscus' } as const

export default function Problems() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { counts, mine } = useSolves()
  const crowns = useCrowns()
  const { byId } = useLeaderboard()
  const { bounties } = useBounties()
  const daily = useDaily()
  const [diff, setDiff] = useState<Difficulty | 'All'>('All')
  const [params] = useSearchParams()
  const [view, setView] = useState<'roadmap' | 'list'>(params.get('topic') ? 'list' : 'roadmap')
  const [topic, setTopic] = useState(params.get('topic') ?? 'all')
  const [status, setStatus] = useState<Status>('all')
  const [crownF, setCrownF] = useState<CrownFilter>('all')
  const [q, setQ] = useState('')

  const list = PROBLEMS.filter((p) => {
    const c = crowns.get(p.id)
    return (
      (diff === 'All' || p.difficulty === diff) &&
      (topic === 'all' || p.topic === topic) &&
      (status === 'all' || (status === 'solved' ? mine.has(p.id) : !mine.has(p.id))) &&
      (crownF === 'all' || (crownF === 'mine' ? c?.holder === profile?.id : crownF === 'unclaimed' ? !c : c && c.holder !== profile?.id)) &&
      (!q || p.title.toLowerCase().includes(q.toLowerCase()))
    )
  })
  const byDiff = useMemo(() => (['Easy', 'Medium', 'Hard'] as const).map((d) => ({ d, total: PROBLEMS.filter((p) => p.difficulty === d).length, done: PROBLEMS.filter((p) => p.difficulty === d && mine.has(p.id)).length })), [mine])
  const surprise = () => {
    const pool = PROBLEMS.filter((p) => !mine.has(p.id) && (diff === 'All' || p.difficulty === diff))
    if (pool.length) navigate(`/problem/${pool[Math.floor(Math.random() * pool.length)].id}`)
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          <Chomp pose="happy" scale={1.6} />
          <div>
            <h1 className="font-display text-3xl">Problems</h1>
            <SpeechBubble className="mt-1 text-xs">{mine.size}/{PROBLEMS.length} chomped. {PROBLEMS.length - mine.size} to go, mate!</SpeechBubble>
          </div>
        </div>
        <PixelButton tone="mango" icon="sparkle" onClick={surprise}>Surprise me</PixelButton>
      </div>

      <PixelTabs value={view} onChange={setView} tabs={[{ id: 'roadmap', label: 'Roadmap', icon: 'map' }, { id: 'list', label: 'All problems', icon: 'puzzle' }]} />

      {view === 'roadmap' ? <Roadmap solved={mine} /> : <>
      <div className="grid gap-2 sm:grid-cols-3">
        {byDiff.map(({ d, total, done }) => (
          <div key={d} className="p-2" style={frame(PANEL_DARK, 2)}>
            <div className="mb-1 flex justify-between font-ui text-sm">
              <span className="font-bold">{d}</span>
              <span className="text-zinc-400 tabular-nums">{done}/{total}</span>
            </div>
            <PixelBar value={done / total} tone={DIFF_TONE[d] === 'croc' ? 'croc' : DIFF_TONE[d]} height={8} />
          </div>
        ))}
      </div>

      <PixelCard>
        <div className="flex flex-wrap gap-2">
          <PixelTabs className="min-w-0 flex-1" value={diff} onChange={setDiff} tabs={(['All', 'Easy', 'Medium', 'Hard'] as const).map((d) => ({ id: d, label: d }))} />
          <PixelTabs className="min-w-0 flex-1" value={status} onChange={setStatus} tabs={(['all', 'unsolved', 'solved'] as const).map((s) => ({ id: s, label: s[0].toUpperCase() + s.slice(1) }))} />
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <input className={input} placeholder="🔍 Search problems…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={topic} onChange={(e) => setTopic(e.target.value)} className={input}>
            <option value="all">All topics</option>
            {TOPIC_LIST.map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}
          </select>
          <select value={crownF} onChange={(e) => setCrownF(e.target.value as CrownFilter)} className={input}>
            <option value="all">👑 Any crown</option>
            <option value="mine">👑 Mine</option>
            <option value="others">👑 Someone else's (steal it!)</option>
            <option value="unclaimed">👑 Unclaimed</option>
          </select>
        </div>
      </PixelCard>

      <div className="space-y-1.5">
        {list.map((p, i) => {
          const c = crowns.get(p.id)
          const holder = c ? byId.get(c.holder) : undefined
          const pot = bounties.filter((b) => b.problem_id === p.id).reduce((s, b) => s + b.stake + b.house_bonus, 0)
          const quest = questOf(p.id)
          const done = mine.has(p.id)
          return (
            <motion.div key={p.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 20) * 0.015 }}>
              <Link to={`/problem/${p.id}`} className="flex items-center gap-3 px-3 py-2 transition hover:brightness-125" style={frame(done ? { edge: '#1f4a10', fill: '#13261a', light: '#183020', dark: '#102016' } : PANEL_DARK, 2)}>
                <span className="w-5 text-center font-ui text-croc-400">{done ? '✓' : ''}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-ui font-bold">{isBoss(p.id) && '🐉 '}{p.title}</span>
                  <span className="flex flex-wrap gap-x-2 text-xs text-zinc-400">
                    {p.topic && <span>{TOPIC.get(p.topic)?.emoji} {TOPIC.get(p.topic)?.name}</span>}
                    {p.core && <span className="text-billabong-300">NeetCode 150</span>}
                    {quest && <span>{quest.emoji} {quest.name}</span>}
                  </span>
                </span>
                {daily?.problem_id === p.id && <Chip tone="mango">📅 daily</Chip>}
                {pot > 0 && <Chip tone="sunset">💰 {pot}</Chip>}
                <span className="hidden w-24 text-right font-ui text-xs text-zinc-400 sm:inline">{counts[p.id] ? `${counts[p.id]} chomped` : <span className="text-rose-300">🩸 unclaimed</span>}</span>
                <span className="flex w-9 justify-center" title={holder ? `👑 ${holder.username}` : 'No crown yet'}>
                  {holder ? <Avatar user={holder} size={28} hat="crown" /> : <span className="opacity-30">👑</span>}
                </span>
                <span className="hidden w-12 text-right font-ui text-sm text-amber-300 sm:inline">{Math.round(BASE_MP[p.difficulty] * (isBoss(p.id) ? 1.5 : 1))}</span>
                <Chip tone={DIFF_TONE[p.difficulty]}>{p.difficulty}</Chip>
              </Link>
            </motion.div>
          )
        })}
        {list.length === 0 && <p className="p-6 text-center font-ui text-zinc-400">Nothing in the swamp matches those filters.</p>}
      </div>
      </>}
    </main>
  )
}
