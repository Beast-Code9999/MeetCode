import { memo, useEffect, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { HeadOpts } from '../../lib/croc'
import { tile } from '../../lib/frame'
import type { Grid } from '../../lib/pixel'
import { speciesById } from '../../lib/critters'
import { AVATAR_H, AVATAR_W, critterAvatar, critterMascot } from '../../lib/sprites'
import { skinPalette } from '../../lib/skinPalette'
import { Sprite } from './Sprite'

// Grids are pure functions of (species, expression, hat) — cache them app-wide.
const gridCache = new Map<string, Grid>()
function cached(key: string, make: () => Grid): Grid {
  let g = gridCache.get(key)
  if (!g) {
    g = make()
    gridCache.set(key, g)
  }
  return g
}

export type Pose = 'idle' | 'happy' | 'chomp' | 'sad' | 'sleep' | 'angry' | 'wow' | 'cool' | 'dead' | 'wink' | 'think'

const POSES: Record<Pose, HeadOpts> = {
  idle: { eye: 'open', mouth: 'smile' },
  happy: { eye: 'happy', mouth: 'grin', blush: true },
  chomp: { eye: 'happy', mouth: 'chomp' },
  sad: { eye: 'sad', mouth: 'flat', tear: true },
  sleep: { eye: 'sleep', mouth: 'flat' },
  angry: { eye: 'angry', mouth: 'open' },
  wow: { eye: 'wide', mouth: 'o' },
  cool: { eye: 'open', mouth: 'grin' },
  dead: { eye: 'dead', mouth: 'flat' },
  wink: { eye: 'wink', mouth: 'grin', blush: true },
  think: { eye: 'open', mouth: 'flat' },
}
const BLINK: HeadOpts = { eye: 'blink', mouth: 'smile' }

const key = (o: HeadOpts) => `${o.eye}|${o.mouth}|${o.blush ? 1 : 0}|${o.tear ? 1 : 0}`

/** Blinks every few seconds (skipped for reduced motion). */
function useBlink(enabled: boolean) {
  const [blink, setBlink] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let t: ReturnType<typeof setTimeout>
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true)
        t = setTimeout(() => {
          setBlink(false)
          loop()
        }, 140)
      }, 2500 + Math.random() * 3500)
    }
    loop()
    return () => clearTimeout(t)
  }, [enabled])
  return blink
}

interface AvatarProps {
  /** croc (default: Chomp, the mascot), roo, kooka, frilly, frog, barra, crab, python, cocky */
  species?: string | null
  skin?: string | null
  hat?: string | null
  pose?: Pose
  size?: number
  alive?: boolean
  dim?: boolean
  /** Pixel frame colour (equipped frame/border cosmetic) + optional corner emoji. */
  ring?: string | null
  badge?: ReactNode
  bg?: string
  title?: string
  className?: string
}

/** A critter head in a rounded tile (a player's avatar). Without `species` it's Chomp, the mascot. */
export const CritterAvatar = memo(function CritterAvatar({ species, skin, hat, pose = 'idle', size = 40, alive = false, dim, ring, badge, bg = '#1b2d23', title, className = '' }: AvatarProps) {
  const reduce = useReducedMotion()
  const blink = useBlink(alive && !reduce && (pose === 'idle' || pose === 'think'))
  const opts = blink ? BLINK : POSES[pose]
  const sp = species ?? 'croc'
  const grid = cached(`a|${sp}|${key(opts)}|${hat ?? ''}`, () => critterAvatar(sp, opts, hat))
  return (
    <span
      className={`relative inline-flex shrink-0 items-end justify-center overflow-visible ${dim ? 'opacity-40 grayscale' : ''} ${className}`}
      style={{ width: size, height: size }}
      title={title}
    >
      <span className={`absolute inset-0 flex items-end justify-center ${bg === 'transparent' ? '' : 'overflow-hidden'}`} style={tile(ring, bg, size)}>
        <Sprite
          grid={grid}
          palette={skinPalette(skin, sp)}
          scale={(size * 0.86) / AVATAR_W}
          className="relative shrink-0"
          style={{ height: (size * 0.86 * AVATAR_H) / AVATAR_W }}
        />
      </span>
      {badge && <span className="absolute -top-1.5 -right-1.5 text-xs leading-none drop-shadow">{badge}</span>}
    </span>
  )
})

interface MascotProps {
  species?: string | null
  pose?: Pose
  skin?: string
  hat?: string | null
  /** px per art pixel */
  scale?: number
  flip?: boolean
  /** waddle (alternate legs) */
  walk?: boolean
  /** chomp-chomp-chomp animation */
  chomping?: boolean
  className?: string
}

/** A critter, full body (defaults to Chomp the croc). */
export function Critter({ species, pose = 'idle', skin = 'classic', hat = null, scale = 3, flip, walk, chomping, className = '' }: MascotProps) {
  const reduce = useReducedMotion()
  const blink = useBlink(!reduce && pose === 'idle' && !chomping)
  const [frameIdx, setFrame] = useState(0)
  useEffect(() => {
    if (reduce || (!walk && !chomping)) return
    const t = setInterval(() => setFrame((f) => f + 1), chomping ? 180 : 260)
    return () => clearInterval(t)
  }, [reduce, walk, chomping])
  const opts = chomping ? (frameIdx % 2 ? POSES.chomp : POSES.happy) : blink ? BLINK : POSES[pose]
  const legs = walk ? frameIdx % 2 : 0
  const sp = species ?? 'croc'
  const grid = cached(`m|${sp}|${key(opts)}|${hat ?? ''}|${legs}`, () => critterMascot(sp, opts, hat, legs))
  return <Sprite grid={grid} palette={skinPalette(skin, sp)} scale={scale} flip={flip} className={className} title={sp === 'croc' ? 'Chomp the croc' : speciesById(sp).name} />
}

/** Chomp the croc: the MeetCode mascot (loaders, empty states, the Bugle's roving reporter…). */
export const CrocAvatar = CritterAvatar
export function Chomp(props: Omit<MascotProps, 'species'>) {
  return <Critter {...props} species="croc" />
}
