import { useCallback } from 'react'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import { useGuest } from './useCtx'
import { useToasts } from './useToasts'

/** Hype & nudge (SPEC §24). */
export function useSocial() {
  const { push } = useToasts()
  const { isGuest, openSignup } = useGuest()
  const hype = useCallback(
    async (to: string, name: string, reason?: string) => {
      if (isGuest) return openSignup('hype your mates')
      const { error } = await supabase.rpc('hype', { p_to: to, p_reason: reason ?? null })
      if (error) return push({ croc: 'wow', title: 'No hype sent', body: error.message })
      play('hype')
      push({ tone: 'success', croc: 'happy', title: `You hyped ${name}! 🙌`, body: 'They get a little XP boost.' })
    },
    [push, isGuest, openSignup],
  )
  const nudge = useCallback(
    async (to: string, name: string) => {
      if (isGuest) return openSignup('nudge your mates')
      const { error } = await supabase.rpc('nudge', { p_to: to })
      if (error) return push({ croc: 'wow', title: 'No nudge sent', body: error.message })
      play('boop')
      push({ tone: 'success', croc: 'wink', title: `Nudged ${name} 👉`, body: 'If they solve something today, you both get +10 XP.' })
    },
    [push, isGuest, openSignup],
  )
  return { hype, nudge }
}
