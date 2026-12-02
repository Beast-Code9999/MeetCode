import { useMemo, useState } from 'react'
import { daysBetween, darwinDate, topLines, type BanterCtx } from '../lib/banter'
import { shownHandle } from '../lib/guest'
import { greeting } from '../lib/quips'
import type { DailyProblem, LeaderRow, Profile } from '../lib/types'
import { useSky } from './useSky'

interface Args {
  profile: Profile | null
  rows: LeaderRow[]
  loading: boolean
  solved: Set<string> | null
  daily: DailyProblem | null
}

/** Chomp's line for the home banner, plus `next()` to hear another one (tap the bubble). */
export function useBanter({ profile, rows, loading, solved, daily }: Args) {
  const sky = useSky()
  const [seed] = useState(() => Math.floor(Math.random() * 1000))
  const [taps, setTaps] = useState(0)
  const name = shownHandle(profile?.username) ?? 'mate'

  const lines = useMemo(() => {
    if (!profile || loading || !solved) return { best: [greeting(name)], more: [] }
    const now = new Date()
    const today = darwinDate(now)
    const board = [...rows].sort((a, b) => b.mp - a.mp)
    const i = board.findIndex((r) => r.id === profile.id)
    // guests aren't on the board: place them where they'd land
    const at = i >= 0 ? i : board.filter((r) => r.mp > profile.mp).length
    const rank = i >= 0 || profile.is_guest ? at + 1 : 0
    const above = at > 0 ? board[at - 1] : undefined
    const below = board[i >= 0 ? i + 1 : at]
    const weekTop = [...rows].sort((a, b) => b.week_mp - a.week_mp)[0]
    const me = board[i]
    const rival = profile.rival_id ? rows.find((r) => r.id === profile.rival_id) : undefined
    const ctx: BanterCtx = {
      name,
      hour: now.getHours() + now.getMinutes() / 60,
      weekday: new Date(today).getUTCDay(),
      weather: sky.weather,
      season: sky.season,
      mp: profile.mp,
      streak: profile.streak,
      bestStreak: profile.best_streak,
      freezes: profile.freezes,
      coins: profile.coins,
      prestige: profile.prestige,
      solved: solved.size,
      weekMp: me?.week_mp ?? 0,
      idleDays: profile.last_active_day ? Math.max(0, daysBetween(profile.last_active_day, today)) : null,
      isGuest: profile.is_guest,
      rank,
      total: board.length + (i < 0 && profile.is_guest ? 1 : 0),
      above: above && { username: above.username, mp: above.mp },
      below: below && { username: below.username, mp: below.mp },
      rival: rival && { username: rival.username, mp: rival.mp },
      weekLeader: weekTop && { username: weekTop.username, mp: weekTop.mp, weekMp: weekTop.week_mp },
      daily: daily ? { title: daily.title, difficulty: daily.difficulty, solved: solved.has(daily.problem_id) } : undefined,
    }
    return topLines(ctx)
  }, [profile, rows, loading, solved, daily, name, sky.weather, sky.season])

  // Lead with one of the most relevant lines; each tap moves on (best ones first, then the rest).
  const all = [...lines.best, ...lines.more]
  const first = seed % Math.max(1, lines.best.length)
  const line = all[(first + taps) % all.length] ?? `G'day ${name}!`
  return { line, next: () => setTaps((t) => t + 1), count: all.length }
}
