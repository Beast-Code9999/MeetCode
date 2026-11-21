import type { CrocUser } from '../lib/cosmetics'
import { useCrocLook } from '../hooks/useEquipped'
import { CritterAvatar, type Pose } from './pixel/Croc'

interface Props {
  user?: CrocUser | null
  size?: number
  pose?: Pose
  alive?: boolean
  dim?: boolean
  className?: string
  /** override the hat (e.g. evolution previews) */
  hat?: string | null
}

/** A player's avatar is their critter: species + skin + equipped hat (or tier hat) + frame. */
export function Avatar({ user, size = 36, pose = 'idle', alive, dim, className, hat }: Props) {
  const look = useCrocLook(user)
  return (
    <CritterAvatar
      species={look.species}
      skin={look.skin}
      hat={hat !== undefined ? hat : look.hat}
      ring={look.ring}
      badge={look.frameEmoji}
      size={size}
      pose={pose}
      alive={alive}
      dim={dim}
      className={className}
      title={user?.username ? `${user.username}'s ${look.speciesName.toLowerCase()}, ${look.critterName}` : undefined}
    />
  )
}
