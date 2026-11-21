import { describe, expect, it } from 'vitest'
import { authErrorFromUrl, isGuestError, isPlaceholderHandle, shownHandle, signupErrorText, withoutAuthError, wouldBeRank } from './guest'

describe('guest mode helpers (SPEC §25)', () => {
  it('spots the private placeholder handle guests get', () => {
    expect(isPlaceholderHandle('guest_56d3107070ea4d')).toBe(true)
    expect(isPlaceholderHandle('kevin_codes')).toBe(false)
    expect(isPlaceholderHandle(null)).toBe(false)
    expect(shownHandle('guest_56d3107070ea4d')).toBeNull()
    expect(shownHandle('kevin_codes')).toBe('kevin_codes')
  })

  it('works out where a guest would land on the board', () => {
    expect(wouldBeRank(1200, [1500, 1300, 1100, 1000])).toBe(3)
    expect(wouldBeRank(2000, [1500, 1300])).toBe(1)
    expect(wouldBeRank(1000, [])).toBe(1)
    expect(wouldBeRank(1300, [1300, 1500])).toBe(2) // ties share the higher spot
  })

  it("recognises the server's members-only refusals", () => {
    expect(isGuestError({ hint: 'guest' })).toBe(true)
    expect(isGuestError({ hint: 'rate_limited' })).toBe(false)
    expect(isGuestError(null)).toBe(false)
  })

  it('reads Supabase redirect errors from the query or the hash, and tidies them away', () => {
    const q = 'https://meetcode.pages.dev/?error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked+to+another+user'
    expect(authErrorFromUrl(q)).toEqual({ code: 'identity_already_exists', description: 'Identity is already linked to another user' })
    const h = 'https://meetcode.pages.dev/quests#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    expect(authErrorFromUrl(h)?.code).toBe('otp_expired')
    expect(authErrorFromUrl('https://meetcode.pages.dev/problems?difficulty=Easy')).toBeNull()
    expect(authErrorFromUrl('not a url')).toBeNull()
    expect(withoutAuthError(q)).toBe('/')
    expect(withoutAuthError(h)).toBe('/quests')
    expect(withoutAuthError('https://x.dev/p?a=1&error=x#keep')).toBe('/p?a=1#keep')
  })

  it('turns sign-up failures into plain words', () => {
    expect(signupErrorText('identity_already_exists')).toMatch(/already has its own critter/)
    expect(signupErrorText(null, 'A user with this email address has already been registered')).toMatch(/That email/)
    expect(signupErrorText('validation_failed', 'Unsupported provider: provider is not enabled')).toMatch(/GitHub sign-in/)
    expect(signupErrorText('anonymous_provider_disabled', 'Anonymous sign-ins are disabled')).toMatch(/Allow anonymous sign-ins/)
    expect(signupErrorText('over_email_send_rate_limit', 'email rate limit exceeded')).toMatch(/few minutes/)
    expect(signupErrorText(null, 'Boom')).toBe('Boom')
  })
})
