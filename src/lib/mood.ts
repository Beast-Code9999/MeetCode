import type { Pose } from '../components/pixel/Croc'
import { darwinDayStart } from './time'
import type { Profile } from './types'

const darwinToday = (now: number) => new Date(darwinDayStart(new Date(now)).getTime() + 9.5 * 3600_000).toISOString().slice(0, 10)
const darwinHour = (now: number) => (new Date(now).getUTCHours() + 9.5 + 24) % 24

/** How your croc is feeling: fed today? streak at risk? */
export function crocMood(p: Pick<Profile, 'last_active_day' | 'streak'>, now: number): { pose: Pose; text: string } {
  if (p.last_active_day === darwinToday(now)) return { pose: 'happy', text: p.streak >= 7 ? `Fed, happy and on fire. 🔥${p.streak}` : 'Fed and happy! 😋' }
  if (p.streak > 0 && darwinHour(now) >= 19) return { pose: 'wow', text: `STARVING! Your 🔥${p.streak} streak ends at midnight!` }
  if (p.streak > 0) return { pose: 'sad', text: 'Hungry… feed me a problem? 🥺' }
  return { pose: 'sleep', text: 'Snoozing. Wake me with a solve. 💤' }
}
