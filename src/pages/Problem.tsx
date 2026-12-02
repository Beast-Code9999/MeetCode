import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useBounties } from '../hooks/useBounties'
import { useCrowns } from '../hooks/useCrowns'
import { useGuest, usePresence } from '../hooks/useCtx'
import { useDaily } from '../hooks/useDaily'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { formatDuration, useNow } from '../hooks/useNow'
import { useSolves } from '../hooks/useSolves'
import { useToasts } from '../hooks/useToasts'
import { useWorkspace } from '../hooks/useWorkspace'
import { useCrocLook } from '../hooks/useEquipped'
import { frame, PANEL_DARK } from '../lib/frame'
import { checkModifier, type ModifierKey } from '../lib/modifiers'
import { ProblemStatement } from '../components/ProblemStatement'
import { TOPIC, topicName } from '../lib/roadmap'
import { getProblem, isBoss, questOf, type Problem as ProblemT } from '../lib/problems'
import { BASE_MP } from '../lib/ranking'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import { AcBreakdown } from '../components/AcBreakdown'
import { VictoryScreen } from '../components/quest/VictoryScreen'
import type { SubmitResponse } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { ChompCoach } from '../components/ChompCoach'
import { CodeEditor } from '../components/CodeEditor'
import { CoinShower } from '../components/CoinShower'
import { ModifierBadge } from '../components/DailyCard'
import { PostBounty } from '../components/PostBounty'
import { Solutions } from '../components/Solutions'
import { TestResults } from '../components/TestResults'
import { CrocAvatar } from '../components/pixel/Croc'
import { Chip, PixelButton, PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'

export default function ProblemPage() {
  const { id = '' } = useParams()
  const problem = getProblem(id)
  if (!problem) {
    return (
      <main className="flex flex-col items-center p-10 text-center">
        <CrocAvatar pose="wow" size={96} bg="transparent" />
        <SpeechBubble tail="bottom" className="mt-3">Crikey, no problem called “{id}”. Did a croc eat it?</SpeechBubble>
        <PixelButton to="/problems" className="mt-6">Back to problems</PixelButton>
      </main>
    )
  }
  return <Workspace key={problem.id} problem={problem} />
}

const DIFF_TONE = { Easy: 'croc', Medium: 'mango', Hard: 'hibiscus' } as const

function Workspace({ problem }: { problem: ProblemT }) {
  const { profile } = useAuth()
  const look = useCrocLook(profile)
  const navigate = useNavigate()
  const [victory, setVictory] = useState<SubmitResponse | null>(null)
  const { isGuest, openSignup } = useGuest()
  const { push } = useToasts()
  const { byId } = useLeaderboard()
  const { setActivity } = usePresence()
  const [params] = useSearchParams()
  const ws = useWorkspace(problem)
  const daily = useDaily()
  const crowns = useCrowns()
  const { bounties, reload: reloadBounties } = useBounties(problem.id)
  const [solvesVersion, setSolvesVersion] = useState(0)
  const { counts, mine } = useSolves(solvesVersion)
  const now = useNow(1000)
  const [tab, setTab] = useState<'description' | 'solutions'>(params.get('tab') === 'solutions' ? 'solutions' : 'description')
  const [flash, setFlash] = useState(0)
  const [shake, setShake] = useState(0)
  const [shower, setShower] = useState(0)
  const [nonce, setNonce] = useState(0)
  const [openedAt, setOpenedAt] = useState<Date | null>(null)
  const [priorSubs, setPriorSubs] = useState(0)
  const [hint, setHint] = useState<string | null>(null)
  const [bountyOpen, setBountyOpen] = useState(false)

  // Record the first open (Speed bonus clock), show presence, load hint + submit count.
  useEffect(() => {
    let cancelled = false
    supabase.rpc('open_problem', { p_problem_id: problem.id }).then(({ data }) => !cancelled && data && setOpenedAt(new Date(data as string)))
    supabase.rpc('get_unlocked_hint', { p_problem: problem.id }).then(({ data }) => !cancelled && data && setHint(data as string))
    setActivity(problem.id)
    return () => {
      cancelled = true
      setActivity(null)
    }
  }, [problem.id, setActivity])

  useEffect(() => {
    if (!profile) return
    let cancelled = false
    supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).eq('problem_id', problem.id)
      .then(({ count }) => !cancelled && setPriorSubs(count ?? 0))
    return () => {
      cancelled = true
    }
  }, [profile, problem.id, solvesVersion, ws.failCount])

  const isDaily = daily?.problem_id === problem.id
  const solved = mine.has(problem.id)
  const solvers = counts[problem.id] ?? 0
  const crown = crowns.get(problem.id)
  const crownHolder = crown ? byId.get(crown.holder) : undefined
  const pot = bounties.reduce((s, b) => s + b.stake + b.house_bonus, 0)
  const quest = questOf(problem.id)
  const boss = isBoss(problem.id)
  const modOk = useMemo(
    () => (isDaily && daily ? checkModifier(daily.modifier as ModifierKey, { language: ws.lang, code: ws.code, priorSubmits: priorSubs, openedAt, now: new Date(now) }) : null),
    [isDaily, daily, ws.lang, ws.code, priorSubs, openedAt, now],
  )
  const speedLeft = openedAt ? openedAt.getTime() + 15 * 60_000 - now : 0

  const onRun = async () => {
    const res = await ws.doRun()
    setNonce((n) => n + 1)
    if (!res.passed) setShake((s) => s + 1)
  }
  const onSubmit = async () => {
    const { run, response } = await ws.doSubmit()
    setNonce((n) => n + 1)
    if (run.passed && response) {
      setFlash((f) => f + 1)
      setSolvesVersion((v) => v + 1)
      // §28.3 a quest level cleared for the first time: the victory screen, then march on along the map
      const main = quest && (quest.problemIds.includes(problem.id) || quest.bossId === problem.id)
      if (response.first_solve && main) setVictory(response)
      else if (response.first_solve || response.mp_delta > 0) {
        setShower((s) => s + 1)
        play('chomp', 0.5)
      }
    } else setShake((s) => s + 1)
  }
  const unlockHint = async () => {
    const { data, error } = await supabase.rpc('use_hint', { p_problem: problem.id })
    if (error) push({ croc: 'wow', title: 'Hint', body: error.message })
    else setHint(data as string)
  }

  return (
    <main className="grid gap-3 p-3 pb-24 md:pb-3 lg:h-[calc(100vh-3.5rem)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {shower > 0 && <CoinShower key={shower} seed={shower} />}
      <AnimatePresence>
        {victory && <VictoryScreen key="victory" problemId={problem.id} response={victory} look={look} onContinue={() => navigate(`/?victory=${problem.id}`)} onStay={() => setVictory(null)} />}
      </AnimatePresence>
      {/* ── Left: description / solutions */}
      <PixelCard className="min-h-0 overflow-y-auto" bodyClass="pt-3">
        <div className="flex flex-wrap items-center gap-2 font-ui text-xs text-zinc-400">
          <Link to="/problems" className="hover:text-zinc-200">← Problems</Link>
          {quest && <Link to={`/?world=${quest.id}`} className="hover:text-zinc-200">· {quest.emoji} {quest.name}</Link>}
        </div>
        <h1 className="mt-2 font-ui text-2xl font-extrabold tracking-tight">{boss && '🐉 '}{problem.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Chip tone={DIFF_TONE[problem.difficulty]}>{problem.difficulty}</Chip>
          <Chip tone="stone">{Math.round(BASE_MP[problem.difficulty] * (boss ? 1.5 : 1))} MP base{boss && ' · boss ×1.5'}</Chip>
          {problem.topic && <Link to={`/problems?topic=${problem.topic}`}><Chip tone="ink">{TOPIC.get(problem.topic)?.emoji} {topicName(problem.topic)}</Chip></Link>}
          {problem.core && <Chip tone="billabong">NeetCode 150</Chip>}
          {solved && <Chip tone="croc">✓ Chomped</Chip>}
          {isDaily && <Chip tone="mango">📅 Daily +50%</Chip>}
          <span className="font-ui text-xs text-zinc-400">{solvers ? `${solvers} critter${solvers === 1 ? '' : 's'} solved it` : '🩸 First Blood up for grabs (+50%)'}</span>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2 p-2 text-xs" style={frame(PANEL_DARK, 2)}>
            {crownHolder ? <Avatar user={crownHolder} size={34} hat="crown" /> : <span className="text-2xl">👑</span>}
            <div>
              <p className="font-ui font-bold text-amber-300">Crown</p>
              {crown ? (
                <p className="text-zinc-300">
                  {crownHolder?.username ?? '…'} · {crown.runtime_ms} ms · {crown.code_length} chars
                  <br />
                  <span className="text-zinc-500">Beat {Math.floor(crown.runtime_ms * 0.9)} ms, or {crown.runtime_ms} ms with &lt;{crown.code_length} chars</span>
                </p>
              ) : (
                <p className="text-zinc-400">Unclaimed. First AC takes it.</p>
              )}
            </div>
          </div>
          <div className="p-2 text-xs" style={frame(pot ? { edge: '#4a2f12', fill: '#e9d3a6', light: '#f6e6c4', dark: '#c9ab76' } : PANEL_DARK, 2)}>
            <p className={`font-ui font-bold ${pot ? 'text-[#a5280b]' : 'text-zinc-300'}`}>{pot ? 'WANTED' : '💰 Bounty'}</p>
            {pot > 0 ? (
              <p className="font-ui text-[#3a2410]">{pot} MP reward · ⏳ {formatDuration(Math.min(...bounties.map((b) => new Date(b.expires_at).getTime())) - now)}</p>
            ) : (
              <p className="text-zinc-400">No bounty on this one.</p>
            )}
            <button onClick={() => (isGuest ? openSignup('post bounties') : setBountyOpen(true))} className={`mt-0.5 font-ui ${pot ? 'text-[#5a3a12]' : 'text-amber-300'} hover:underline`}>+ Post a bounty</button>
          </div>
        </div>

        {isDaily && daily && (
          <div className="mt-3">
            <ModifierBadge modifier={daily.modifier} />
            <p className={`mt-1 font-ui text-xs font-bold ${modOk ? 'text-croc-400' : 'text-rose-400'}`}>
              {modOk ? '✓ Your code currently respects the modifier' : '✗ Your code currently breaks the modifier'}
            </p>
          </div>
        )}

        <p className="mt-3 font-ui text-xs text-zinc-400">
          ⚡ Speed +25% {openedAt && !solved ? (speedLeft > 0 ? `(${formatDuration(speedLeft)} left)` : '(expired)') : ''} · ✨ Clean (pass on first submit) +25%
          {priorSubs > 0 && !solved && ' (used)'}
        </p>

        <PixelTabs
          className="mt-3"
          value={tab}
          onChange={(t) => (t === 'solutions' && !solved ? push({ croc: 'wink', title: 'Solutions are locked', body: 'Chomp it yourself first. No peeking!' }) : setTab(t))}
          tabs={[{ id: 'description', label: 'Description', icon: 'book' }, { id: 'solutions', label: solved ? 'Solutions' : 'Solutions 🔒', icon: 'chat' }]}
        />

        {tab === 'description' ? (
          <>
            <ProblemStatement problem={problem} solved={solved} />
            <div className="mt-3 p-2 text-sm" style={frame(PANEL_DARK, 2)}>
              {hint ? (
                <p><span className="font-ui font-bold text-amber-300">💡 Hint:</span> {hint}</p>
              ) : (
                <button onClick={() => void unlockHint()} className="font-ui text-amber-300 hover:underline">💡 Use a Hint power-up (keeps all bonuses)</button>
              )}
            </div>
          </>
        ) : (
          <div className="mt-3">
            <Solutions problemId={problem.id} />
          </div>
        )}
      </PixelCard>

      {/* ── Right: editor + console */}
      <section className="flex min-h-0 flex-col gap-3">
        <CodeEditor ws={ws} shakeKey={shake} flashKey={flash} className="h-[55vh] lg:h-auto lg:flex-[3]" />
        <div className="flex flex-wrap items-center gap-2">
          <PixelButton tone="stone" icon="bolt" onClick={() => void onRun()} disabled={!!ws.busy || !ws.ready}>
            {ws.busy === 'run' ? 'Running…' : 'Run'}
          </PixelButton>
          <PixelButton size="lg" onClick={() => void onSubmit()} disabled={!!ws.busy || !ws.ready}>
            {ws.busy === 'submit' ? 'Chomping…' : 'Submit'}
          </PixelButton>
          <div className="ml-auto">
            <ChompCoach busy={!!ws.busy} run={ws.run} accepted={!!ws.result} nonce={nonce} />
          </div>
        </div>
        <PixelCard variant="dark" className="min-h-[8rem] overflow-y-auto lg:flex-[2]" bodyClass="space-y-3 pt-3 text-sm">
          {ws.result && <AcBreakdown result={ws.result} />}
          {ws.result && quest && <PixelButton tone="mango" icon="map" to={`/?world=${quest.id}`} className="mt-2">{boss ? 'See the boss go down on the map' : 'Back to the quest map'}</PixelButton>}
          {ws.run ? <TestResults result={ws.run} problem={problem} /> : !ws.result && <p className="font-ui text-zinc-400">Run your code to see test results here.</p>}
        </PixelCard>
      </section>

      <PostBounty problemId={problem.id} open={bountyOpen} onClose={() => setBountyOpen(false)} onPosted={reloadBounties} />
    </main>
  )
}
