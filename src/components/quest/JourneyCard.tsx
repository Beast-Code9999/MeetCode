import { useMemo } from 'react'
import { bugName } from '../../lib/bugs'
import type { CrocLook } from '../../lib/cosmetics'
import { currentLevel, currentWorld, QUEST_LEVEL_IDS, worldStates } from '../../lib/questMap'
import { CritterAvatar } from '../pixel/Croc'
import { PixelBar, PixelButton, PixelCard } from '../pixel/kit'

/**
 * SPEC §30 A player's quest journey on their profile: every world as a hex, their critter on the world they're in,
 * your faded twin on yours, and a button to visit their full map.
 */
export function JourneyCard({ name, isMe, solved, look, mySolved, myLook }: { name: string; isMe: boolean; solved: Set<string>; look: CrocLook; mySolved: Set<string> | null; myLook: CrocLook | null }) {
  const worlds = useMemo(() => worldStates(solved), [solved])
  const cw = currentWorld(worlds)
  const here = currentLevel(cw)
  const mine = useMemo(() => (mySolved && !isMe ? currentWorld(worldStates(mySolved)) : null), [mySolved, isMe])
  const done = QUEST_LEVEL_IDS.filter((id) => solved.has(id)).length
  const diff = mySolved && !isMe ? QUEST_LEVEL_IDS.filter((id) => mySolved.has(id)).length - done : 0
  return (
    <PixelCard title={isMe ? 'Your journey' : `${name}'s journey`} icon="map"
      action={<PixelButton size="sm" tone={isMe ? 'mango' : 'billabong'} icon="map" to={isMe ? '/' : `/quest/${name}`}>{isMe ? 'Open my map' : `Visit ${name}'s map 👀`}</PixelButton>}>
      <p className="font-ui text-sm text-zinc-200">
        {worlds.every((w) => w.cleared) ? '👑 Every world cleared!' : <>{cw.quest.emoji} World {cw.index + 1}, <b>{cw.quest.name}</b>: {here?.boss ? `facing the boss, ${cw.quest.bossName}` : here ? `squashing ${bugName(here.id)}` : 'exploring'}.</>}
        {!isMe && mySolved && <span className="text-amber-200"> {diff > 0 ? `You're ${diff} levels ahead.` : diff < 0 ? `${-diff} levels ahead of you.` : 'Neck and neck with you.'}</span>}
      </p>
      <PixelBar className="mt-2" value={done / QUEST_LEVEL_IDS.length} height={8} label={`${done}/${QUEST_LEVEL_IDS.length} levels`} />
      <div className="flex flex-wrap justify-center gap-x-1 gap-y-3 pt-6 pb-4">
        {worlds.map((w, i) => {
          const them = w.quest.id === cw.quest.id
          const you = mine?.quest.id === w.quest.id
          return (
            <div key={w.quest.id} title={`${w.quest.name}: ${w.done}/${w.total}${w.cleared ? ' ✓' : ''}`} className={`relative ${i % 2 ? 'mt-8' : ''}`}>
              <div className={`flex h-[5rem] w-[5.2rem] flex-col items-center justify-center px-2.5 text-center ${w.cleared ? 'bg-gradient-to-br from-croc-400 to-billabong-600' : w.done ? 'bg-gradient-to-br from-zinc-700 to-croc-900' : 'bg-zinc-800'}`}
                style={{ clipPath: 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)' }}>
                <span className={`text-xl ${w.unlocked ? '' : 'opacity-30 grayscale'}`}>{w.quest.emoji}</span>
                <span className="font-ui text-[9px] leading-[1.1] font-bold">{w.quest.name}</span>
              </div>
              {them && (
                <span className="absolute -top-7 left-1/2 -translate-x-1/2 animate-bob" aria-label={`${isMe ? 'You are' : `${name} is`} here`}>
                  <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} size={30} bg="transparent" ring="transparent" pose="happy" />
                </span>
              )}
              {you && myLook && (
                <span className={`absolute -bottom-4 opacity-60 ${them ? 'right-0' : 'left-1/2 -translate-x-1/2'}`} title="You are here on your own map">
                  <CritterAvatar species={myLook.species} skin={myLook.skin} hat={myLook.hat} size={24} bg="transparent" ring="transparent" pose="wink" />
                </span>
              )}
            </div>
          )
        })}
      </div>
      {!isMe && myLook && <p className="mt-2 text-center font-ui text-[11px] text-zinc-500">Bouncing critter = {name} · faded critter = you</p>}
    </PixelCard>
  )
}
