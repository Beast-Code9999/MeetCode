import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { FeedEvent } from './feed'
import type { Cosmetic, LeaderRow, Profile } from './types'

export interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** SPEC §25: playing as a guest (anonymous; invisible to everyone else until they sign up) */
  isGuest: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
  /** start a guest session; resolves to an error message, or null on success */
  continueAsGuest: () => Promise<string | null>
  /** a guest can't log back in, so leaving guest mode releases the critter for good */
  leaveGuest: () => Promise<void>
}
export const AuthContext = createContext<AuthState | null>(null)

export interface GuestState {
  isGuest: boolean
  /** open the "save your critter" sheet; `reason` completes "Sign up to …" */
  openSignup: (reason?: string) => void
}
export const GuestContext = createContext<GuestState | null>(null)

export interface LeaderboardState {
  rows: LeaderRow[]
  byId: Map<string, LeaderRow>
  loading: boolean
  refresh: () => void
}
export const LeaderboardContext = createContext<LeaderboardState | null>(null)

export interface Toast {
  id: number
  title: string
  body?: string
  emoji?: string
  tone?: 'info' | 'success' | 'error' | 'celebrate' | 'shine'
  /** show Chomp's face in this pose instead of the emoji */
  croc?: import('../components/pixel/Croc').Pose
  actions?: { label: string; onClick: () => void; primary?: boolean }[]
  duration?: number
}
export interface ToastState {
  push: (t: Omit<Toast, 'id'>) => number
  dismiss: (id: number) => void
}
export const ToastContext = createContext<ToastState | null>(null)

export interface CosmeticsState {
  byId: Map<string, Cosmetic>
  owned: Set<string>
  refreshOwned: () => void
}
export const CosmeticsContext = createContext<CosmeticsState | null>(null)

export interface FeedState {
  events: FeedEvent[]
  reactions: Map<number, Map<string, string>> // event id → user id → emoji
  react: (eventId: number, emoji: string) => Promise<void>
}
export const FeedContext = createContext<FeedState | null>(null)

export interface PresenceEntry {
  user_id: string
  username: string
  problem_id?: string | null
  activity?: string | null
  room?: string | null
}
export interface Cheer {
  from: string
  emoji: string
  id: number
}
export interface PresenceState {
  online: PresenceEntry[]
  setActivity: (problemId: string | null, activity?: string | null, room?: string | null) => void
  /** send a live cheer (floating emoji) to someone who's online */
  cheer: (toUserId: string, emoji: string) => void
  cheers: Cheer[]
}
export const PresenceContext = createContext<PresenceState | null>(null)

/** SPEC §31 Swamp Chat follows you around: unread count + pop-ups on other pages. */
export interface ChatPingState {
  unread: number
  /** the last Swamp Chat message id you've seen (null until known) */
  lastSeenId: number | null
  markSeen: (id: number) => void
}
export const ChatPingContext = createContext<ChatPingState | null>(null)
