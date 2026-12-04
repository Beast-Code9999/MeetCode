import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useBanter } from '../hooks/useBanter'
import { useDaily } from '../hooks/useDaily'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useSolves } from '../hooks/useSolves'
import { useCosmetics } from '../hooks/useCtx'
import { crocLook } from '../lib/cosmetics'
import { bugName } from '../lib/bugs'
import { shownHandle } from '../lib/guest'
import { currentLevel, currentWorld, newlyCleared, QUEST_LEVEL_IDS, worldStates } from '../lib/questMap'
import { readiness } from '../lib/roadmap'
import { DailyCard } from '../components/DailyCard'
import { GuestBanner } from '../components/GuestBanner'
import { MiniLeaderboard } from '../components/MiniLeaderboard'
import { MissionsCard } from '../components/MissionsCard'
import { OnlineList } from '../components/OnlineList'
import { YourCard } from '../components/YourCard'
import { ChompIntro } from '../components/quest/ChompIntro'
import { Journey } from '../components/quest/Journey'
import { CoinShower } from '../components/CoinShower'
import { useSideQuests } from '../hooks/useSideQuests'
import { useToasts } from '../hooks/useToasts'
import { play } from '../lib/sfx'
import type { SideQuest } from '../lib/problems'
import { Link } from 'react-router-dom'
import { Chomp } from '../components/pixel/Croc'
import { Arcade, PixelBar, PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { Spinner } from '../components/ui'

const read = (k: string): Set<string> | null => {
  try {
    const v = localStorage.getItem(k)
    return v ? new Set(JSON.parse(v) as string[]) : null
  } catch {
    return null
  }
}
const write = (k: string, s: Set<string>) => {
  try {
    localStorage.setItem(k, JSON.stringify([...s]))
  } catch {
    /* private mode */
  }
}

/** SPEC §28 The home page: the quest map is the main event; the leaderboard is a side panel. */
export default function QuestHome() {
  const { profile, isGuest } = useAuth()
  const look = useCrocLook(profile)
  const { rows, loading } = useLeaderboard()
  // refetch when anyone's MP moves (so mates walk along your map too), not just yours
  const solves = useSolves(rows.reduce((s, r) => s + r.mp * 7 + r.solved, profile?.mp ?? 0))
  const daily = useDaily()
  const { push } = useToasts()
  const [params, setParams] = useSearchParams()
  const solved = solves.mine
  const ready = !solves.loading && !!profile

  // what the player has already watched being cleared (per device); first visit: everything so far
  const seenKey = `meetcode:quest-seen:${profile?.id}`
  const introKey = 'meetcode:quest-intro'
  const [seen, setSeen] = useState<Set<string> | null>(null)
  const [intro, setIntro] = useState(() => read(introKey) === null)
  if (ready && seen === null) {
    // first time on this device: everything so far counts as seen; after a binge (e.g. from the Problems page)
    // only the last few kills get the full celebration
    let s = read(seenKey) ?? new Set(QUEST_LEVEL_IDS.filter((id) => solved.has(id)))
    const fresh = newlyCleared(s, solved)
    if (fresh.length > 4) s = new Set([...s, ...fresh.slice(0, -3)])
    setSeen(s)
  }
  useEffect(() => {
    if (seen) write(seenKey, seen)
  }, [seen, seenKey])

  const pending = useMemo(() => (seen ? newlyCleared(seen, solved) : []), [seen, solved])
  const displaySolved = useMemo(() => new Set([...solved].filter((id) => !pending.includes(id))), [solved, pending])
  const worlds = useMemo(() => worldStates(displaySolved), [displaySolved])
  const queue = pending
  // came straight from the victory screen: skip the fight, go straight to the march
  const victoryId = params.get('victory')
  const onShown = (id: string) => {
    setSeen((s) => new Set([...(s ?? []), id]))
    if (id === victoryId) {
      params.delete('victory')
      setParams(params, { replace: true })
    }
  }
  // §30 friends on your map: each mate stands on the level they're up to (tap to visit their map)
  const { byId: cosmetics } = useCosmetics()
  const [showFriends, setShowFriends] = useState(() => read('meetcode:quest-friends') === null || read('meetcode:quest-friends')!.has('on'))
  const toggleFriends = () => {
    write('meetcode:quest-friends', new Set([showFriends ? 'off' : 'on']))
    setShowFriends(!showFriends)
  }
  const friendPins = useMemo(() => {
    if (!showFriends) return []
    return rows
      .filter((r) => r.id !== profile?.id && !r.is_guest)
      .map((r) => {
        const w = currentWorld(worldStates(solves.byUser.get(r.id) ?? new Set()))
        const l = currentLevel(w)
        return { id: r.id, username: r.username, look: crocLook(r, cosmetics), at: l?.index ?? 0, world: w.quest.id }
      })
  }, [showFriends, rows, profile?.id, solves.byUser, cosmetics])
  const sideQuests = useSideQuests()
  const onClaim = async (q: SideQuest) => {
    const res = await sideQuests.claim(q.id)
    if (res.error) return res.error
    play('chest', 0.5)
    setShower((n) => n + 1)
    push({ tone: 'celebrate', croc: 'happy', title: `${q.emoji} ${q.title} complete!`, body: `+${res.reward!.coins} coins and +${res.reward!.xp} XP. Spend them in the Trading Post.` })
    return null
  }
  const [shower, setShower] = useState(0)
  const allSide = worlds.flatMap((w) => w.quest.sideQuests)
  const sideClaimed = allSide.filter((q) => sideQuests.progress[q.id]?.claimed).length
  const sideReady = allSide.filter((q) => (sideQuests.progress[q.id]?.progress ?? 0) >= q.need && !sideQuests.progress[q.id]?.claimed)

  const banter = useBanter({ profile, rows, loading, solved: solves.loading ? null : solved, daily })
  const r = readiness(solved)
  const cw = currentWorld(worldStates(solved))
  const next = currentLevel(cw)
  const myRank = [...rows].sort((a, b) => b.mp - a.mp).findIndex((x) => x.id === profile?.id) + 1
  const guestRank = isGuest && profile ? 1 + rows.filter((x) => x.mp > profile.mp).length : 0

  if (!profile || !ready || !seen) return <Spinner label="Unrolling the map…" />
  const name = shownHandle(profile.username) ?? 'mate'

  return (
    <main className="mx-auto max-w-[1600px] space-y-3 p-3 pb-24 md:pb-6">
      {shower > 0 && <CoinShower key={shower} seed={shower} />}
      <GuestBanner />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-3">
          <AnimatePresence mode="wait">
            {intro ? (
              <ChompIntro key="intro" name={name} onDone={() => { write(introKey, new Set(['done'])); setIntro(false) }} />
            ) : (
              <section key="hero" className="grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-end gap-2">
                  <Chomp pose="happy" scale={2} walk />
                  <button type="button" onClick={banter.next} className="min-w-0 text-left" title="Tap for another">
                    <SpeechBubble tail="left" className="mb-4 max-w-xl text-sm">{banter.line}</SpeechBubble>
                  </button>
                </div>
                <div className="flex flex-col gap-1.5 md:items-end">
                  {next && !next.solved && (
                    <PixelButton tone={next.boss ? 'hibiscus' : 'mango'} size="lg" icon="sword" to={`/problem/${next.id}`}>
                      {next.boss ? `Boss: ${next.problem.title}` : `Continue: ${next.problem.title}`}
                    </PixelButton>
                  )}
                  <p className="font-ui text-xs text-zinc-400">
                    {cw.quest.emoji} World {cw.index + 1} · {next?.boss ? `👑 ${cw.quest.bossName}` : next ? `🐛 ${bugName(next.id)}` : ''} ·{' '}
                    <button onClick={() => setIntro(true)} className="text-amber-300 hover:underline">How do quests work?</button> ·{' '}
                    <button onClick={toggleFriends} className="text-amber-300 hover:underline" aria-pressed={showFriends}>👥 {showFriends ? 'Hide' : 'Show'} mates on the map</button>
                  </p>
                  <div className="flex w-full items-center gap-2 md:w-72">
                    <span className="text-xl" title={r.label}>{r.emoji}</span>
                    <PixelBar className="flex-1" value={r.done / r.total} height={8} label={`${r.label} · ${r.done}/${r.total}`} />
                  </div>
                </div>
              </section>
            )}
          </AnimatePresence>

          <Journey worlds={worlds} displaySolved={displaySolved} queue={queue} onShown={onShown} victoryId={victoryId} look={look} side={sideQuests.progress} onClaim={onClaim} pins={friendPins} />
        </div>

        <aside className="space-y-4 xl:sticky xl:top-16 xl:max-h-[calc(100vh-5rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
          <YourCard profile={profile} rank={isGuest ? guestRank : myRank} total={rows.length} />
          <PixelCard title="Side quests" icon="chest">
            <p className="text-sm text-zinc-300">Optional challenges in every world: first-try clears, solving in both languages, speedruns and ? blocks. Each opens a 🧰 chest of coins + XP. Coins buy hats, skins, themes and power-ups in the <Link to="/shop" className="font-bold text-amber-300 hover:underline">Trading Post</Link>.</p>
            <PixelBar className="mt-2" value={allSide.length ? sideClaimed / allSide.length : 0} height={8} label={`${sideClaimed}/${allSide.length} chests opened`} />
            {sideReady.length > 0 && (
              <button onClick={() => document.getElementById(`world-${sideReady[0].id.split(':')[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="mt-2 w-full font-ui text-sm font-bold text-amber-300 hover:underline">
                🧰 {sideReady.length} chest{sideReady.length > 1 ? 's' : ''} ready to open →
              </button>
            )}
          </PixelCard>
          <PixelCard title="Leaderboard" icon="trophy" action={<Arcade className="text-[9px] text-croc-300">LIVE</Arcade>}>
            <MiniLeaderboard meId={profile.id} />
            <Link to="/leaderboard?view=stats" className="mt-2 block text-center font-ui text-xs font-bold text-amber-300 hover:underline">📊 Race chart, awards & rivalries →</Link>
          </PixelCard>
          <PixelCard title="Today" icon="clock">
            <DailyCard daily={daily} solved={!!daily && solved.has(daily.problem_id)} />
          </PixelCard>
          <MissionsCard />
          <PixelCard title="Online now" icon="bell">
            <OnlineList />
          </PixelCard>
        </aside>
      </div>
    </main>
  )
}
