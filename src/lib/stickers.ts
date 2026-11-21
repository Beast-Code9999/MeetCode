import type { Pose } from '../components/pixel/Croc'

/** Chat stickers are poses of the SENDER's own critter (their species + skin) + a prop. */
export const STICKERS: Record<string, { pose: Pose; hat?: string; label: string }> = {
  chomp: { pose: 'chomp', label: 'CHOMP' },
  happy: { pose: 'happy', label: 'yay' },
  gg: { pose: 'happy', hat: 'gradcap', label: 'gg' },
  crown: { pose: 'cool', hat: 'crown', label: 'king' },
  party: { pose: 'happy', hat: 'party', label: 'party' },
  akubra: { pose: 'wink', hat: 'akubra', label: 'crikey' },
  wizard: { pose: 'think', hat: 'wizard', label: 'big brain' },
  cool: { pose: 'cool', hat: 'sunnies', label: 'cool' },
  wow: { pose: 'wow', label: 'wow' },
  angry: { pose: 'angry', hat: 'horns', label: 'grr' },
  sad: { pose: 'sad', label: 'sad' },
  sleep: { pose: 'sleep', label: 'zzz' },
  dead: { pose: 'dead', label: 'rip' },
  halo: { pose: 'wink', hat: 'halo', label: 'innocent' },
}
