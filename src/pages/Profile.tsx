import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useGuest } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useToasts } from '../hooks/useToasts'
import { useNow } from '../hooks/useNow'
import { badgeMeta, BADGES } from '../lib/badges'
import { frame, PANEL_DARK } from '../lib/frame'
import { QUESTS, problemTitle } from '../lib/problems'
import { tierFor, tierIndex, TIERS } from '../lib/ranking'
import { TIER_HATS } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import { PROFILE_COLUMNS, type Duel, type Profile as ProfileT } from '../lib/types'
import { CommentThread } from '../components/CommentThread'
import { Heatmap } from '../components/Heatmap'
import { MpChart } from '../components/MpChart'
import { PlayerName } from '../components/PlayerName'
import { SocialActions } from '../components/SocialActions'
import { StreakFlame } from '../components/StreakFlame'
import { TierBadge } from '../components/TierBadge'
import { Critter, CritterAvatar } from '../components/pixel/Croc'
import { Arcade, Chip, PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { SwampScene } from '../components/pixel/SwampScene'
import { Empty, Modal, Spinner } from '../components/ui'

interface H2H { a_wins: number; b_wins: number; draws: number; mp_gap: number; a_first: number; b_first: number }
interface BadgeRow { badge: string; earned_at: string; pinned: boolean }
interface Extras { activity: { d: string; n: number }[]; hypes_received: number; hypes_week: number; guestbook: number }

export default function Profile() {
  const { username = '' } = useParams()
  const { profile: me, refreshProfile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { byId } = useLeaderboard()
  const { push } = useToasts()
  const [user, setUser] = useState<ProfileT | null | undefined>(undefined)
  const [badges, setBadges] = useState<BadgeRow[]>([])
  const [events, setEvents] = useState<{ delta: number; reason: string; created_at: string }[]>([])
  const [medals, setMedals] = useState({ gold: 0, silver: 0, bronze: 0 })
  const [quests, setQuests] = useState<Set<string>>(new Set())
  const [extras, setExtras] = useState<Extras | null>(null)
  const [h2hRival, setH2hRival] = useState<H2H | null>(null)
  const [h2hMe, setH2hMe] = useState<H2H | null>(null)
  const [ledger, setLedger] = useState<Duel[]>([])
  const [prestigeOpen, setPrestigeOpen] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const look = useCrocLook(user ?? undefined)
  const now = useNow(60_000)

  useEffect(() => {
    let cancelled = false
    supabase.from('profiles').select(PROFILE_COLUMNS).eq('username', username).maybeSingle().then(async ({ data }) => {
      if (cancelled) return
      const u = data as unknown as ProfileT | null
      setUser(u)
      if (!u) return
      const [b, ev, sr, qp, ex] = await Promise.all([
        supabase.from('badges').select('badge, earned_at, pinned').eq('user_id', u.id).order('earned_at'),
        supabase.from('mp_events').select('delta, reason, created_at').eq('user_id', u.id).order('created_at').limit(1000),
        supabase.from('season_results').select('place').eq('user_id', u.id).lte('place', 3),
        supabase.from('quests_progress').select('quest_id').eq('user_id', u.id),
        supabase.rpc('get_profile_extras', { p_user: u.id, p_days: 140 }),
      ])
      if (cancelled) return
      setBadges((b.data ?? []) as BadgeRow[])
      setEvents(ev.data ?? [])
      const places = (sr.data ?? []).map((r) => r.place as number)
      setMedals({ gold: places.filter((p) => p === 1).length, silver: places.filter((p) => p === 2).length, bronze: places.filter((p) => p === 3).length })
      setQuests(new Set((qp.data ?? []).map((q) => q.quest_id as string)))
      setExtras(ex.data as Extras)
      if (u.rival_id) supabase.rpc('get_h2h', { p_a: u.id, p_b: u.rival_id }).then(({ data: h }) => !cancelled && setH2hRival(h as H2H))
      else setH2hRival(null)
      if (me && me.id !== u.id) supabase.rpc('get_h2h', { p_a: me.id, p_b: u.id }).then(({ data: h }) => !cancelled && setH2hMe(h as H2H))
      if (me && me.id === u.id)
        supabase.from('duels').select('*').eq('status', 'finished').not('wager', 'is', null).not('winner', 'is', null).then(({ data: d }) => {
          if (!cancelled) setLedger(((d ?? []) as Duel[]).filter((x) => !(x.wager_paid_by_winner_confirmed && x.wager_paid_by_loser_confirmed)))
        })
    })
    return () => {
      cancelled = true
    }
  }, [username, me, version])

  if (user === undefined) return <Spinner label="Finding that critter…" />
  if (user === null) return <Empty>No critter called “{username}” in this billabong.</Empty>

  const isMe = me?.id === user.id
  const stats = byId.get(user.id)
  const rival = user.rival_id ? byId.get(user.rival_id) : undefined
  const pinned = badges.filter((b) => b.pinned)
  const titleActive = user.title && (!user.title_expires_at || new Date(user.title_expires_at) > new Date())
  const tIdx = tierIndex(user.mp)

  const togglePin = async (b: BadgeRow) => {
    if (!isMe) return
    const { error } = await supabase.rpc('pin_badge', { p_badge: b.badge, p_pinned: !b.pinned })
    if (error) push({ croc: 'wow', title: 'Pin', body: error.message })
    reload()
  }
  const makeRival = async () => {
    if (isGuest) return openSignup('pick a rival')
    const { error } = await supabase.rpc('set_rival', { p_rival: user.id })
    if (error) push({ croc: 'wow', title: 'Rival', body: error.message })
    else push({ tone: 'success', croc: 'angry', title: `${user.username} is now your rival 😤` })
    void refreshProfile()
  }
  const confirmPaid = async (d: Duel) => {
    const { error } = await supabase.rpc('confirm_wager', { p_duel: d.id })
    if (error) push({ croc: 'wow', title: 'Ledger', body: error.message })
    reload()
  }
  const doPrestige = async () => {
    const { error } = await supabase.rpc('prestige')
    setPrestigeOpen(false)
    if (error) return push({ croc: 'wow', title: 'Prestige', body: error.message })
    push({ tone: 'celebrate', croc: 'cool', title: 'Prestiged! ⭐', body: 'Back to 1000 MP with a shiny new star.' })
    void refreshProfile()
    reload()
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <SwampScene className="h-auto min-h-56" skin={look.skin} species={look.species} croc={false} seed={user.username?.length ?? 3} caption>
        <div className="flex flex-wrap items-end gap-4 p-4">
          <motion.div initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
            <Critter species={look.species} skin={look.skin} hat={look.hat} pose="happy" scale={2.2} />
          </motion.div>
          <div className="min-w-0 flex-1 pb-1">
            <p className="font-ui text-sm font-bold text-white text-outline">{look.emoji} “{look.critterName}” the {look.speciesName.toLowerCase()}, partner of</p>
            {/* only a guest can ever see a guest's profile: their own (SPEC §25) */}
            <h1 className="text-3xl text-white text-outline">{user.is_guest ? <>you <span className="text-violet-300">(a guest)</span></> : <PlayerName username={user.username ?? ''} prestige={user.prestige} equipped={user.equipped} link={false} />}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {user.is_guest && <Chip tone="violet">👻 Only you can see this page</Chip>}
              <span className="rounded-full bg-zinc-950/75 px-2.5 py-0.5"><TierBadge mp={user.mp} /></span>
              {titleActive && <Chip tone="mango">{user.title}</Chip>}
            </div>
            {user.status && <SpeechBubble className="mt-2 inline-block text-xs">{user.status}</SpeechBubble>}
          </div>
          <div className="text-right">
            <Arcade className="text-2xl text-amber-300 text-outline">{user.mp} MP</Arcade>
            <div className="mt-1 flex justify-end rounded-full bg-zinc-950/75 px-2.5 py-0.5"><StreakFlame streak={user.streak} freezes={user.freezes} /></div>
          </div>
        </div>
      </SwampScene>

      <div className="flex flex-wrap items-center gap-2">
        {!isMe && stats && <SocialActions user={stats} size="md" />}
        {!isMe && me?.rival_id !== user.id && <PixelButton tone="danger" icon="sword" onClick={() => void makeRival()}>Make rival</PixelButton>}
        {!isMe && me?.rival_id === user.id && <Chip tone="danger">😤 Your rival</Chip>}
        {isMe && tierFor(user.mp).name === 'MeetCode Legend' && <PixelButton tone="mango" icon="star" onClick={() => setPrestigeOpen(true)}>Prestige</PixelButton>}
        {isMe && <PixelButton tone="stone" icon="hammer" to="/settings">Customise critter</PixelButton>}
        {isMe && user.is_guest && <PixelButton tone="mango" icon="star" onClick={() => openSignup()}>Save my progress</PixelButton>}
      </div>

      <PixelCard title="Evolution" icon="egg">
        <div className="no-scrollbar flex items-end gap-2 overflow-x-auto pb-1">
          {TIERS.map((t, i) => (
            <div key={t.name} className="flex shrink-0 flex-col items-center gap-1">
              <div className={i === tIdx ? 'animate-bob' : ''}>
                <CritterAvatar species={look.species} skin={look.skin} hat={TIER_HATS[i]} size={i === tIdx ? 72 : 54} pose={i === tIdx ? 'happy' : 'idle'} dim={i > tIdx} ring={i === tIdx ? '#ffc53d' : null} />
              </div>
              <span className={`font-ui text-[11px] ${i === tIdx ? t.color : i < tIdx ? 'text-zinc-300' : 'text-zinc-600'}`}>{t.name}</span>
              <span className="font-ui text-[10px] text-zinc-500">{t.minMp}</span>
            </div>
          ))}
        </div>
      </PixelCard>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {[
          ['🧩', 'Solved', stats?.solved ?? 0],
          ['⚔️', 'Duels W–L', `${stats?.duel_wins ?? 0}–${stats?.duel_losses ?? 0}`],
          ['👑', 'Crowns', stats?.crowns ?? 0],
          ['🏆', 'Trophies', medals.gold],
          ['🥈🥉', 'Medals', `${medals.silver}·${medals.bronze}`],
          ['🔥', 'Best streak', user.best_streak],
          ['🙌', 'Hypes', extras?.hypes_received ?? 0],
          ['⭐', 'Prestige', user.prestige],
        ].map(([e, l, v]) => (
          <div key={String(l)} className="p-2 text-center" style={frame(PANEL_DARK, 2)}>
            <p className="text-xl">{e}</p>
            <Arcade className="text-base tabular-nums">{v}</Arcade>
            <p className="font-ui text-xs text-zinc-400">{l}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <PixelCard title="Activity" icon="fire">
          <div className="overflow-x-auto">{extras ? <Heatmap days={extras.activity} now={now} /> : <div className="h-28 animate-pulse bg-zinc-950" />}</div>
        </PixelCard>
        <PixelCard title="Badges" icon="trophy" action={isMe && <span className="font-ui text-xs text-zinc-400">tap to pin (max 3)</span>}>
          {pinned.length > 0 && (
            <div className="mb-3 flex gap-2">
              {pinned.map((b) => (
                <motion.div key={b.badge} whileHover={{ rotate: [0, -5, 5, 0] }} className="flex-1 p-2 text-center" style={frame({ edge: '#6b4507', fill: '#3a2a0e', light: '#4d3812', dark: '#2e210b' }, 2)}>
                  <p className="text-3xl">{badgeMeta(b.badge).emoji}</p>
                  <p className="font-ui text-xs font-bold">{badgeMeta(b.badge).name}</p>
                </motion.div>
              ))}
            </div>
          )}
          {badges.length === 0 ? <Empty>No badges yet.</Empty> : (
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7">
              {badges.map((b) => (
                <button key={b.badge} title={`${badgeMeta(b.badge).name}: ${badgeMeta(b.badge).description}`} onClick={() => void togglePin(b)} className="p-1.5 text-2xl" style={frame(b.pinned ? { edge: '#6b4507', fill: '#3a2a0e' } : PANEL_DARK, 2)}>
                  {badgeMeta(b.badge).emoji}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 font-ui text-xs text-zinc-400">{badges.length}/{Object.keys(BADGES).length} collected</p>
        </PixelCard>
      </div>

      <PixelCard title="Skill map" icon="map">
        <div className="flex flex-wrap justify-center gap-1 py-2">
          {QUESTS.map((q, i) => {
            const lit = quests.has(q.id)
            return (
              <div key={q.id} title={`${q.name}${lit ? ' ✓' : ''}`} className={`flex h-20 w-[4.6rem] flex-col items-center justify-center text-center ${i % 2 ? 'mt-10' : ''} ${lit ? 'bg-gradient-to-br from-croc-400 to-billabong-600' : 'bg-zinc-800'}`} style={{ clipPath: 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)' }}>
                <span className={`text-2xl ${lit ? '' : 'opacity-30 grayscale'}`}>{q.emoji}</span>
                <span className="font-ui text-[9px] leading-tight font-bold">{q.name}</span>
              </div>
            )
          })}
        </div>
      </PixelCard>

      {((rival && h2hRival) || h2hMe) && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {rival && h2hRival && <H2HCard title={`😤 vs rival ${rival.username}`} a={user.username ?? ''} b={rival.username} h={h2hRival} />}
          {h2hMe && me && <H2HCard title={`⚔️ You vs ${user.username}`} a="You" b={user.username ?? ''} h={h2hMe} />}
        </div>
      )}

      <PixelCard title={`${isMe ? 'Your' : `${user.username}'s`} guestbook`} icon="book">
        <CommentThread type="profile" target={user.id} ownerId={user.id} placeholder={isMe ? 'Leave yourself a note…' : `Sign ${user.username}'s guestbook…`} emptyText="Nobody's signed yet. Be the first! ✍️" />
      </PixelCard>

      {isMe && (
        <PixelCard title="Debt ledger" icon="coin">
          {ledger.length === 0 ? <Empty emoji="🧾">All square. No unpaid wagers.</Empty> : (
            <ul className="space-y-2">
              {ledger.map((d) => {
                const iWon = d.winner === user.id
                const other = byId.get(d.challenger === user.id ? d.opponent : d.challenger)
                const myFlag = iWon ? d.wager_paid_by_winner_confirmed : d.wager_paid_by_loser_confirmed
                const theirFlag = iWon ? d.wager_paid_by_loser_confirmed : d.wager_paid_by_winner_confirmed
                return (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 p-2 text-sm" style={frame(PANEL_DARK, 2)}>
                    <span className={`font-ui font-bold ${iWon ? 'text-croc-400' : 'text-rose-400'}`}>{iWon ? `${other?.username} owes you` : `You owe ${other?.username}`}</span>
                    <span className="flex-1 text-zinc-200">“{d.wager}” · {problemTitle(d.problem_id)}</span>
                    <span className="font-ui text-xs text-zinc-400">{theirFlag ? `${other?.username} ✓` : `${other?.username} ✗`}</span>
                    <PixelButton size="sm" tone="stone" disabled={myFlag} onClick={() => void confirmPaid(d)}>{myFlag ? 'You ✓' : 'Mark paid ✅'}</PixelButton>
                  </li>
                )
              })}
            </ul>
          )}
        </PixelCard>
      )}

      <PixelCard title="MP history" icon="gem">
        <MpChart events={events} since={user.created_at} />
      </PixelCard>

      <Modal open={prestigeOpen} onClose={() => setPrestigeOpen(false)} title="⭐ Prestige?">
        <p className="text-sm text-zinc-200">Your MP resets to <b>1000</b> and your critter goes back to an egg-shell hat. You gain ⭐×{user.prestige + 1} before your name and an exclusive frame. Badges, crowns, trophies and history are kept.</p>
        <div className="mt-4 flex justify-end gap-2">
          <PixelButton tone="stone" onClick={() => setPrestigeOpen(false)}>Not yet</PixelButton>
          <PixelButton tone="mango" onClick={() => void doPrestige()}>Prestige ⭐</PixelButton>
        </div>
      </Modal>
    </main>
  )
}

function H2HCard({ title, a, b, h }: { title: string; a: string; b: string; h: H2H }) {
  return (
    <PixelCard title={title}>
      <div className="grid grid-cols-3 text-center">
        <div><Arcade className="text-2xl text-croc-400">{h.a_wins}</Arcade><p className="font-ui text-xs text-zinc-400">{a}</p></div>
        <div><Arcade className="text-2xl text-zinc-400">{h.draws}</Arcade><p className="font-ui text-xs text-zinc-400">draws</p></div>
        <div><Arcade className="text-2xl text-rose-400">{h.b_wins}</Arcade><p className="font-ui text-xs text-zinc-400">{b}</p></div>
      </div>
      <p className="mt-3 text-center text-sm text-zinc-200">
        MP gap: <b className={h.mp_gap >= 0 ? 'text-croc-400' : 'text-rose-400'}>{h.mp_gap >= 0 ? '+' : ''}{h.mp_gap}</b> · Solved first: {a} {h.a_first} – {h.b_first} {b}
      </p>
    </PixelCard>
  )
}
