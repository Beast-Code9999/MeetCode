import { useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics } from '../hooks/useCtx'
import { activeThemeId, applyTheme, specOf } from '../lib/themes'

/** SPEC §26.3: paints the app in the player's theme (equipped, else their critter's). Renders nothing. */
export function ThemeSync() {
  const { profile } = useAuth()
  const { byId } = useCosmetics()
  const id = activeThemeId(profile?.equipped?.app_theme, profile?.croc?.species)
  const theme = byId.get(id)
  useEffect(() => {
    if (byId.size === 0) return // catalogue not loaded yet: keep the cached theme
    applyTheme(specOf(theme))
  }, [theme, byId.size])
  return null
}
