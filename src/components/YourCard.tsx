import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { nextTier, PASS_LEVELS, tierFor, tierIndex, XP_PER_LEVEL } from '../lib/ranking'
import { gapToNext } from '../lib/stats'
import { TIER_HATS } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import { darwinDayStart } from '../lib/time'
import type { Profile } from '../lib/types'
import { useGuest } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useNow } from '../hooks/useNow'
import { crocMood } from '../lib/mood'
import { frame, PANEL_DARK } from '../lib/frame'
import { CritterAvatar } from './pixel/Croc'
import { Arcade, PixelBar, PixelCard, SpeechBubble } from './pixel/kit'
import { PixelIcon } from './pixel/PixelIcon'
import { StreakFlame } from './StreakFlame'
import { TierBadge } from './TierBadge'

export function YourCard({ profile, rank, total }: { profile: Profile; rank: number; total: number }) {
  const { byId } = useLeaderboard()
  const { isGuest, openSignup } = useGuest()
  const look = useCrocLook(profile)
  const [today, setToday] = useState(0)
  const tier = tierFor(profile.mp)
  const next = nextTier(profile.mp)
  const progress = next ? (profile.mp - tier.minMp) / (next.minMp - tier.minMp) : 1
  const rival = profile.rival_id ? byId.get(profile.rival_id) : undefined
  const xpInLevel = profile.pass_level >= PASS_LEVELS ? XP_PER_LEVEL : profile.xp % XP_PER_LEVEL
  const titleActive = profile.title && (!profile.title_expires_at || new Date(profile.title_expires_at) > new Date())
  const now = useNow(60_000)
  const mood = crocMood(profile, now)
  // §30 how far to the next spot (members only: guests aren't on the board)
  const gap = isGuest ? null : gapToNext([...byId.values()].filter((r) => !r.is_guest).map((r) => (r.id === profile.id ? { ...r, mp: profile.mp } : r)), profile.id)
  const leader = !isGuest && byId.size > 1 && [...byId.values()].every((r) => r.id === profile.id || r.is_guest || r.mp < profile.mp)

  useEffect(() => {
    let cancelled = false
    supabase.from('mp_events').select('delta').eq('user_id', profile.id).gte('created_at', darwinDayStart().toISOString()).then(({ data }) => {
      if (!cancelled && data) setToday(data.reduce((s, e) => s + (e.delta as number), 0))
    })
    return () => {
      cancelled = true
    }
  }, [profile.id, profile.mp])

  return (
    <PixelCard>
      <div className="flex items-end gap-3">
        <Link to={`/profile/${profile.username}`} className="shrink-0">
          <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} ring={look.ring} badge={look.frameEmoji} pose={mood.pose} size={92} alive />
        </Link>
        <div className="min-w-0 pb-1">
          <p className="truncate font-ui text-xl font-extrabold tracking-tight">{look.critterName}</p>
          {isGuest ? (
            <button onClick={() => openSignup()} className="truncate text-xs font-bold text-violet-300 hover:text-violet-200">👻 Guest · only you can see this</button>
          ) : (
            <p className="truncate text-xs text-zinc-400">@{profile.username}</p>
          )}
          <TierBadge mp={profile.mp} size="sm" />
          {titleActive && <p className="truncate font-ui text-xs text-amber-300">{profile.title}</p>}
        </div>
      </div>
      <SpeechBubble tail="bottom" className="mt-2 mb-1 text-xs">{mood.text}</SpeechBubble>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="p-2" style={frame(PANEL_DARK, 2)}>
          <p className="font-ui text-[11px] text-zinc-400 uppercase">Meet Points</p>
          <Arcade className="text-lg text-amber-300">{profile.mp}</Arcade>
          <p className={`font-ui text-xs ${today > 0 ? 'text-croc-400' : today < 0 ? 'text-rose-400' : 'text-zinc-500'}`}>{today > 0 ? `▲ +${today}` : today < 0 ? `▼ ${today}` : '— 0'} today</p>
        </div>
        {isGuest ? (
          <button onClick={() => openSignup('get on the leaderboard')} className="p-2 text-right transition hover:brightness-125" style={{ ...frame(PANEL_DARK, 2), borderStyle: 'dashed' }}>
            <p className="font-ui text-[11px] text-violet-300 uppercase">You'd be</p>
            <Arcade className="text-lg text-violet-200">#{rank || '–'}</Arcade>
            <p className="font-ui text-xs text-zinc-400">sign up to claim it</p>
          </button>
        ) : (
          <div className="p-2 text-right" style={frame(PANEL_DARK, 2)}>
            <p className="font-ui text-[11px] text-zinc-400 uppercase">Rank</p>
            <Arcade className="text-lg">#{rank || '–'}</Arcade>
            <p className="font-ui text-xs text-zinc-500">of {total}</p>
          </div>
        )}
      </div>

      {(gap || leader) && (
        <Link to="/leaderboard?view=stats" className="mt-2 block rounded-lg bg-zinc-950/60 px-2 py-1.5 font-ui text-xs text-zinc-300 hover:text-zinc-100" title="See the race in 📊 Stats">
          {leader ? <>👑 You're top of the billabong. Don't look back!</> : gap!.gap === 0 ? <>🎯 Level with <b className="text-zinc-100">{gap!.target.username}</b>: {gap!.hint}.</> : <>🎯 <b className="text-amber-300">{gap!.gap} MP</b> behind <b className="text-zinc-100">{gap!.target.username}</b>: {gap!.hint}.</>}
        </Link>
      )}

      <div className="mt-2 flex items-center justify-between px-1">
        <StreakFlame streak={profile.streak} freezes={profile.freezes} />
        <Link to="/shop" className="flex items-center gap-1 font-ui font-bold text-amber-300 tabular-nums"><PixelIcon name="coin" size={16} /> {profile.coins}</Link>
      </div>

      <div className="mt-3 space-y-2">
        <div>
          <div className="mb-0.5 flex items-center justify-between font-ui text-xs text-zinc-300">
            <span>Evolution</span>
            <span className="flex items-center gap-1">
              {next ? <>{next.minMp - profile.mp} MP → <CritterAvatar species={look.species} skin={look.skin} size={22} hat={TIER_HATS[tierIndex(next.minMp)]} bg="transparent" ring="transparent" /></> : 'Max form! 👑'}
            </span>
          </div>
          <PixelBar value={progress} tone="croc" segments={10} height={10} />
        </div>
        <Link to="/pass" className="block">
          <div className="mb-0.5 flex justify-between font-ui text-xs text-zinc-300">
            <span>🎟️ Pass lv {profile.pass_level}</span>
            <span>{profile.pass_level >= PASS_LEVELS ? 'Complete!' : `${xpInLevel}/${XP_PER_LEVEL} XP`}</span>
          </div>
          <PixelBar value={xpInLevel / XP_PER_LEVEL} tone="violet" height={10} />
        </Link>
      </div>

      {rival && (
        <Link to={`/profile/${rival.username}`} className="mt-3 block p-2 text-sm" style={frame({ edge: '#4a1a1c', fill: '#24151a', light: '#2e1a20', dark: '#1c1014' }, 2)}>
          <span className="font-ui text-xs font-bold tracking-wider text-rose-300 uppercase">😤 Rival</span>
          <p className="mt-0.5">
            {rival.mp > profile.mp ? <>You're <b className="text-rose-300">{rival.mp - profile.mp} MP behind</b> {rival.username}</> : rival.mp < profile.mp ? <>You're <b className="text-croc-300">{profile.mp - rival.mp} MP ahead</b> of {rival.username}</> : <>Dead level with {rival.username} 👀</>}
          </p>
        </Link>
      )}
    </PixelCard>
  )
}
