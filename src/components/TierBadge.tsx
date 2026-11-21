import { tierFor, tierIndex } from '../lib/ranking'
import { TIER_HATS } from '../lib/sprites'
import { CrocAvatar } from './pixel/Croc'

interface Props {
  mp: number
  size?: 'sm' | 'md' | 'lg'
  showName?: boolean
  /** show the tier's evolution croc instead of the emoji */
  croc?: boolean
}

const SIZES = { sm: 'text-xs gap-1', md: 'text-sm gap-1.5', lg: 'text-lg gap-2' }
const CROC = { sm: 18, md: 22, lg: 30 }

export function TierBadge({ mp, size = 'md', showName = true, croc = false }: Props) {
  const tier = tierFor(mp)
  return (
    <span className={`inline-flex items-center font-ui font-bold whitespace-nowrap ${SIZES[size]}`} title={tier.name}>
      {croc ? <CrocAvatar size={CROC[size]} hat={TIER_HATS[tierIndex(mp)]} bg="transparent" /> : <span aria-hidden>{tier.emoji}</span>}
      {showName && <span className={tier.color}>{tier.name}</span>}
    </span>
  )
}
