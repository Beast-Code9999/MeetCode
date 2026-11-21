import { useMemo } from 'react'
import { crocLook, equippedStyle, type CrocUser } from '../lib/cosmetics'
import type { Equipped } from '../lib/types'
import { useCosmetics } from './useCtx'

export function useEquipped(equipped: Equipped | null | undefined) {
  const { byId } = useCosmetics()
  return useMemo(() => equippedStyle(equipped, byId), [equipped, byId])
}

export function useCrocLook(u: CrocUser | null | undefined) {
  const { byId } = useCosmetics()
  return useMemo(() => crocLook(u, byId), [u, byId])
}
