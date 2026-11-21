// Synthesises the tiny game sounds in public/sfx/ (SPEC §19.3). Run: npm run gen:sfx
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const RATE = 22050
type Wave = 'sine' | 'square' | 'triangle' | 'saw' | 'noise'
interface Note { f: number; f2?: number; d: number; wave?: Wave; vol?: number; at?: number }

function osc(wave: Wave, phase: number): number {
  const x = phase % 1
  switch (wave) {
    case 'sine': return Math.sin(2 * Math.PI * x)
    case 'square': return x < 0.5 ? 1 : -1
    case 'triangle': return 4 * Math.abs(x - 0.5) - 1
    case 'saw': return 2 * x - 1
    case 'noise': return Math.random() * 2 - 1
  }
}

function render(notes: Note[]): Float32Array {
  let t = 0
  const placed = notes.map((n) => { const at = n.at ?? t; t = at + n.d; return { ...n, at } })
  const len = Math.ceil(Math.max(...placed.map((n) => n.at + n.d)) * RATE)
  const buf = new Float32Array(len)
  for (const n of placed) {
    const start = Math.floor(n.at * RATE), count = Math.floor(n.d * RATE)
    let phase = 0
    for (let i = 0; i < count; i++) {
      const p = i / count
      const f = n.f + ((n.f2 ?? n.f) - n.f) * p
      phase += f / RATE
      const env = Math.min(1, i / (RATE * 0.005)) * Math.pow(1 - p, 1.5)
      buf[start + i] += osc(n.wave ?? 'square', phase) * env * (n.vol ?? 0.3)
    }
  }
  return buf
}

function wav(samples: Float32Array): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8)
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2))
  return b
}

const SOUNDS: Record<string, Note[]> = {
  submit: [{ f: 600, f2: 900, d: 0.07, wave: 'triangle' }],
  pass: [{ f: 523, d: 0.08 }, { f: 659, d: 0.08 }, { f: 784, d: 0.08 }, { f: 1047, d: 0.22 }],
  fail: [{ f: 220, f2: 160, d: 0.18, wave: 'saw', vol: 0.25 }, { f: 150, f2: 110, d: 0.25, wave: 'saw', vol: 0.25 }],
  rankup: [{ f: 392, d: 0.1 }, { f: 523, d: 0.1 }, { f: 659, d: 0.1 }, { f: 784, d: 0.1 }, { f: 1047, d: 0.12 }, { f: 784, d: 0.08 }, { f: 1047, d: 0.4, wave: 'triangle', vol: 0.4 }],
  duel_start: [{ f: 440, d: 0.12 }, { f: 440, d: 0.12, at: 0.25 }, { f: 880, d: 0.35, at: 0.5 }],
  powerup_hit: [{ f: 1200, f2: 200, d: 0.25, wave: 'square', vol: 0.25 }, { f: 1, d: 0.15, wave: 'noise', vol: 0.15, at: 0.05 }],
  coin: [{ f: 988, d: 0.06 }, { f: 1319, d: 0.25 }],
  badge: [{ f: 1047, d: 0.07, wave: 'triangle' }, { f: 1319, d: 0.07, wave: 'triangle' }, { f: 1568, d: 0.3, wave: 'triangle' }],
  sad_trombone: [{ f: 294, f2: 285, d: 0.35, wave: 'saw', vol: 0.2 }, { f: 277, f2: 268, d: 0.35, wave: 'saw', vol: 0.2 }, { f: 262, f2: 253, d: 0.35, wave: 'saw', vol: 0.2 }, { f: 247, f2: 225, d: 0.9, wave: 'saw', vol: 0.2 }],
  airhorn: [{ f: 466, d: 0.15, wave: 'saw' }, { f: 466, d: 0.15, wave: 'saw', at: 0.2 }, { f: 466, d: 0.6, wave: 'saw', at: 0.4 }],
  arcade: [{ f: 262, f2: 1047, d: 0.3, wave: 'square' }, { f: 1047, f2: 2093, d: 0.3, wave: 'square' }],
  chomp: [{ f: 180, f2: 90, d: 0.07, wave: 'square', vol: 0.35 }, { f: 1, d: 0.05, wave: 'noise', vol: 0.25, at: 0.02 }, { f: 160, f2: 70, d: 0.08, wave: 'square', vol: 0.35, at: 0.14 }, { f: 1, d: 0.05, wave: 'noise', vol: 0.25, at: 0.16 }],
  evolve: [{ f: 262, d: 0.09 }, { f: 330, d: 0.09 }, { f: 392, d: 0.09 }, { f: 523, d: 0.09 }, { f: 659, d: 0.09 }, { f: 784, d: 0.09 }, { f: 1047, d: 0.12 }, { f: 784, d: 0.07 }, { f: 1047, d: 0.07 }, { f: 1319, d: 0.5, wave: 'triangle', vol: 0.4 }],
  hype: [{ f: 523, d: 0.06, wave: 'triangle' }, { f: 659, d: 0.06, wave: 'triangle' }, { f: 784, d: 0.06, wave: 'triangle' }, { f: 1047, d: 0.2, wave: 'triangle' }, { f: 1, d: 0.25, wave: 'noise', vol: 0.08, at: 0.1 }],
  boop: [{ f: 220, f2: 440, d: 0.09, wave: 'sine', vol: 0.45 }, { f: 440, f2: 660, d: 0.12, wave: 'sine', vol: 0.35, at: 0.1 }],
  pop: [{ f: 880, f2: 1320, d: 0.05, wave: 'sine', vol: 0.3 }],
  mission: [{ f: 784, d: 0.07 }, { f: 988, d: 0.07 }, { f: 1319, d: 0.18, wave: 'triangle' }],
  chest: [{ f: 392, d: 0.08 }, { f: 523, d: 0.08 }, { f: 659, d: 0.08 }, { f: 784, d: 0.08 }, { f: 1047, d: 0.08 }, { f: 1319, d: 0.08 }, { f: 1568, d: 0.3, wave: 'triangle' }],
  ko: [{ f: 400, f2: 80, d: 0.5, wave: 'saw', vol: 0.3 }, { f: 1, d: 0.4, wave: 'noise', vol: 0.2 }],
}

const dir = join(import.meta.dirname, '..', 'public', 'sfx')
mkdirSync(dir, { recursive: true })
for (const [name, notes] of Object.entries(SOUNDS)) writeFileSync(join(dir, `${name}.wav`), wav(render(notes)))
console.log(`Wrote ${Object.keys(SOUNDS).length} sounds to public/sfx/`)
