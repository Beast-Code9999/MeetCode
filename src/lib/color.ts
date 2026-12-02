// Colour maths for the living billabong + app themes. OKLCH keeps lightness perceptual, so a theme can swap
// hue/chroma while every text/background pair keeps the contrast the default "Night Swamp" palette was tuned for.

export type Oklch = { l: number; c: number; h: number }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
}

const toLinear = (v: number) => {
  const s = v / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const fromLinear = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(toLinear)
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  const c = Math.hypot(A, B)
  const h = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360
  return { l: L, c, h }
}

/** Linear sRGB (may be out of gamut) for an OKLCH colour. */
function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ]
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -0.0005 && v <= 1.0005)

/** OKLCH → hex, reducing chroma (never lightness or hue) until the colour fits in sRGB. */
export function oklchToHex(col: Oklch): string {
  let c = col.c
  let rgb = oklchToLinear({ ...col, c })
  for (let i = 0; i < 24 && !inGamut(rgb); i++) {
    c *= 0.9
    rgb = oklchToLinear({ ...col, c })
  }
  const [r, g, b] = rgb.map((v) => fromLinear(clamp01(v)))
  return rgbToHex(r, g, b)
}

/** Straight sRGB mix, t = 0 → a, 1 → b. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  const k = clamp01(t)
  return rgbToHex(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k)
}

/** Multiply by a light colour (white = unchanged): how scenery is lit at dusk / night. */
export function multiply(a: string, light: string): string {
  const x = hexToRgb(a)
  const y = hexToRgb(light)
  return rgbToHex((x[0] * y[0]) / 255, (x[1] * y[1]) / 255, (x[2] * y[2]) / 255)
}

/** WCAG relative luminance + contrast ratio (used by tests to keep themes readable). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Shortest-path hue interpolation. */
export function lerpHue(a: number, b: number, t: number): number {
  const d = ((b - a + 540) % 360) - 180
  return (a + d * t + 360) % 360
}

/**
 * Re-hue a colour: keep its OKLCH lightness (so contrast holds), take the target hue, and scale chroma.
 * `chroma` is a multiplier on the source chroma, or an absolute target when `absolute` is set.
 */
export function rehue(hex: string, hue: number, chroma = 1, absolute = false): string {
  const o = hexToOklch(hex)
  return oklchToHex({ l: o.l, c: absolute ? chroma : o.c * chroma, h: hue })
}
