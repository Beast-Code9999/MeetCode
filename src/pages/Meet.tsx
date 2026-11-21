import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { usePresence } from '../hooks/useCtx'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { frame, PANEL_DARK } from '../lib/frame'
import { newRoomCode } from '../lib/rooms'
import { Avatar } from '../components/Avatar'
import { Chomp } from '../components/pixel/Croc'
import { PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { input } from '../components/styles'

/** Meet rooms (SPEC §24): code together, live. */
export default function Meet() {
  const navigate = useNavigate()
  const { online } = usePresence()
  const { byId } = useLeaderboard()
  const [code, setCode] = useState('')
  const rooms = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const o of online) if (o.room) m.set(o.room, [...(m.get(o.room) ?? []), o.user_id])
    return [...m]
  }, [online])
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-3 pb-24 md:pb-6">
      <div className="flex flex-wrap items-end gap-3">
        <Chomp pose="happy" scale={2} hat="party" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl">Meet rooms</h1>
          <SpeechBubble className="mt-1 text-sm">It's called MeetCode for a reason! Grab your mates, pick a problem, race it out live, chat the whole way.</SpeechBubble>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <PixelCard title="Start a room" icon="megaphone">
          <p className="text-sm text-zinc-300">You'll be the host: pick the problem and fire the starting gun. Share the link and anyone can drop in.</p>
          <PixelButton className="mt-3" size="lg" icon="sparkle" onClick={() => navigate(`/meet/${newRoomCode()}`)}>New room</PixelButton>
        </PixelCard>
        <PixelCard title="Join by code" icon="poke">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = code.trim().toLowerCase(); if (/^[a-z0-9-]{4,40}$/.test(c)) navigate(`/meet/${c}`) }}>
            <input className={input} placeholder="salty-barra-42" value={code} onChange={(e) => setCode(e.target.value)} />
            <PixelButton type="submit" tone="billabong">Join</PixelButton>
          </form>
        </PixelCard>
      </div>
      <PixelCard title="Live rooms" icon="bell">
        {rooms.length === 0 ? (
          <p className="text-sm text-zinc-400">No rooms open right now. Start one and nudge your mates! 👉</p>
        ) : (
          <ul className="space-y-2">
            {rooms.map(([room, ids]) => (
              <motion.li key={room} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 p-2" style={frame(PANEL_DARK, 2)}>
                <span className="font-ui font-bold">🎉 {room}</span>
                <span className="flex -space-x-2">{ids.slice(0, 6).map((id) => <Avatar key={id} user={byId.get(id)} size={28} />)}</span>
                <span className="font-ui text-xs text-zinc-400">{ids.length} critter{ids.length === 1 ? '' : 's'}</span>
                <PixelButton className="ml-auto" size="sm" onClick={() => navigate(`/meet/${room}`)}>Join</PixelButton>
              </motion.li>
            ))}
          </ul>
        )}
      </PixelCard>
    </main>
  )
}
