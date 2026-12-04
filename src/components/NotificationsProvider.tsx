import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { badgeMeta } from '../lib/badges'
import { tierByName } from '../lib/ranking'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import { uniqueTopic } from '../lib/realtime'
import { useAuth } from '../hooks/useAuth'
import { useEquipped } from '../hooks/useEquipped'
import { useToasts } from '../hooks/useToasts'
import { EvolutionOverlay } from './EvolutionOverlay'

interface Notification {
  id: number
  type: string
  payload: Record<string, string | number | null>
  created_at: string
  read_at: string | null
}

/**
 * Private, per-user events (rank-up overlay, quiet rank-down, streak loss, duel invites, badges…).
 * Everything here is shown to the user only — never broadcast (SPEC §4, §5).
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { profile, refreshProfile } = useAuth()
  const { push } = useToasts()
  const navigate = useNavigate()
  const uid = profile?.id
  const style = useEquipped(profile?.equipped)
  const [rankUp, setRankUp] = useState<string | null>(null)
  const seen = useRef(new Set<number>())

  const respond = useCallback(
    async (duelId: string, accept: boolean) => {
      const { error } = await supabase.rpc('respond_duel', { p_duel: duelId, p_accept: accept })
      if (error) push({ tone: 'error', emoji: '⚔️', title: 'Duel', body: error.message })
      else if (accept) navigate(`/duel/${duelId}`)
    },
    [navigate, push],
  )

  const handle = useCallback(
    (n: Notification, live: boolean) => {
      if (seen.current.has(n.id)) return
      seen.current.add(n.id)
      const p = n.payload
      switch (n.type) {
        case 'rank_up':
          if (live) setTimeout(() => setRankUp(String(p.tier)), 1200)
          break
        case 'rank_down':
          push({ croc: 'sad', title: `Back to ${p.tier} ${tierByName(String(p.tier))?.emoji ?? ''}`, body: 'Even salties lose a scrap. Go get it back. 💪' })
          break
        case 'streak_lost':
          play('sad_trombone')
          push({ croc: 'sad', title: `Your ${p.streak}-day streak ended`, body: 'Wah wah wahhh. Start a new one today.' })
          break
        case 'freeze_used':
          push({ emoji: '🧊', title: 'Streak Freeze used', body: `Your 🔥 ${p.streak} streak survived.` })
          break
        case 'badge': {
          const b = badgeMeta(String(p.badge))
          play('badge')
          push({ tone: 'shine', emoji: b.emoji, title: `Badge unlocked: ${b.name}`, body: b.description })
          break
        }
        case 'duel_invite':
          if (!live) break
          play('duel_start')
          push({
            tone: 'celebrate',
            emoji: '⚔️',
            title: `${p.from} challenges you!`,
            body: `${p.difficulty} duel${p.wager ? ` · wager: “${p.wager}”` : ''} · 10 min to answer`,
            actions: [
              { label: 'Decline', onClick: () => void respond(String(p.duel_id), false) },
              { label: 'Accept ⚔️', primary: true, onClick: () => void respond(String(p.duel_id), true) },
            ],
          })
          break
        case 'duel_accepted':
          if (live) {
            play('duel_start')
            navigate(`/duel/${p.duel_id}`)
          }
          break
        case 'duel_declined':
          push({ emoji: '🐔', title: `${p.by} declined your duel` })
          break
        case 'rival_overtake':
          push({ tone: 'error', emoji: '😤', title: `${p.rival} overtook you!`, body: `They're ${p.gap} MP ahead now.` })
          break
        case 'crown_lost':
          push({ tone: 'error', emoji: '👑', title: `${p.thief} stole your crown`, body: `on ${p.title} (−15 MP)` })
          break
        case 'bounty_claimed':
          push({ emoji: '💰', title: `${p.by} claimed your bounty`, body: `${p.amount} MP on ${p.title}` })
          break
        case 'bounty_expired':
          push({ emoji: '💰', title: 'Bounty expired', body: `${p.stake} MP refunded (${p.title})` })
          break
        case 'pass_level':
          play('coin')
          push({ tone: 'success', emoji: '🎟️', title: `Season Pass level ${p.level}!`, body: 'Claim your reward on the Pass page.' })
          break
        case 'season_place':
          push({ tone: 'celebrate', emoji: ['🏆', '🥈', '🥉'][Number(p.place) - 1], title: `Week ${p.week}: #${p.place}`, body: `+${p.mp} MP this week` })
          break
        case 'arena_cancelled':
          push({ emoji: '🏟️', title: 'Battle Royale cancelled', body: 'Not enough players showed up (min 3).' })
          break
        case 'hype':
          play('hype')
          push({ tone: 'celebrate', croc: 'happy', title: `${p.from} hyped you! 🙌`, body: `${p.reason ? `“${p.reason}” · ` : ''}${p.xp ? `+${p.xp} XP` : 'Good vibes only'}` })
          break
        case 'nudge':
          play('boop')
          push({ croc: 'wow', title: `${p.from} nudged you 👉`, body: Number(p.streak) > 0 ? `Your 🔥${p.streak} streak ends at midnight. Solve one and you both get +10 XP!` : 'Solve something today and you both get +10 XP!', actions: [{ label: 'Solve one', primary: true, onClick: () => navigate('/problems') }] })
          break
        case 'nudge_paid':
          play('mission')
          push({ tone: 'success', croc: 'chomp', title: `Your nudge worked! ${p.who} is coding`, body: '+10 XP for both of you' })
          break
        case 'access_request':
          play('pop')
          push({ emoji: '🚪', title: `${p.from} wants to join`, body: String(p.note ?? ''), actions: [{ label: 'Review', primary: true, onClick: () => navigate('/admin') }] })
          break
        case 'access_approved':
          play('rankup')
          push({ tone: 'celebrate', croc: 'happy', title: "You're in! Welcome to the swamp 🎉", body: 'Hatch a few problems and say g\'day in Swamp Chat.', actions: [{ label: 'Say g\'day', primary: true, onClick: () => navigate('/chat') }] })
          break
        case 'den_like':
          play('coin')
          push({ tone: 'celebrate', emoji: '🏠', title: `${p.from} thinks your den is cosy! 🔥`, body: '+5 coins', actions: [{ label: 'Open den', primary: true, onClick: () => navigate('/den') }] })
          break
        case 'mention':
          play('pop')
          push({ emoji: '💬', title: `${p.by} mentioned you`, body: String(p.snippet ?? ''), actions: [{ label: 'Open', primary: true, onClick: () => navigate(p.kind === 'chat' ? (String(p.room).startsWith('meet:') ? `/meet/${String(p.room).slice(5)}` : '/chat') : '/') }] })
          break
        case 'comment':
          play('pop')
          push({ emoji: '💬', title: `${p.by} commented`, body: String(p.snippet ?? ''), actions: p.problem_id ? [{ label: 'View', primary: true, onClick: () => navigate(`/problem/${p.problem_id}?tab=solutions`) }] : undefined })
          break
        case 'guestbook':
          play('pop')
          push({ emoji: '📖', title: `${p.by} signed your guestbook`, body: String(p.snippet ?? '') })
          break
      }
      if (n.type !== 'rank_up') void refreshProfile()
    },
    [push, navigate, respond, refreshProfile],
  )

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    // Things that happened while offline (e.g. the nightly streak job) — shown once.
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', uid)
      .is('read_at', null)
      .gte('created_at', new Date(Date.now() - 3 * 86400_000).toISOString())
      .order('created_at')
      .then(({ data }) => {
        if (cancelled || !data?.length) return
        for (const n of data as Notification[]) handle(n, false)
        // Builders are lazy — .then() is what actually sends the request.
        supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', data.map((n) => n.id)).then(() => {})
      })
    // Pending duel challenges.
    supabase
      .from('duels')
      .select('id, challenger, difficulty, wager, created_at')
      .eq('opponent', uid)
      .eq('status', 'pending')
      .gte('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
      .then(async ({ data }) => {
        if (cancelled || !data) return
        for (const d of data) {
          const { data: who } = await supabase.from('profiles').select('username').eq('id', d.challenger).single()
          handle({ id: -Date.parse(d.created_at), type: 'duel_invite', created_at: d.created_at, read_at: null,
            payload: { duel_id: d.id, from: who?.username ?? 'Someone', difficulty: d.difficulty, wager: d.wager } }, true)
        }
      })

    const channel = supabase
      .channel(uniqueTopic(`notifications:${uid}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (payload) => {
        const n = payload.new as Notification
        handle(n, true)
        supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id).then(() => {})
      })
      .subscribe()
    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [uid, handle])

  return (
    <>
      {children}
      <EvolutionOverlay tierName={rankUp} species={profile?.croc?.species} skin={profile?.croc?.skin} onClose={() => setRankUp(null)} confettiEmoji={style.confetti} sound={style.rankupSound} />
    </>
  )
}
