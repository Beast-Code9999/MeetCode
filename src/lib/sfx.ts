// Game sounds (SPEC §19.3). Toggle lives in Settings and is a per-device preference.
export type Sound =
  | 'submit' | 'pass' | 'fail' | 'rankup' | 'duel_start' | 'powerup_hit' | 'coin' | 'badge' | 'sad_trombone' | 'airhorn' | 'arcade'
  | 'chomp' | 'evolve' | 'hype' | 'boop' | 'pop' | 'mission' | 'chest' | 'ko'

const KEY = 'meetcode:sounds'
const cache = new Map<Sound, HTMLAudioElement>()

export function soundsEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSoundsEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
}

export function play(sound: Sound, volume = 0.5) {
  if (!soundsEnabled()) return
  try {
    let a = cache.get(sound)
    if (!a) {
      a = new Audio(`/sfx/${sound}.wav`)
      cache.set(sound, a)
    }
    const node = a.cloneNode() as HTMLAudioElement
    node.volume = volume
    void node.play().catch(() => {})
  } catch {
    /* autoplay blocked etc. */
  }
}
