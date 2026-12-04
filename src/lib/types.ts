import type { Difficulty } from './ranking'

export type Equipped = Partial<Record<CosmeticType, string>>
export type CosmeticType = 'editor_theme' | 'name_color' | 'profile_frame' | 'avatar_border' | 'rankup_sound' | 'confetti' | 'croc_skin' | 'croc_hat' | 'app_theme' | 'den'

export interface Cosmetic {
  id: string
  type: CosmeticType
  name: string
  data: { class?: string; color?: string; emoji?: string | string[]; sound?: string; hat?: string; skin?: string; price?: number; base?: string; bg?: string; fg?: string; accent?: string; keyword?: string; string?: string; number?: string; comment?: string; hue?: number; tint?: number; tier?: number; species?: string; art?: string; layer?: string; surface?: 'wall' | 'floor'; key?: string }
  source: string
}

/** profiles.croc: your critter (historic column name; Chomp the croc is the mascot). */
export interface CrocInfo {
  species?: string
  skin?: string
  name?: string
}

export interface Profile {
  id: string
  croc: CrocInfo | null
  status: string | null
  username: string | null
  avatar_url: string | null
  mp: number
  prestige: number
  coins: number
  xp: number
  pass_level: number
  streak: number
  best_streak: number
  freezes: number
  last_active_day: string | null
  rival_id: string | null
  rival_changed_at: string | null
  title: string | null
  title_expires_at: string | null
  shame_opt_out: boolean
  equipped: Equipped
  is_admin: boolean
  /** SPEC §25: playing as a guest (anonymous, invisible to everyone else) */
  is_guest: boolean
  /** SPEC §34 invite-only: real accounts wait for the admin */
  access: Access
  access_requested_at: string | null
  created_at: string
}

export type Access = 'pending' | 'approved' | 'rejected' | 'banned'
/** SPEC §34 an approved member (or the admin): may see and join the social side (chat, presence, live rooms). */
export const isMemberProfile = (p: Pick<Profile, 'is_admin' | 'is_guest' | 'access'> | null | undefined) =>
  !!p && (p.is_admin || (!p.is_guest && p.access === 'approved'))

export const PROFILE_COLUMNS =
  'id, username, avatar_url, mp, prestige, coins, xp, pass_level, streak, best_streak, freezes, last_active_day, rival_id, rival_changed_at, title, title_expires_at, shame_opt_out, equipped, is_admin, is_guest, access, access_requested_at, created_at, croc, status'

/** Row of the `leaderboard` view. */
export interface LeaderRow {
  id: string
  croc: CrocInfo | null
  status: string | null
  last_active_day: string | null
  username: string
  avatar_url: string | null
  mp: number
  prestige: number
  streak: number
  best_streak: number
  freezes: number
  title: string | null
  equipped: Equipped
  created_at: string
  week_mp: number
  duel_wins: number
  duel_losses: number
  crowns: number
  solved: number
  trophies: number
  /** only ever true on your own row, when you're a guest (others never see guests) */
  is_guest?: boolean
}

export interface BreakdownItem {
  key: string
  label: string
  emoji?: string
  value?: number
  pct?: number
  mult?: number
}

/** Return shape of submit_result() (SPEC §20.1). */
export interface SubmitResponse {
  submission_id: string
  passed: boolean
  first_solve: boolean
  mp_delta: number
  old_mp: number
  new_mp: number
  breakdown: BreakdownItem[]
  xp_delta: number
  coins_delta: number
  old_tier: string
  new_tier: string | null
  streak: number
  daily: boolean
  modifier: { key: string; respected: boolean } | null
  badges: string[]
  crown: { status: 'claimed' | 'improved' | 'stolen'; from?: string; mp?: number } | null
  bounties_claimed: { amount: number; poster: string }[]
  quests_completed: string[]
  duel: { status: string; winner: string | null; mp_delta: number } | null
  /** SPEC §25: earned as a guest (counts once they sign up) */
  guest?: boolean
  mystery_box_available: boolean
}

export interface Duel {
  id: string
  challenger: string
  opponent: string
  difficulty: Difficulty | 'Random'
  problem_id: string | null
  wager: string | null
  wager_paid_by_winner_confirmed: boolean
  wager_paid_by_loser_confirmed: boolean
  status: 'pending' | 'active' | 'finished' | 'declined' | 'expired'
  winner: string | null
  mp_delta: number | null
  started_at: string | null
  ends_at: string | null
  ended_at: string | null
  created_at: string
  rematch_of: string | null
}

export interface Bounty {
  id: string
  poster: string
  problem_id: string
  stake: number
  house_bonus: number
  message: string | null
  status: 'open' | 'claimed' | 'expired'
  claimed_by: string | null
  expires_at: string
  created_at: string
}

export interface Crown {
  problem_id: string
  holder: string
  runtime_ms: number
  code_length: number
  since: string
}

export interface DailyProblem {
  day: string
  problem_id: string
  modifier: string
  title: string
  difficulty: Difficulty
}

export const DIFFICULTY_STYLE: Record<Difficulty, string> = {
  Easy: 'text-emerald-400 bg-emerald-400/10 ring-emerald-400/30',
  Medium: 'text-amber-400 bg-amber-400/10 ring-amber-400/30',
  Hard: 'text-rose-400 bg-rose-400/10 ring-rose-400/30',
}
