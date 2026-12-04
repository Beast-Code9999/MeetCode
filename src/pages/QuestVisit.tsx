import { useEffect, useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useCrocLook } from '../hooks/useEquipped'
import { useSolves } from '../hooks/useSolves'
import type { SideProgress } from '../hooks/useSideQuests'
import { bugName } from '../lib/bugs'
import { fetchAll } from '../lib/fetchAll'
import { currentLevel, currentWorld, QUEST_LEVEL_IDS, worldStates } from '../lib/questMap'
import { readiness } from '../lib/roadmap'
import { skinPalette } from '../lib/skinPalette'
import { supabase } from '../lib/supabase'
import { PROFILE_COLUMNS, type Profile } from '../lib/types'
import { Journey } from '../components/quest/Journey'
import { CritterAvatar, Chomp } from '../components/pixel/Croc'
import { PixelButton, SpeechBubble } from '../components/pixel/kit'
import { Empty, Spinner } from '../components/ui'

const NONE: string[] = []
const NO_SIDE: SideProgress = {}
const readOnly = async () => 'This is a friend’s map. Open your own chests on yours!'

/** SPEC §30 👀 Visiting a friend's quest map: their journey, their colours, read-only, with your ghost for comparison. */
export default function QuestVisit() {
  const { username = '' } = useParams()
  const { profile: me } = useAuth()
  const mine = useSolves(me?.mp)
  const myLook = useCrocLook(me)
  // everything loaded for one username (stale data from the last visit is ignored, not cleared)
  const [data, setData] = useState<{ key: string; user: Profile | null; solvedAt: Map<string, string> | null; side: SideProgress } | null>(null)
  const fresh = data?.key === username ? data : null
  const user = fresh ? fresh.user : undefined
  const solvedAt = fresh?.solvedAt ?? null
  const side = fresh?.side ?? NO_SIDE
  const look = useCrocLook(user ?? undefined)

  useEffect(() => {
    let cancelled = false
    supabase.from('profiles').select(PROFILE_COLUMNS).eq('username', username).maybeSingle().then(async ({ data }) => {
      if (cancelled) return
      const u = data as unknown as Profile | null
      if (!u) return setData({ key: username, user: null, solvedAt: null, side: NO_SIDE })
      const [rows, sq] = await Promise.all([
        fetchAll<{ problem_id: string; first_ac_at: string }>((from, to) => supabase.from('solves').select('problem_id, first_ac_at').eq('user_id', u.id).order('problem_id').range(from, to)),
        supabase.rpc('get_side_quests_of', { p_user: u.id }),
      ])
      if (cancelled) return
      setData({ key: username, user: u, solvedAt: new Map(rows.map((r) => [r.problem_id, r.first_ac_at])), side: (sq.data ?? {}) as SideProgress })
    })
    return () => {
      cancelled = true
    }
  }, [username])

  const solved = useMemo(() => new Set(solvedAt?.keys() ?? []), [solvedAt])
  const worlds = useMemo(() => worldStates(solved), [solved])
  const cw = currentWorld(worlds)
  const here = currentLevel(cw)
  // your ghost: where you'd stand on your own map
  const pins = useMemo(() => {
    if (!me || mine.loading) return []
    const yw = currentWorld(worldStates(mine.mine))
    const yl = currentLevel(yw)
    return yl ? [{ id: `ghost-${me.id}`, username: 'You', look: myLook, at: yl.index, world: yw.quest.id, ghost: true }] : []
  }, [me, mine.loading, mine.mine, myLook])

  if (me?.username && me.username === username) return <Navigate to="/" replace />
  if (user === null) return <Empty>No critter called “{username}” in this billabong.</Empty>
  if (!user || !solvedAt) return <Spinner label={`Unrolling ${username}'s map…`} />

  const name = user.username ?? username
  const pal = skinPalette(look.skin, look.species)
  const tint = pal.G ?? '#5cc531'
  const theirs = QUEST_LEVEL_IDS.filter((id) => solved.has(id)).length
  const yours = QUEST_LEVEL_IDS.filter((id) => mine.mine.has(id)).length
  const diff = yours - theirs
  const r = readiness(solved)
  const allDone = worlds.every((w) => w.cleared)
  const line = allDone
    ? `${name} has cleared every world. Bow to the champion! 👑`
    : here?.boss
      ? `This is ${name}'s turf. They're stuck at the boss of ${cw.quest.name}: ${cw.quest.bossName}! 😬`
      : `This is ${name}'s turf. They're in World ${cw.index + 1}, ${cw.quest.name}, squashing ${here ? bugName(here.id) : 'Bugs'}.`
  const compare = mine.loading ? '' : diff > 0 ? `You're ${diff} level${diff === 1 ? '' : 's'} ahead of ${name}. 😎` : diff < 0 ? `${name} is ${-diff} level${diff === -1 ? '' : 's'} ahead. Catch up!` : `You and ${name} have cleared the same number of levels. 👀`

  return (
    <main className="mx-auto max-w-[1300px] space-y-3 p-3 pb-24 md:pb-6">
      <section className="flex items-end gap-2">
        <Chomp pose="wink" scale={2} />
        <SpeechBubble tail="left" className="mb-4 max-w-xl text-sm">{line} <span className="text-amber-700 sm:hidden">{compare} </span><span className="text-zinc-500">Your faded twin shows where you'd be.</span></SpeechBubble>
      </section>

      <div className="rounded-3xl p-1.5" style={{ background: `${tint}22`, outline: `3px dashed ${tint}88`, outlineOffset: 2 }}>
        <Journey worlds={worlds} displaySolved={solved} queue={NONE} onShown={() => {}} victoryId={null} look={look} side={side} onClaim={readOnly}
          visitor={{ name, solvedAt }} pins={pins}
          // the visitor banner (sticky with the world strip): unmistakably not your map
          header={
          <motion.div initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-1 mb-1 flex items-center gap-2 rounded-2xl px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2"
            style={{ background: `linear-gradient(90deg, ${tint}33, #0c1611ee 55%)`, border: `3px solid ${tint}`, boxShadow: '0 4px 0 #050b07' }} role="banner" aria-label={`Visiting ${name}'s map`}>
            <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} size={44} ring={tint} pose="happy" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-ui text-base font-extrabold text-zinc-50 sm:text-lg">👀 <span className="hidden sm:inline">Visiting </span><span style={{ color: tint }}>{name}</span>'s <span className="hidden sm:inline">billabong</span><span className="sm:hidden">map</span></p>
              <p className="hidden font-ui text-xs text-zinc-300 sm:block">World {cw.index + 1} · {theirs}/{QUEST_LEVEL_IDS.length} levels · {r.emoji} {r.label} · <span className="text-amber-200">{compare}</span></p>
            </div>
            <PixelButton tone="mango" size="sm" icon="home" to="/" aria-label="Back to my map"><span className="hidden sm:inline">Back to my map</span><span className="sm:hidden">My map</span></PixelButton>
          </motion.div>
          } />
      </div>
    </main>
  )
}
