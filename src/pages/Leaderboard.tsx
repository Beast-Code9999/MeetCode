import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useDaily } from '../hooks/useDaily'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useSolves } from '../hooks/useSolves'
import { useBanter } from '../hooks/useBanter'
import type { LeaderRow } from '../lib/types'
import { BountyBoard } from '../components/BountyBoard'
import { ChatPanel } from '../components/ChatPanel'
import { DailyCard } from '../components/DailyCard'
import { GroupGoal } from '../components/GroupGoal'
import { GuestBanner, GuestGhostRow } from '../components/GuestBanner'
import { LeaderboardTable } from '../components/LeaderboardTable'
import { LiveFeed } from '../components/LiveFeed'
import { MissionsCard } from '../components/MissionsCard'
import { MysteryBox } from '../components/MysteryBox'
import { OnlineList } from '../components/OnlineList'
import { Podium } from '../components/Podium'
import { YourCard } from '../components/YourCard'
import { StatsView } from '../components/stats/StatsView'
import { Chomp } from '../components/pixel/Croc'
import { Chip, PixelButton, PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'
import { SwampScene } from '../components/pixel/SwampScene'
import { Spinner } from '../components/ui'

type Tab = 'all' | 'week' | 'streaks' | 'duels' | 'crowns'
const TABS: { id: Tab; label: string; unit: string; score: (r: LeaderRow) => number }[] = [
  { id: 'all', label: 'All-time', unit: 'MP', score: (r) => r.mp },
  { id: 'week', label: 'This Week', unit: 'MP', score: (r) => r.week_mp },
  { id: 'streaks', label: 'Streaks', unit: '🔥', score: (r) => r.streak },
  { id: 'duels', label: 'Duels', unit: 'W', score: (r) => r.duel_wins },
  { id: 'crowns', label: 'Crowns', unit: '👑', score: (r) => r.crowns },
]

interface Snapshot {
  key: string
  tab: Tab
  ranks: Record<string, number>
  moves: Record<string, number>
}

/** The full leaderboard, podium, bounties, group goal and the swamp feed (SPEC §28: no longer the home page). */
export default function Leaderboard() {
  const { profile, isGuest } = useAuth()
  const { rows, byId, loading } = useLeaderboard()
  const solves = useSolves(profile?.mp)
  const daily = useDaily()
  const look = useCrocLook(profile)
  const [tab, setTab] = useState<Tab>('all')
  const [social, setSocial] = useState<'feed' | 'chat'>('feed')
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'stats' ? 'stats' : 'rankings'
  const setView = (v: 'rankings' | 'stats') => setParams(v === 'stats' ? { view: 'stats' } : {}, { replace: true })
  const banter = useBanter({ profile, rows, loading, solved: solves.loading ? null : solves.mine, daily })
  const current = TABS.find((t) => t.id === tab)!

  const sorted = useMemo(
    () => [...rows].sort((a, b) => current.score(b) - current.score(a) || b.mp - a.mp || a.username.localeCompare(b.username)),
    [rows, current],
  )
  const allTime = useMemo(() => [...rows].sort((a, b) => b.mp - a.mp), [rows])

  // Track ▲/▼ moves between live updates ("adjust state during render" pattern).
  const key = tab + '|' + sorted.map((r) => `${r.id}:${current.score(r)}`).join(',')
  const [snap, setSnap] = useState<Snapshot>({ key: '', tab, ranks: {}, moves: {} })
  if (snap.key !== key) {
    const ranks: Record<string, number> = {}
    const moves: Record<string, number> = {}
    sorted.forEach((r, i) => {
      ranks[r.id] = i
      const prev = snap.ranks[r.id]
      if (snap.tab === tab && snap.key && prev !== undefined && prev !== i) moves[r.id] = prev - i
    })
    setSnap({ key, tab, ranks, moves })
  }
  useEffect(() => {
    if (Object.keys(snap.moves).length === 0) return
    const t = setTimeout(() => setSnap((s) => ({ ...s, moves: {} })), 4000)
    return () => clearTimeout(t)
  }, [snap.moves])

  const myRank = allTime.findIndex((r) => r.id === profile?.id) + 1
  // Guests aren't on the board (SPEC §25), so show where they'd land instead.
  const meRow = profile ? byId.get(profile.id) : undefined
  const guestRank = isGuest && profile ? 1 + allTime.filter((r) => r.mp > profile.mp).length : 0
  const unsolved = daily && !solves.mine.has(daily.problem_id)

  return (
    <main className="mx-auto max-w-7xl space-y-4 p-3 pb-24 md:pb-6">
      {/* ── hero */}
      <SwampScene className="min-h-48 sm:h-56" skin={look.skin} species={look.species} seed={profile?.username?.length ?? 7} caption peekAt={0.5}>
        {/* phones: greeting on top, actions full-width below · desktop: side by side */}
        <div className="flex h-full min-h-48 flex-col justify-between gap-3 p-3 sm:flex-row sm:items-end sm:p-4">
          <div className="flex items-end gap-2">
            <div className="hidden sm:block">
              <Chomp pose="happy" scale={2} walk />
            </div>
            <button type="button" onClick={banter.next} className="text-left" aria-label={`Chomp says: ${banter.line}. Tap for another.`} title="Tap Chomp's bubble for another">
              <SpeechBubble tail="left" className="max-w-[16rem] cursor-pointer sm:mb-6 sm:max-w-xs">
                {banter.line}
              </SpeechBubble>
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:mb-1 sm:items-end">
            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              <Chip tone="sunset">🔥 {profile?.streak ?? 0}-day streak</Chip>
              <Chip tone="mango">🪙 {profile?.coins ?? 0}</Chip>
              {isGuest ? <Chip tone="violet">👻 Guest · would be #{guestRank}</Chip> : <Chip tone="billabong">#{myRank || '–'} of {allTime.length}</Chip>}
            </div>
            <div className="flex gap-2">
              {daily && unsolved && <PixelButton to={`/problem/${daily.problem_id}`} tone="mango" icon="bolt">Daily</PixelButton>}
              <PixelButton to="/problems" icon="puzzle" className="flex-1 sm:flex-none">Chomp a problem</PixelButton>
            </div>
          </div>
        </div>
      </SwampScene>

      <GuestBanner />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[18rem_minmax(0,1fr)_21rem]">
        <aside className="space-y-4">
          {profile && <YourCard profile={profile} rank={isGuest ? guestRank : myRank} total={allTime.length} />}
          <MissionsCard />
          <PixelCard title="Online now" icon="bell">
            <OnlineList />
          </PixelCard>
        </aside>

        <div className="min-w-0 space-y-3">
          <PixelTabs tabs={[{ id: 'rankings', label: '🏆 Rankings' }, { id: 'stats', label: '📊 Stats' }]} value={view} onChange={setView} />
          {view === 'stats' ? <StatsView /> : (
          <PixelCard className="min-w-0" title="Leaderboard" icon="trophy" action={<span className="flex items-center gap-1.5 font-ui text-xs text-croc-300"><span className="h-2 w-2 animate-pulse bg-croc-400" /> LIVE</span>}>
            <PixelTabs tabs={TABS.map((t) => ({ id: t.id, label: t.label }))} value={tab} onChange={setTab} />
            {loading ? (
              <Spinner label="Counting critters…" />
            ) : (
              <>
                <Podium rows={sorted.slice(0, 3)} score={current.score} unit={current.unit} />
                <div className="mt-3">
                  <LeaderboardTable rows={sorted} score={current.score} unit={current.unit} meId={profile?.id} moves={snap.moves} />
                  {isGuest && meRow && <GuestGhostRow me={meRow} rows={sorted} score={current.score} unit={current.unit} />}
                </div>
                <p className="mt-2 text-center font-ui text-xs text-zinc-500">Tap a critter to hype, nudge, cheer or duel them.</p>
              </>
            )}
          </PixelCard>
          )}
        </div>

        <aside className="space-y-4">
          <PixelCard title="Today" icon="clock">
            <div className="space-y-2">
              <DailyCard daily={daily} solved={!!daily && solves.mine.has(daily.problem_id)} />
              <MysteryBox version={profile?.mp} />
            </div>
          </PixelCard>
          <PixelCard title="Bounty board" icon="coin">
            <BountyBoard />
          </PixelCard>
          <PixelCard title="Feed the Mega Croc" icon="heart">
            <GroupGoal version={profile?.mp} />
          </PixelCard>
          <PixelCard
            title={social === 'feed' ? 'Swamp feed' : 'Swamp chat'}
            icon={social === 'feed' ? 'megaphone' : 'chat'}
            action={<PixelTabs className="w-40" tabs={[{ id: 'feed', label: 'Feed' }, { id: 'chat', label: 'Chat' }]} value={social} onChange={setSocial} />}
          >
            {social === 'feed' ? (
              <div className="max-h-[34rem] overflow-y-auto pr-1">
                <LiveFeed />
              </div>
            ) : (
              <ChatPanel room="swamp" compact className="h-[30rem]" />
            )}
            <Link to="/bugle" className="mt-3 block text-center font-ui text-xs text-amber-300 hover:underline">📰 Read this week's Billabong Bugle →</Link>
          </PixelCard>
        </aside>
      </div>
    </main>
  )
}
