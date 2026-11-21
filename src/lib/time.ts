// All day/week boundaries use Australia/Darwin (UTC+09:30, no DST) — SPEC §0.
const DARWIN_OFFSET_MS = 9.5 * 60 * 60 * 1000

/** Start of the current Darwin day, as a real Date (UTC instant). */
export function darwinDayStart(now = new Date()): Date {
  const shifted = new Date(now.getTime() + DARWIN_OFFSET_MS)
  shifted.setUTCHours(0, 0, 0, 0)
  return new Date(shifted.getTime() - DARWIN_OFFSET_MS)
}

/** Start of the current Darwin week (Monday 00:00 Darwin). */
export function darwinWeekStart(now = new Date()): Date {
  const day = darwinDayStart(now)
  const dow = new Date(day.getTime() + DARWIN_OFFSET_MS).getUTCDay() // 0 = Sun
  return new Date(day.getTime() - ((dow + 6) % 7) * 24 * 60 * 60 * 1000)
}

export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night'

/** Darwin (UTC+9:30) time of day: the billabong follows the real Top End sky. */
export function darwinTimeOfDay(now = new Date()): TimeOfDay {
  const h = ((now.getUTCHours() + now.getUTCMinutes() / 60 + 9.5) % 24 + 24) % 24
  if (h >= 5.5 && h < 7.5) return 'dawn'
  if (h >= 7.5 && h < 17.5) return 'day'
  if (h >= 17.5 && h < 19.5) return 'dusk'
  return 'night'
}
