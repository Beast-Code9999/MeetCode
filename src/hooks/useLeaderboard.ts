import { useContext } from 'react'
import { LeaderboardContext } from '../lib/contexts'

export function useLeaderboard() {
  const ctx = useContext(LeaderboardContext)
  if (!ctx) throw new Error('useLeaderboard must be used inside <LeaderboardProvider>')
  return ctx
}
