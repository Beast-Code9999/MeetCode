import { useContext, type Context } from 'react'
import { ChatPingContext, CosmeticsContext, FeedContext, GuestContext, PresenceContext, type GuestState } from '../lib/contexts'

function useRequired<T>(ctx: Context<T | null>, name: string): T {
  const v = useContext(ctx)
  if (!v) throw new Error(`${name} must be used inside its provider`)
  return v
}

export const useCosmetics = () => useRequired(CosmeticsContext, 'useCosmetics')
export const useFeed = () => useRequired(FeedContext, 'useFeed')
export const usePresence = () => useRequired(PresenceContext, 'usePresence')
export const useChatPings = () => useRequired(ChatPingContext, 'useChatPings')

const NOT_A_GUEST: GuestState = { isGuest: false, openSignup: () => {} }
/** SPEC §25. Safe anywhere: outside the app shell (login, kit preview) you're simply not a guest. */
export const useGuest = () => useContext(GuestContext) ?? NOT_A_GUEST
