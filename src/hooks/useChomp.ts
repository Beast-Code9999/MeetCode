import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChatMessage } from '../lib/chat'
import { chompPosts, chompReply, parseChomp, type ChompPost, type ReplyCtx, type TodaySolve } from '../lib/chomp'
import { fetchAll } from '../lib/fetchAll'
import { play } from '../lib/sfx'
import { getProblem } from '../lib/problems'
import { nextUp, TOPIC } from '../lib/roadmap'
import { supabase } from '../lib/supabase'
import { darwinDayStart } from '../lib/time'
import { useAuth } from './useAuth'
import { useFeed, useGuest } from './useCtx'
import { useDaily } from './useDaily'
import { useLeaderboard } from './useLeaderboard'
import { useToasts } from './useToasts'

export interface ChompQuiz {
  id: number
  kind: 'quiz' | 'output'
  question: string
  code: string | null
  lang: 'python' | 'javascript' | null
  options: string[]
  mine: { choice: number; correct: boolean } | null
  answer: number | null
  explain: string | null
  answers: number
  right: number
  winner: string | null
}
export interface ChompToday {
  day: string
  quiz: ChompQuiz | null
  dare: { target: number; solvers: string[]; claimed: boolean; coins: number }
}

const REFRESH_MS = 30_000

/** SPEC §32 Chomp's brain on the client: today's solves (his eyes), his games (quiz + dare), and @chomp replies. */
export function useChomp(enabled: boolean) {
  const { profile, refreshProfile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { rows } = useLeaderboard()
  const { events } = useFeed()
  const daily = useDaily()
  const { push } = useToasts()
  const uid = profile?.id
  const [solves, setSolves] = useState<TodaySolve[]>([])
  const [today, setToday] = useState<ChompToday | null>(null)
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  // refetch on a timer, and whenever something happens in the game (a new feed event)
  const latestEvent = events[0]?.id
  useEffect(() => {
    if (!enabled || !uid) return
    let cancelled = false
    const since = darwinDayStart().toISOString()
    void supabase.from('solves').select('user_id, problem_id, first_ac_at').gte('first_ac_at', since).limit(1000).then(({ data }) => {
      if (!cancelled && data) setSolves(data as TodaySolve[])
    })
    void supabase.rpc('chomp_today').then(({ data }) => {
      if (!cancelled && data) setToday(data as ChompToday)
    })
    const t = setTimeout(refresh, REFRESH_MS)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [enabled, uid, tick, latestEvent, refresh])

  const answer = useCallback(async (choice: number) => {
    if (isGuest) return openSignup("play Chomp's quiz")
    const { data, error } = await supabase.rpc('answer_chomp_quiz', { p_choice: choice })
    if (error) return push({ croc: 'wow', title: 'Quiz', body: error.message })
    const r = data as { correct: boolean; first: boolean; coins: number }
    play(r.correct ? (r.first ? 'coin' : 'pass') : 'fail')
    if (r.first) push({ tone: 'celebrate', croc: 'happy', title: 'First right answer! 🧠', body: `+${r.coins} coins and +10 XP` })
    refresh()
    void refreshProfile()
  }, [isGuest, openSignup, push, refresh, refreshProfile])

  const claimDare = useCallback(async () => {
    const { data, error } = await supabase.rpc('claim_chomp_dare')
    if (error) return push({ croc: 'wow', title: "Chomp's dare", body: error.message })
    play('coin')
    push({ tone: 'celebrate', croc: 'chomp', title: 'Dare complete! 🎯', body: `+${(data as { coins: number }).coins} coins. Teamwork!` })
    refresh()
    void refreshProfile()
  }, [push, refresh, refreshProfile])

  /** after you send "@chomp …", Chomp answers (once, stored for everyone) */
  const ask = useCallback(async (messageId: number, body: string) => {
    const cmd = parseChomp(body)
    if (!cmd || !profile?.username) return
    const mine = await fetchAll<{ problem_id: string }>((from, to) => supabase.from('solves').select('problem_id').eq('user_id', profile.id).order('problem_id').range(from, to))
    const solved = new Set(mine.map((r) => r.problem_id))
    const dp = daily ? getProblem(daily.problem_id) : undefined
    const topic = dp?.topic ? TOPIC.get(dp.topic) : undefined
    const nx = nextUp(solved)
    const ctx: ReplyCtx = {
      me: { id: profile.id, username: profile.username, mp: profile.mp, streak: profile.streak, solved: solved.size },
      crew: rows,
      daily,
      dailyDone: !!daily && solved.has(daily.problem_id),
      dailyTopic: topic ? { name: topic.name, blurb: topic.blurb } : null,
      next: nx ? { id: nx.id, title: nx.title, topic: TOPIC.get(nx.topic ?? '')?.name ?? '' } : null,
      seed: String(messageId),
    }
    // a beat, so it feels like he's thinking
    await new Promise((r) => setTimeout(r, 700))
    const { error } = await supabase.rpc('chomp_reply', { p_to: messageId, p_body: chompReply(cmd, ctx) })
    if (error && !/already answered/.test(error.message)) push({ croc: 'sad', title: 'Chomp is napping', body: error.message })
  }, [profile, daily, rows, push])

  return { solves, today, refresh, answer, claimDare, ask, daily, rows, events }
}

export type Chomp = ReturnType<typeof useChomp>

const NONE: ChompPost[] = []

/** Everything Chomp has said today, for this room's messages (only Swamp Chat has him). */
export function useChompPosts(chomp: Chomp | undefined, messages: ChatMessage[] | null, now: number): ChompPost[] {
  const lastAt = useMemo(() => {
    for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) if (!messages![i].deleted) return messages![i].created_at
    return null
  }, [messages])
  return useMemo(
    () => (chomp ? chompPosts({ daily: chomp.daily, solves: chomp.solves, crew: chomp.rows, events: chomp.events, lastMessageAt: lastAt, now }) : NONE),
    [chomp, lastAt, now],
  )
}
