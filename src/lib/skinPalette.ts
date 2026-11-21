import { critterPalette } from './sprites'

const cache = new Map<string, ReturnType<typeof critterPalette>>()

/** Cached palette for a critter species in a skin. */
export function skinPalette(skin: string | null | undefined = 'classic', species: string | null | undefined = 'croc') {
  const k = `${species ?? 'croc'}|${skin ?? 'classic'}`
  let p = cache.get(k)
  if (!p) {
    p = critterPalette(species, skin)
    cache.set(k, p)
  }
  return p
}
