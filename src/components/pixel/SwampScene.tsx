import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useSky, useSkyPrefs } from '../../hooks/useSky'
import { biomeFor, buildBiome, type BiomeId, type Prim } from '../../lib/biomes'
import { mix, multiply } from '../../lib/color'
import { rng, toPaths } from '../../lib/pixel'
import type { Season, Weather } from '../../lib/sky'
import { skyCaption } from '../../lib/skyText'
import { skinPalette } from '../../lib/skinPalette'
import { critterPeek } from '../../lib/sprites'
import type { TimeOfDay } from '../../lib/time'

interface Props {
  /** pin a moment (previews); otherwise the real sky */
  tod?: TimeOfDay
  /** art pixels (scene is W×H units, scaled to fill) */
  w?: number
  h?: number
  seed?: number
  skin?: string
  /** whose critter peeks out, and whose home this is */
  species?: string
  /** override the home (defaults to the species' biome) */
  biome?: BiomeId
  className?: string
  children?: ReactNode
  croc?: boolean
  /** small "Golden hour · Red Centre" label in the corner */
  caption?: boolean
  /** where the critter peeks out, as a fraction of the width (default: the home's spot) */
  peekAt?: number
  /** previews: pin the hour / weather / season */
  hour?: number
  weather?: Weather
  season?: Season
}

/** Time-independent random layout for the sky + critters (stars, clouds, rain, birds…). */
function layout(w: number, h: number, H: number, seed: number) {
  const r = rng(seed * 31 + 5)
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  return {
    stars: Array.from({ length: Math.round(w / 4.5) }, () => ({ x: int(0, w - 1), y: int(0, Math.round(H * 0.8)), big: r() < 0.15, d: r() * 4 })),
    clouds: Array.from({ length: 9 }, (_, i) => ({ y: 3 + int(0, Math.round(H * 0.42)), w: 10 + int(0, 16), dur: 70 + r() * 80, delay: -r() * 140 - i * 9 })),
    rain: Array.from({ length: Math.round(w * 0.55) }, () => ({ x: int(0, w + 12), y: int(0, h), long: r() < 0.4 })),
    splash: Array.from({ length: 16 }, () => ({ x: int(0, w - 3), y: int(H + 2, h - 2), d: r() * 2 })),
    flocks: Array.from({ length: 2 }, (_, i) => ({ y: 4 + int(0, Math.round(H * 0.4)), dur: 38 + r() * 26, delay: -r() * 60 - i * 20, n: int(3, 5) })),
    bats: Array.from({ length: 6 }, () => ({ y: 3 + int(0, Math.round(H * 0.5)), dur: 24 + r() * 18, delay: -r() * 40 })),
    flies: Array.from({ length: 16 }, () => ({ x: int(0, w - 1), y: H - 12 + int(0, 22), d: r() * 4 })),
    fish: { x: int(Math.round(w * 0.45), Math.round(w * 0.8)), y: H + int(4, Math.max(5, Math.round((h - H) * 0.5))), delay: -r() * 9 },
    bolt: { x: int(Math.round(w * 0.2), Math.round(w * 0.8)) },
    smoke: { x: int(Math.round(w * 0.05), Math.round(w * 0.3)) },
  }
}

/** The bolt: a zig-zag of pixels from the cloud base to the horizon. */
function boltPixels(x0: number, H: number) {
  const out: { x: number; y: number }[] = []
  let x = x0
  for (let y = 6; y < H; y++) {
    if (y % 4 === 0) x += y % 8 === 0 ? 2 : -1
    out.push({ x, y })
  }
  return out
}

