/** SPEC §25 guest mode: small pure helpers (unit-tested in guest.test.ts). */

/** Guests get a private `guest_…` placeholder handle until they sign up and claim a real one. */
export const isPlaceholderHandle = (username: string | null | undefined) => !!username && username.startsWith('guest_')

/** The handle to show for a player, or null while they're still on a placeholder. */
export const shownHandle = (username: string | null | undefined) => (username && !isPlaceholderHandle(username) ? username : null)

/** Where a score would land on a board if its owner signed up right now (1-based; ties share the higher spot). */
export function wouldBeRank(score: number, others: number[]): number {
  return 1 + others.filter((s) => s > score).length
}

/** The server tags members-only refusals with hint 'guest' (assert_member in functions.sql). */
export const isGuestError = (e: { hint?: string | null } | null | undefined) => e?.hint === 'guest'

/** Supabase reports redirect errors (e.g. "that GitHub is already linked") in the query string or the hash. */
export function authErrorFromUrl(href: string): { code: string; description: string } | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  for (const p of [url.searchParams, new URLSearchParams(url.hash.replace(/^#/, ''))]) {
    const code = p.get('error_code') ?? p.get('error')
    if (code) return { code, description: p.get('error_description') ?? code }
  }
  return null
}

/** The same URL without Supabase's error params (so a refresh doesn't show the message again). */
export function withoutAuthError(href: string): string {
  const url = new URL(href)
  for (const k of ['error', 'error_code', 'error_description']) url.searchParams.delete(k)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  if (hash.has('error') || hash.has('error_code')) url.hash = ''
  return url.pathname + url.search + url.hash
}

/** Friendly words for the ways signing up (or guest sign-in) can go sideways. */
export function signupErrorText(code: string | null | undefined, message = ''): string {
  const m = `${code ?? ''} ${message}`.toLowerCase()
  if (/identity_already_exists|already linked/.test(m))
    return 'That GitHub account already has its own critter. Log in to it instead, or link a different GitHub account.'
  if (/email_exists|already been registered|already registered/.test(m))
    return 'That email already has its own critter. Log in with it instead, or use a different email.'
  if (/manual_linking_disabled|manual linking/.test(m))
    return 'Account linking is switched off on this server (Supabase → Authentication → Allow manual linking).'
  if (/provider is not enabled|unsupported provider/.test(m)) return "GitHub sign-in isn't set up on this server yet. Use your email instead."
  if (/anonymous_provider_disabled|anonymous sign-ins are disabled/.test(m))
    return 'Guest mode is switched off on this server (Supabase → Authentication → Allow anonymous sign-ins).'
  if (/rate.?limit|too many/.test(m)) return 'Too many tries just now. Give it a few minutes (or use GitHub).'
  return message || 'Something went wrong. Try again?'
}
