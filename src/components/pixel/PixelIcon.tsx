import { ICON_PALETTE, ICONS, type IconName } from '../../lib/sprites'
import { Sprite } from './Sprite'

/** Pixel icon from the sprite library. `size` ≈ rendered height in px. */
export function PixelIcon({ name, size = 18, className, title }: { name: IconName; size?: number; className?: string; title?: string }) {
  const grid = ICONS[name]
  const scale = Math.max(1, Math.round(size / grid.length))
  return <Sprite grid={grid} palette={ICON_PALETTE} scale={scale} className={`inline-block shrink-0 align-middle ${className ?? ''}`} title={title} />
}