/** Procedural pixel home for a critter, under the live Top End sky. One crisp SVG; animations are CSS. */
export const SwampScene = memo(function SwampScene({ tod, w: wProp = 200, h = 64, seed = 7, skin = 'classic', species = 'croc', biome, className = '', children, croc = true, caption = false, hour, weather, season, peekAt }: Props) {
  const sky = useSky(tod, { hour, weather, season })
  // Fit the art to the frame: widen/narrow the scene to the box's aspect (in steps of 20 art px) instead of cropping it.
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(wProp)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      if (width > 0 && height > 0) setW(Math.max(120, Math.min(420, Math.round((h * width) / height / 20) * 20)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [h])
  const prefs = useSkyPrefs()
  const biomeId = biome ?? biomeFor(species)
  const peekGrid = useMemo(() => critterPeek(species, 'open'), [species])
  const scene = useMemo(() => {
    const s = buildBiome(biomeId, w, h, seed)
    const pw = peekGrid[0]?.length ?? 12
    const peekPos = peekAt === undefined ? s.peek : { x: Math.round(w * peekAt - pw / 2), y: s.peek.y }
    return { ...s, peek: peekPos, coverPrims: s.cover(peekPos.x, peekPos.y + peekGrid.length - 3, pw) }
  }, [biomeId, w, h, seed, peekGrid, peekAt])
  const fx = useMemo(() => layout(w, h, scene.horizon, seed), [w, h, scene.horizon, seed])
  const peek = useMemo(() => toPaths(peekGrid, skinPalette(skin, species)), [peekGrid, skin, species])
  const H = scene.horizon

  // Light every prim for this minute's sky (cached per colour + layer).
  const paint = useMemo(() => {
    const cache = new Map<string, string>()
    const hz = sky.bands[sky.bands.length - 1]
    const token: Record<string, string> = { $w0: sky.water[0], $w1: sky.water[1], $glint: sky.glint, $hz: hz }
    return (p: Prim) => {
      if (p.c.startsWith('$')) return token[p.c] ?? hz
      if (p.l === 'glow') return p.c
      const key = `${p.c}|${p.l}`
      let out = cache.get(key)
      if (!out) {
        const lit = multiply(p.c, sky.light)
        out = p.l === 'far' ? mix(lit, hz, 0.38) : p.l === 'mid' ? mix(lit, hz, 0.08) : lit
        cache.set(key, out)
      }
      return out
    }
  }, [sky])

  const draw = (list: Prim[], prefix: string) => list.map((p, i) => (p.dark && !sky.dark ? null : (
    <rect key={`${prefix}${i}`} x={p.x} y={p.y} width={p.w} height={p.h} fill={paint(p)} opacity={p.o} style={p.a ? { animation: p.a } : undefined} />
  )))

  const bandH = H / sky.bands.length
  const sunX = sky.sun ? Math.round(sky.sun.x * w) : 0
  const sunY = sky.sun ? Math.round(5 + sky.sun.y * (H - 9)) : 0
  const moonX = sky.moon ? Math.round(sky.moon.x * w) : 0
  const moonY = sky.moon ? Math.round(5 + sky.moon.y * (H - 12)) : 0
  const wet = sky.weather === 'rain' || sky.weather === 'storm'
  const stormy = sky.weather === 'storm'
  const daylight = sky.hour > 6.6 && sky.hour < 18.3
  const lowSun = sky.sun && sky.sun.y > 0.72
  const cloudCount = sky.cloud.count
  const wildlife = prefs.wildlife

  return (
    <div ref={box} className={`relative overflow-hidden ${className}`}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className="absolute inset-0 h-full w-full" aria-hidden>
        {/* sky bands + dither */}
        {sky.bands.map((c, i) => <rect key={`b${i}`} x={0} y={Math.round(i * bandH)} width={w} height={Math.ceil(bandH) + 1} fill={c} />)}
        {sky.bands.map((c, i) => (i === 0 ? null : (
          <rect key={`d${i}`} x={0} y={Math.round(i * bandH) - 1} width={w} height={1} fill={c} opacity={0.5} />
        )))}
        {sky.stars > 0 && fx.stars.map((s, i) => (
          <rect key={`s${i}`} x={s.x} y={s.y} width={s.big ? 2 : 1} height={s.big ? 2 : 1} fill="#fffbe0" opacity={sky.stars} style={{ animation: `firefly ${3 + s.d}s steps(2) ${s.d}s infinite` }} />
        ))}
        {wildlife && sky.stars > 0.85 && (
          <g style={{ animation: 'shoot 13s linear 3s infinite', opacity: 0 }}>
            {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={Math.round(w * 0.7) - k * 2} y={6 + k} width={2} height={1} fill="#fffbe0" opacity={1 - k * 0.15} />)}
          </g>
        )}

        {sky.moon && (
          <g>
            <rect x={moonX - 4} y={moonY - 5} width={8} height={10} fill="#f4f1d0" />
            <rect x={moonX - 5} y={moonY - 4} width={10} height={8} fill="#f4f1d0" />
            <rect x={moonX - 1} y={moonY - 4} width={6} height={8} fill={sky.bands[Math.min(5, Math.max(0, Math.floor(moonY / bandH)))]} />
          </g>
        )}
        {sky.sun && (
          <g>
            <rect x={sunX - 8} y={sunY - 11} width={16} height={22} fill={sky.sun.color} opacity={0.12} />
            <rect x={sunX - 11} y={sunY - 8} width={22} height={16} fill={sky.sun.color} opacity={0.12} />
            <rect x={sunX - 10} y={sunY - 10} width={20} height={20} fill={sky.sun.color} opacity={0.08} />
            <rect x={sunX - 5} y={sunY - 7} width={10} height={14} fill={sky.sun.color} />
            <rect x={sunX - 7} y={sunY - 5} width={14} height={10} fill={sky.sun.color} />
            <rect x={sunX - 6} y={sunY - 6} width={12} height={12} fill={sky.sun.color} />
            <rect x={sunX - 3} y={sunY - 4} width={3} height={2} fill="#ffffff" opacity={0.6} />
          </g>
        )}

        {sky.weather === 'rainbow' && [
          '#ff5a5a', '#ffa64a', '#ffe14a', '#5fd36a', '#4fa8ff', '#9b6bff',
        ].map((c, i) => {
          const R = Math.round(H * 0.95) - i * 2, cx = Math.round(w * 0.66)
          const cols = []
          for (let x = cx - R; x <= cx + R; x += 2) {
            const y = Math.round(H - Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx))))
            if (y < H) cols.push(<rect key={x} x={x} y={y} width={2} height={2} fill={c} />)
          }
          return <g key={c} opacity={0.42}>{cols}</g>
        })}

        {fx.clouds.slice(0, cloudCount).map((c, i) => {
          const big = stormy || sky.weather === 'rain' ? 1.7 : 1
          const cw = Math.round(c.w * big)
          return (
            <g key={`c${i}`} style={{ animation: `drift ${stormy ? c.dur * 0.55 : c.dur}s linear ${c.delay}s infinite` }} opacity={sky.cloud.opacity}>
              <rect x={0} y={c.y + 2} width={cw} height={big > 1 ? 4 : 3} fill={sky.cloud.color} />
              <rect x={3} y={c.y} width={cw - 7} height={3} fill={sky.cloud.color} />
              {big > 1 && <rect x={0} y={c.y + 5} width={cw} height={1} fill={multiply(sky.cloud.color, '#c8ccd8')} />}
            </g>
          )
        })}

        {wildlife && !wet && (sky.tod === 'day' || sky.tod === 'dawn') && fx.flocks.map((f, i) => (
          <g key={`f${i}`} style={{ animation: `drift ${f.dur}s linear ${f.delay}s infinite` }}>
            {Array.from({ length: f.n }, (_, k) => {
              const bx = k * 4 - Math.abs(k - (f.n >> 1)) * 1, by = f.y + Math.abs(k - (f.n >> 1)) * 2
              return (
                <g key={k} fill={scene.birds}>
                  <g style={{ animation: `blink 0.6s steps(1) ${k * 0.1}s infinite` }}><rect x={bx} y={by} width={1} height={1} /><rect x={bx + 1} y={by + 1} width={1} height={1} /><rect x={bx + 2} y={by} width={1} height={1} /></g>
                  <g style={{ animation: `blink 0.6s steps(1) ${k * 0.1 + 0.3}s infinite` }}><rect x={bx} y={by + 1} width={3} height={1} /></g>
                </g>
              )
            })}
          </g>
        ))}
        {wildlife && !wet && sky.hour > 18.3 && sky.hour < 21 && fx.bats.map((b, i) => (
          <g key={`bat${i}`} style={{ animation: `drift-back ${b.dur}s linear ${b.delay}s infinite` }} fill="#1a1420">
            <rect x={1} y={b.y} width={1} height={2} />
            <g style={{ animation: `blink 0.3s steps(1) ${i * 0.07}s infinite` }}><rect x={-1} y={b.y - 1} width={2} height={1} /><rect x={2} y={b.y - 1} width={2} height={1} /></g>
          </g>
        ))}

        {/* the home: far → ground → mid → critter → near */}
        {draw(scene.far, 'F')}
        {sky.weather === 'haze' && <rect x={0} y={0} width={w} height={H + 2} fill={multiply('#d8a878', sky.light)} opacity={0.2} />}
        {draw(scene.ground, 'G')}
        {scene.water && lowSun && Array.from({ length: 7 }, (_, i) => (
          <rect key={`sr${i}`} x={sunX - 4 + (i % 2) * 2} y={H + 2 + i * 3} width={8 - (i % 3) * 2} height={1} fill={sky.glint} opacity={0.8} />
        ))}
        {scene.water && sky.moon && sky.moon.y > 0.3 && Array.from({ length: 5 }, (_, i) => (
          <rect key={`mr${i}`} x={moonX - 3 + (i % 2) * 2} y={H + 2 + i * 3} width={6 - (i % 3) * 2} height={1} fill="#c8d6ff" opacity={0.55} />
        ))}
        {draw(scene.mid, 'M')}
        {wildlife && scene.water && daylight && !stormy && (
          <g style={{ animation: `fish-jump 9s linear ${fx.fish.delay}s infinite`, opacity: 0 }}>
            <rect x={fx.fish.x} y={fx.fish.y} width={3} height={2} fill={multiply('#c8d0d8', sky.light)} />
            <rect x={fx.fish.x + 3} y={fx.fish.y - 1} width={1} height={1} fill={multiply('#9aa6b2', sky.light)} />
            <rect x={fx.fish.x + 3} y={fx.fish.y + 2} width={1} height={1} fill={multiply('#9aa6b2', sky.light)} />
          </g>
        )}
        {croc && (
          <g style={{ animation: 'bob 3s steps(4) infinite' }}>
            <g transform={`translate(${scene.peek.x}, ${scene.peek.y})`}>
              {peek.map((p) => <path key={p.color} d={p.d} fill={sky.dark ? mix(p.color, '#1d2b58', 0.35) : p.color} />)}
            </g>
            {scene.water && <rect x={scene.peek.x - 2} y={scene.peek.y + 11} width={32} height={1} fill={sky.glint} opacity={0.5} />}
          </g>
        )}
        {croc && draw(scene.coverPrims, 'C')}
        {draw(scene.near, 'N')}

        {/* weather + night life on top */}
        {wildlife && (sky.dark || sky.tod === 'dusk') && sky.season !== 'dry' && !wet && fx.flies.map((f, i) => (
          <rect key={`ff${i}`} x={f.x} y={f.y} width={1} height={1} fill="#fff27a" style={{ animation: `firefly ${2 + f.d}s steps(3) ${f.d}s infinite` }} />
        ))}
        {sky.weather === 'haze' && sky.season === 'dry' && (
          <g opacity={0.5}>
            {[0, 1, 2, 3, 4].map((k) => (
              <rect key={k} x={fx.smoke.x + (k % 2) * 2 - k} y={H - 4 - k * 5} width={4 + k * 2} height={4} fill={multiply('#b8aca0', sky.light)} style={{ animation: `smoke-rise 6s steps(6) ${-k * 1.2}s infinite` }} />
            ))}
          </g>
        )}
        {wet && (
          <g style={{ animation: `rain-fall ${stormy ? 0.45 : 0.7}s linear infinite`, ['--fall' as string]: `${h}px` } as CSSProperties} fill="#d8e6ff" opacity={stormy ? 0.6 : 0.45}>
            {fx.rain.slice(0, stormy ? fx.rain.length : Math.round(fx.rain.length * 0.6)).map((d, i) => (
              <g key={i}>
                <rect x={d.x} y={d.y - h} width={1} height={d.long ? 4 : 2} />
                <rect x={d.x} y={d.y} width={1} height={d.long ? 4 : 2} />
              </g>
            ))}
          </g>
        )}
        {wet && scene.water && fx.splash.map((s, i) => (
          <rect key={`sp${i}`} x={s.x} y={s.y} width={3} height={1} fill="#d8e6ff" style={{ animation: `firefly ${0.7 + s.d * 0.5}s steps(2) ${s.d}s infinite` }} />
        ))}
        {stormy && (
          <g style={{ animation: 'lightning 8s steps(1) 1.5s infinite', opacity: 0 }}>
            <rect x={0} y={0} width={w} height={h} fill="#e8eeff" opacity={0.35} />
            {boltPixels(fx.bolt.x, H).map((p, i) => <rect key={i} x={p.x} y={p.y} width={1} height={1} fill="#fffde0" />)}
          </g>
        )}
      </svg>
      {caption && (
        <span className="pointer-events-none absolute top-2 right-2 z-10 hidden rounded-full bg-zinc-950/60 px-2.5 py-0.5 font-ui text-[11px] font-bold text-zinc-100 sm:block" title="The sky follows your clock; Darwin weather and seasons.">
          {skyCaption(sky, biomeId)}
        </span>
      )}
      {children && <div className="relative h-full">{children}</div>}
    </div>
  )
})
