import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Chomp } from './pixel/Croc'
import { PixelBar } from './pixel/kit'

interface GoalStatus { target: number; progress: number; completed: boolean; mvp: { username: string; count: number } | null; mine: number; guest?: boolean }

/** SPEC §17 co-op weekly goal: feed the Mega Croc together. */
export function GroupGoal({ version = 0 }: { version?: number }) {
  const [g, setG] = useState<GoalStatus | null>(null)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('group_goal_status').then(({ data }) => {
      if (!cancelled && data) setG(data as GoalStatus)
    })
    return () => {
      cancelled = true
    }
  }, [version])
  if (!g) return <div className="h-20 animate-pulse bg-zinc-950" />
  const done = g.progress >= g.target
  return (
    <div>
      <div className="flex items-end gap-2">
        <Chomp pose={done ? 'happy' : g.progress / g.target > 0.5 ? 'idle' : 'sad'} hat={done ? 'party' : null} scale={1.4} chomping={done} />
      </div>
      <PixelBar value={g.progress / g.target} tone={done ? 'billabong' : 'croc'} segments={g.target <= 20 ? g.target : 10} label={done ? 'STUFFED! 🎉' : `${g.progress} / ${g.target} solves`} className="mt-1" />
      <p className="mt-1.5 text-xs text-zinc-400">
        {done ? 'The Mega Croc is full! ' : 'Feed the Mega Croc together this week. '}Everyone who chips in gets +30 MP & 100 XP.
        <br />{g.guest ? <>👻 Guest solves don't feed it yet. Sign up and yours will!</> : <>You fed it <b className="text-zinc-200">{g.mine}</b></>}{g.mvp && <> · MVP <b className="text-amber-300">{g.mvp.username}</b> ({g.mvp.count})</>}
      </p>
    </div>
  )
}
