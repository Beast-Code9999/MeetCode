import { Link } from 'react-router-dom'
import type { Equipped } from '../lib/types'
import { useEquipped } from '../hooks/useEquipped'

/** Username with the prestige prefix (⭐ ×N, SPEC §4.1) and equipped name colour. */
export function PlayerName({ username, prestige = 0, equipped, link = true, className = '' }: { username: string; prestige?: number; equipped?: Equipped | null; link?: boolean; className?: string }) {
  const { nameClass } = useEquipped(equipped)
  const body = (
    <>
      {prestige > 0 && <span className="mr-1 text-amber-300">⭐×{prestige}</span>}
      <span className={nameClass}>{username}</span>
    </>
  )
  const cls = `truncate font-ui font-bold ${className}`
  return link ? (
    <Link to={`/profile/${username}`} className={`${cls} hover:underline`}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  )
}
