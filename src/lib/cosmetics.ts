import { speciesById } from './critters'
import { tierIndex } from './ranking'
import { TIER_HATS } from './sprites'
import type { Cosmetic, CrocInfo, Equipped } from './types'

export interface EquippedStyle {
  nameClass?: string
  /** pixel frame colour from an equipped frame/border */
  ring?: string
  frameEmoji?: string
  confetti?: string[]
  rankupSound?: string
  editorTheme?: Cosmetic
  hatCosmetic?: string
}

export function equippedStyle(equipped: Equipped | null | undefined, byId: Map<string, Cosmetic>): EquippedStyle {
  if (!equipped) return {}
  const get = (slot: keyof Equipped) => (equipped[slot] ? byId.get(equipped[slot]!) : undefined)
  const frame = get('profile_frame')
  const border = get('avatar_border')
  const confetti = get('confetti')?.data.emoji
  return {
    nameClass: get('name_color')?.data.class,
    ring: frame?.data.color ?? border?.data.color,
    frameEmoji: typeof frame?.data.emoji === 'string' ? frame.data.emoji : undefined,
    confetti: Array.isArray(confetti) ? confetti : confetti ? [confetti] : undefined,
    rankupSound: get('rankup_sound')?.data.sound,
    editorTheme: get('editor_theme'),
    hatCosmetic: get('croc_hat')?.data.hat,
  }
}

export interface CrocUser {
  username?: string | null
  croc?: CrocInfo | null
  equipped?: Equipped | null
  mp?: number
}

export interface CrocLook extends EquippedStyle {
  species: string
  /** e.g. "Kookaburra" */
  speciesName: string
  emoji: string
  skin: string
  hat: string | null
  critterName: string
}

/** Everything needed to draw a player's critter: species, skin, hat (equipped cosmetic, else their tier's evolution hat), frame. */
export function crocLook(u: CrocUser | null | undefined, byId: Map<string, Cosmetic>): CrocLook {
  const style = equippedStyle(u?.equipped, byId)
  const tierHat = u?.mp !== undefined ? TIER_HATS[Math.max(0, tierIndex(u.mp))] : null
  const sp = speciesById(u?.croc?.species)
  return {
    ...style,
    species: sp.id,
    speciesName: sp.name,
    emoji: sp.emoji,
    skin: u?.croc?.skin ?? 'classic',
    hat: style.hatCosmetic ?? tierHat,
    critterName: u?.croc?.name || sp.defaultName,
  }
}

export const SLOT_LABEL: Record<string, string> = {
  croc_hat: '🎩 Hat',
  editor_theme: '🎨 Editor theme',
  name_color: '🖍️ Username colour',
  profile_frame: '🖼️ Avatar frame',
  avatar_border: '⭕ Avatar border',
  rankup_sound: '🔊 Evolution sound',
  confetti: '🎊 Confetti style',
}
