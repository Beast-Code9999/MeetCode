import { motion } from 'framer-motion'
import type { LeaderRow } from '../lib/types'
import { useCrocLook } from '../hooks/useEquipped'
import { frame } from '../lib/frame'
import { Critter } from './pixel/Croc'
import { PlayerName } from './PlayerName'
import { TierBadge } from './TierBadge'

const SPOTS = [
  { place: 1, medal: '🥇', h: 'h-24', colors: { edge: '#6b4507', fill: '#ffc53d', light: '#ffe08a', dark: '#d98715' }, order: 'order-2' },
  { place: 2, medal: '🥈', h: 'h-16', colors: { edge: '#2a3340', fill: '#b8c4d0', light: '#dfe7ee', dark: '#8c99a6' }, order: 'order-1' },
  { place: 3, medal: '🥉', h: 'h-11', colors: { edge: '#4a2a12', fill: '#d9874a', light: '#f0ad78', dark: '#a8612c' }, order: 'order-3' },
]

function PodiumCroc({ r, place }: { r: LeaderRow; place: number }) {
  const look = useCrocLook(r)
  return <Critter species={look.species} skin={look.skin} hat={place === 1 ? 'crown' : look.hat} pose={place === 1 ? 'happy' : 'idle'} scale={place === 1 ? 1.6 : 1.3} />
}

export function Podium({ rows, score, unit = '' }: { rows: LeaderRow[]; score: (r: LeaderRow) => number; unit?: string }) {
  return (
    <div className="grid grid-cols-3 items-end gap-2 px-1 pt-2">
      {SPOTS.map((spot, i) => {
        const r = rows[i]
        return (
          <div key={spot.place} className={`flex min-w-0 flex-col items-center ${spot.order}`}>
            {r ? (
              <motion.div
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 240, damping: 18, delay: i * 0.1 }}
                className="flex w-full min-w-0 flex-col items-center gap-0.5 text-center"
              >
                <motion.div animate={spot.place === 1 ? { y: [0, -4, 0] } : undefined} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 0.8 }} className="flex max-w-full justify-center overflow-hidden">
                  <PodiumCroc r={r} place={spot.place} />
                </motion.div>
                <span className="max-w-full truncate text-sm">
                  <span className="mr-1">{spot.medal}</span>
                  <PlayerName username={r.username} prestige={r.prestige} equipped={r.equipped} />
                </span>
                <TierBadge mp={r.mp} size="sm" showName={false} />
                <span className="font-ui text-base font-bold text-amber-300 tabular-nums">
                  {score(r)} <span className="text-xs text-zinc-400">{unit}</span>
                </span>
              </motion.div>
            ) : (
              <div className="mb-2 font-ui text-sm text-zinc-600">— empty —</div>
            )}
            <div className={`mt-1 flex w-full items-start justify-center pt-1 font-arcade text-lg text-black/40 ${spot.h}`} style={frame(spot.colors, 3)}>
              {spot.place}
            </div>
          </div>
        )
      })}
    </div>
  )
}
