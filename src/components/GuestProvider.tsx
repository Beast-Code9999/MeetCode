import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { GuestContext } from '../lib/contexts'
import { authErrorFromUrl, signupErrorText, withoutAuthError } from '../lib/guest'
import { play } from '../lib/sfx'
import { landingUrl } from '../lib/supabase'
import { SaveProgressSheet } from './SaveProgressSheet'

/**
 * SPEC §25 guest mode for the app shell: `openSignup()` from anywhere shows the "save your critter"
 * sheet. If a sign-up attempt bounced back with an error (e.g. that GitHub already has a critter),
 * the sheet opens with it on arrival.
 */
export function GuestProvider({ children }: { children: ReactNode }) {
  const { isGuest } = useAuth()
  const [landingError] = useState(() => {
    const e = authErrorFromUrl(landingUrl)
    return e ? signupErrorText(e.code, e.description) : null
  })
  const [open, setOpen] = useState(() => isGuest && !!landingError)
  const [reason, setReason] = useState<string | undefined>()

  // Tidy the error out of the address bar so a refresh doesn't show it again.
  useEffect(() => {
    if (landingError) window.history.replaceState(window.history.state, '', withoutAuthError(window.location.href))
  }, [landingError])

  const openSignup = useCallback((why?: string) => {
    setReason(why)
    setOpen(true)
    play('boop', 0.4)
  }, [])
  const value = useMemo(() => ({ isGuest, openSignup }), [isGuest, openSignup])

  return (
    <GuestContext.Provider value={value}>
      {children}
      {isGuest && <SaveProgressSheet open={open} onClose={() => setOpen(false)} reason={reason} initialError={landingError} />}
    </GuestContext.Provider>
  )
}
