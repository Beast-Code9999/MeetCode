import { useEffect } from 'react'
import { usePresence } from '../hooks/useCtx'
import { ChatPanel } from '../components/ChatPanel'
import { OnlineList } from '../components/OnlineList'
import { Chomp } from '../components/pixel/Croc'
import { PixelCard, SpeechBubble } from '../components/pixel/kit'
import { STICKERS } from '../lib/stickers'

/** Swamp Chat: the whole group's banter channel (SPEC §24). */
export default function Chat() {
  const { setActivity } = usePresence()
  useEffect(() => {
    setActivity(null, 'is yapping in Swamp Chat 💬')
    return () => setActivity(null)
  }, [setActivity])
  return (
    <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 p-3 pb-24 md:pb-6 lg:h-[calc(100vh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_18rem]">
      <PixelCard title="Swamp Chat" icon="chat" className="flex min-h-0 flex-col" bodyClass="flex min-h-0 flex-1 flex-col">
        <ChatPanel room="swamp" className="h-[70vh] lg:h-auto lg:flex-1" />
      </PixelCard>
      <aside className="space-y-4">
        <div className="flex items-end gap-2">
          <Chomp pose="wink" scale={1.5} />
          <SpeechBubble tail="left" className="mb-4 text-xs">Keep it fun, keep it friendly. Roast code, not critters. 🐊</SpeechBubble>
        </div>
        <PixelCard title="Who's around" icon="bell">
          <OnlineList />
        </PixelCard>
        <PixelCard title="Pro tips" icon="hint">
          <ul className="space-y-1 text-sm text-zinc-300">
            <li>• <b>@name</b> pings a friend (Tab to autocomplete)</li>
            <li>• 🎁 sends a sticker of <i>your</i> critter ({Object.keys(STICKERS).length} poses)</li>
            <li>• Hover a message to react or reply</li>
            <li>• Chatting counts toward social missions ✨</li>
          </ul>
        </PixelCard>
      </aside>
    </main>
  )
}
