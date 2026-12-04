import { useMemo, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useLeaderboard } from '../../hooks/useLeaderboard'
import { useNow } from '../../hooks/useNow'
import { useSolves } from '../../hooks/useSolves'
import { rangeStart, RANGES, useStats, type StatsRange } from '../../hooks/useStats'
import { awards, gapToNext, overtakes, type Racer } from '../../lib/stats'
import { PixelCard, PixelTabs } from '../pixel/kit'
import { Spinner } from '../ui'
import { Awards } from './Awards'
import { GroupNumbers } from './GroupNumbers'
import { Overtakes } from './Overtakes'
import { RaceChart } from './RaceChart'
import { Rivalries } from './Rivalries'
import { VsWorld } from './VsWorld'

const EMPTY_AWARDS: Record<StatsRange, string> = {
  week: 'No trophies yet this week. First solve takes the 🔥 On Fire award!',
  month: 'No trophies in the last 30 days. Time to wake the billabong.',
  all: 'No trophies yet. Go squash a Bug!',
}

/** SPEC §30 📊 The Stats tab: the race, awards, the crew in numbers, rivalries, and you vs the world. */
export function StatsView() {
  const { profile } = useAuth()
  const { rows, byId } = useLeaderboard()
  const [range, setRange] = useState<StatsRange>('week')
  const now = useNow(60_000)
  const members = useMemo(() => rows.filter((r) => !r.is_guest), [rows])
  const racers: Racer[] = useMemo(() => members.map((r) => ({ id: r.id, username: r.username, mp: r.mp })), [members])
  const order = useMemo(() => [...members].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r) => r.id), [members])
  const firstJoin = members.reduce<string | undefined>((m, r) => (!m || r.created_at < m ? r.created_at : m), undefined)
  const since = useMemo(() => rangeStart(range, now, firstJoin), [range, now, firstJoin])
  const version = members.map((r) => r.mp).join(',')
  const { stats, events, loading } = useStats(range, since, version)
  const solves = useSolves(profile?.mp)
  const meId = profile && !profile.is_guest ? profile.id : undefined

  const passes = useMemo(() => overtakes(racers, events, since), [racers, events, since])
  const gap = useMemo(() => gapToNext(racers, meId), [racers, meId])
  const awardList = useMemo(() => (stats ? awards(stats.users, now, range === 'week' ? 3 : 5) : []), [stats, now, range])
  const crewSets = useMemo(() => members.filter((m) => m.id !== profile?.id).map((m) => solves.byUser.get(m.id) ?? new Set<string>()), [members, solves.byUser, profile?.id])
  const crewFirstTries = useMemo(() => Object.values(stats?.first_tries ?? {}), [stats])
  const myFirstTries = useMemo(() => (profile ? (stats?.first_tries[profile.id] ?? {}) : {}), [stats, profile])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-ui text-sm text-zinc-300">📊 How the crew is tracking{loading && <span className="ml-2 text-zinc-500">· updating…</span>}</p>
        <PixelTabs className="w-72" tabs={RANGES} value={range} onChange={setRange} />
      </div>

      <PixelCard title="The race" icon="rocket">
        <RaceChart racers={racers} events={events} since={since} now={now} meId={meId} order={order} />
        <div className="mt-3"><Overtakes list={passes} byId={byId} meId={meId} gap={gap} now={now} /></div>
      </PixelCard>

      <PixelCard title={range === 'week' ? "This week's awards" : range === 'month' ? 'Awards · last 30 days' : 'All-time awards'} icon="trophy">
        {stats ? <Awards list={awardList} byId={byId} meId={meId} empty={EMPTY_AWARDS[range]} /> : <Spinner label="Polishing trophies…" />}
      </PixelCard>

      {stats && (
        <PixelCard title="By the numbers" icon="sparkle">
          <GroupNumbers stats={stats} />
        </PixelCard>
      )}

      <PixelCard title="Rivalries" icon="sword">
        <Rivalries racers={racers} byId={byId} meId={meId} solvesBy={solves.byUser} />
      </PixelCard>

      <PixelCard title="You vs the world" icon="map">
        <VsWorld solved={solves.mine} crewSets={crewSets} myFirstTries={myFirstTries} crewFirstTries={crewFirstTries} />
      </PixelCard>
    </div>
  )
}
