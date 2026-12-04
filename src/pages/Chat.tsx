import { useEffect, useState } from 'react'
import { useChat } from '../hooks/useChat'
import { useChomp, useChompPosts } from '../hooks/useChomp'
import { useChatPings, usePresence } from '../hooks/useCtx'
import { useNow } from '../hooks/useNow'
import { usePrefs } from '../hooks/usePrefs'
import { useTyping } from '../hooks/useTyping'
import { COMMANDS } from '../lib/chat'
import { CHOMP_COMMANDS } from '../lib/chomp'
import { ChatView } from '../components/ChatPanel'
import { Campfire } from '../components/chat/Campfire'
import { OnlineList } from '../components/OnlineList'
import { Chomp } from '../components/pixel/Croc'
import { PixelCard, SpeechBubble } from '../components/pixel/kit'
import { STICKERS } from '../lib/stickers'

const POPUPS = { all: 'Every message', mentions: 'Only @mentions', off: 'Off' } as const

/** 🔥 Swamp Chat: the whole group's campfire (SPEC §24, §31). */
export default function Chat() {
  const { setActivity } = usePresence()
  const { lastSeenId, markSeen } = useChatPings()
  const [prefs, setPrefs] = usePrefs()
  const chat = useChat('swamp')
  const typing = useTyping('swamp')
  const chomp = useChomp(true)
  const now = useNow(5000)
  const posts = useChompPosts(chomp, chat.messages, now)
  // where you left off, frozen when you open the page (the line stays put while you read)
  const [seenAtOpen] = useState(lastSeenId)
  const newest = chat.messages?.[chat.messages.length - 1]?.id

  useEffect(() => {
    setActivity(null, 'is yapping at the campfire 🔥')
    return () => setActivity(null)
  }, [setActivity])
  useEffect(() => {
    if (newest) markSeen(newest)
  }, [newest, markSeen])

  return (
    <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 p-3 pb-24 md:pb-6 lg:h-[calc(100vh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_18rem]">
      <PixelCard title="Swamp Chat" icon="chat" className="flex min-h-0 flex-col" bodyClass="flex min-h-0 flex-1 flex-col gap-2"
        action={
          <button onClick={() => setPrefs({ chatMoments: !prefs.chatMoments })} aria-pressed={prefs.chatMoments}
            className={`rounded-full px-2.5 py-1 font-ui text-xs font-bold ${prefs.chatMoments ? 'bg-amber-400/20 text-amber-200' : 'bg-zinc-800 text-zinc-400'}`}
            title="First bloods, rank-ups, duels and more, dropped into the chat">
            🔥 Game moments: {prefs.chatMoments ? 'on' : 'off'}
          </button>
        }>
        <Campfire messages={chat.messages} typers={typing.typers} chomp={{ solves: chomp.solves, posts }} className="h-36 shrink-0 sm:h-44" />
        <ChatView chat={chat} typing={typing} chomp={chomp} lastSeenId={seenAtOpen} className="h-[60vh] lg:h-auto lg:min-h-0 lg:flex-1" />
      </PixelCard>
      <aside className="space-y-4 lg:overflow-y-auto">
        <div className="flex items-end gap-2">
          <Chomp pose="wink" scale={1.5} />
          <SpeechBubble tail="left" className="mb-4 text-xs">Pull up a log! Roast code, not critters. Need me? Say <b>@chomp</b> 🐊</SpeechBubble>
        </div>
        <PixelCard title="Who's around" icon="bell">
          <OnlineList />
        </PixelCard>
        <PixelCard title="Chat pop-ups" icon="megaphone">
          <p className="mb-2 text-sm text-zinc-300">When a mate chats while you're on another page:</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Chat pop-ups">
            {(Object.keys(POPUPS) as (keyof typeof POPUPS)[]).map((k) => (
              <button key={k} role="radio" aria-checked={prefs.chatPopups === k} onClick={() => setPrefs({ chatPopups: k })}
                className={`rounded-full px-2.5 py-1 font-ui text-xs font-bold ${prefs.chatPopups === k ? 'bg-croc-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}>
                {POPUPS[k]}
              </button>
            ))}
          </div>
        </PixelCard>
        <PixelCard title="Pro tips" icon="hint">
          <ul className="space-y-1 text-sm text-zinc-300">
            <li>• <b>@name</b> pings a friend (Tab to autocomplete)</li>
            <li>• Ask the host: <b className="text-croc-300">@chomp</b> + {CHOMP_COMMANDS.map((c) => c.name).join(' · ')}</li>
            <li>• Type <b>/</b> for commands: {COMMANDS.map((c) => `/${c.name}`).join(' ')}</li>
            <li>• Wrap code in <code className="text-amber-200">```</code> to share a snippet</li>
            <li>• Paste a problem link and it turns into a card</li>
            <li>• 🎁 sends a sticker of <i>your</i> critter ({Object.keys(STICKERS).length} poses)</li>
            <li>• Chatting counts toward social missions ✨</li>
          </ul>
        </PixelCard>
      </aside>
    </main>
  )
}
