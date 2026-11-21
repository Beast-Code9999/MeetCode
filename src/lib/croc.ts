// Chomp, drawn procedurally: simple shapes → auto highlight/shade → outline.
// Semantic pixels (skins recolour them): G body, H highlight, g shade, S scute, B belly, b belly shade,
// W eye white, P pupil, X line, T tooth, M mouth, m tongue, N nostril, I tear, D blush.
import { outline, type Grid } from './pixel.ts'
import { drawEye, Px, shade, tearAt, type Eye, type HeadOpts } from './draw.ts'
export type { Eye, HeadOpts, Mouth } from './draw.ts'

/** Head geometry anchors (used to seat hats): eye dome top-centre, eye centre. */
export const HEAD = { w: 26, h: 18, domeX: 8, domeTop: 1, eyeX: 9, eyeY: 6 } as const

/** Chomp's head facing right, 28×20 after outline. */
export function drawHead({ eye = 'open', mouth = 'smile', blush = false, tear = false }: HeadOpts = {}): Grid {
  const p = new Px(HEAD.w, HEAD.h)
  const open = mouth === 'chomp' || mouth === 'open'
  const lift = mouth === 'chomp' ? 4 : mouth === 'open' ? 2 : 0 // upper jaw swings up

  // cranium + eye dome
  p.ellipse(7.5, 11, 7.2, 6.4, 'G')
  p.ellipse(8.5, 6, 4.6, 4.8, 'G')
  // upper snout (lifts when the jaw opens)
  p.rect(11, 8 - lift, 23, 11 - lift, 'G')
  p.set(24, 9 - lift, 'G')
  p.set(24, 10 - lift, 'G')
  p.rect(20, 7 - lift, 23, 7 - lift, 'G') // nostril bump
  p.set(22, 6 - lift, 'G')
  p.set(23, 7 - lift, '.')
  if (lift) for (let x = 11; x < 15; x++) p.rect(x, 12 - lift, x, 11, 'G') // hinge fills the gap
  // scutes along the snout
  for (const x of [13, 15, 17]) p.set(x, 7 - lift, 'S')
  // lower jaw + belly
  p.rect(6, 12, 22, 14, 'B')
  p.set(23, 12, 'B')
  p.rect(5, 15, 20, 15, 'b')
  p.set(22, 14, '.')
  p.set(21, 15, '.')
  p.set(20, 15, '.')
  p.ellipse(7.5, 11, 7.2, 6.4, 'G', (c) => c === '.') // keep the back of the head round

  // mouth
  if (open) {
    const top = 12 - lift
    p.rect(12, top, 23, 11, 'M')
    p.rect(14, top + 1, 21, 11, 'm', (c) => c === 'M')
    p.rect(14, 11, 21, 11, 'M')
    for (const x of [13, 16, 19, 22]) p.set(x, top, 'T') // upper teeth
    for (const x of [14, 17, 20]) p.set(x, 11, 'T') // lower teeth
    p.set(11, top, 'X')
    p.set(10, top - 1, 'X')
  } else {
    p.rect(11, 12, 24, 12, 'X')
    p.set(10, 11, 'X')
    if (mouth === 'smile' || mouth === 'grin') p.set(9, 10, 'X') // upturned corner = smile
    for (const x of [13, 17, 21]) p.set(x, 13, 'T') // upper teeth hang over the jaw
    for (const x of [15, 19]) p.set(x, 11, 'T') // lower teeth poke up
    if (mouth === 'grin') p.rect(12, 13, 22, 13, 'M', (c) => c === 'B')
    if (mouth === 'o') p.rect(16, 12, 18, 13, 'M')
  }
  p.set(23, 8 - lift, 'N')

  // eye
  const ex = HEAD.eyeX, ey = HEAD.eyeY
  drawEye(p, ex, ey, eye)
  if (blush) p.pts([[12, 10 - lift], [13, 10 - lift]], 'D')
  if (tear) tearAt(p, ex - 2, ey + 4)

  shade(p)
  return outline(p.grid())
}

/** Full-body Chomp facing right (≈ 72×28 after outline). legFrame alternates for a waddle. */
export function drawBody(head: HeadOpts = {}, legFrame = 0): Grid {
  const W = 72, H = 28
  const p = new Px(W, H)
  const headX = 44, headY = 4
  // tail: tapering wedge
  for (let x = 0; x <= 22; x++) {
    const half = 0.6 + x * 0.17
    const cy = 19.5 - (22 - x) * 0.04
    p.rect(x, Math.round(cy - half), x, Math.round(cy + half), 'G')
  }
  // body
  p.ellipse(34, 18, 16.5, 5.6, 'G')
  // belly
  p.ellipse(35, 21.2, 14, 2.6, 'B', (c) => c === 'G')
  // legs
  const legs: [number, number][] = legFrame % 2 ? [[22, 1], [41, -1]] : [[23, 0], [40, 0]]
  for (const [lx, dx] of legs) {
    p.rect(lx, 21, lx + 3, 25, 'G')
    p.rect(lx + dx - 1, 25, lx + dx + 4, 26, 'G')
  }
  // back scutes
  for (let x = 8; x <= 46; x += 2) {
    let y = 0
    while (y < H && p.get(x, y) !== 'G') y++
    if (y > 0 && y < H) p.set(x, y - 1, 'S')
  }
  shade(p, 0)
  // head on top (already outlined/shaded) — merge, then outline the whole silhouette
  const headGrid = drawHead(head)
  headGrid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] !== '.' && row[x] !== 'o') p.set(headX + x, headY + y, row[x])
  })
  return outline(p.grid())
}

/** Just the eye dome + snout above the waterline (scenes, loaders). */
export function drawPeek(eye: Eye = 'open'): Grid {
  const head = drawHead({ eye, mouth: 'flat' })
  return head.slice(0, 11)
}
