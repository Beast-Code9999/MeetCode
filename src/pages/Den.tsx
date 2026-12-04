import { useCallback, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { MembersOnly } from '../components/MembersOnly'
import { useCosmetics, useGuest } from '../hooks/useCtx'
import { useDen, type DenData } from '../hooks/useDen'
import { useToasts } from '../hooks/useToasts'
import {
  artSize, clampPlace, cleanLayout, DEN_ITEMS, DEN_PALETTE, denArt, FLOOR_IDS, FLOORS, MAX_ITEMS, newSpot, STARTER_LAYOUT, WALL_IDS, WALLS, type Placed,
} from '../lib/den'
import { frame, PANEL_DARK } from '../lib/frame'
import { play } from '../lib/sfx'
import { DenRoom } from '../components/den/DenRoom'
import { Sprite } from '../components/pixel/Sprite'
import { Chomp } from '../components/pixel/Croc'
import { Chip, PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { Spinner } from '../components/ui'

interface Draft { layout: Placed[]; wall: string; floor: string }

/** The editing panel: what you own but haven't placed, wall + floor styles, and the selected thing's controls. */
function Decorator({ draft, setDraft, owned, selected, setSelected }: {
  draft: Draft
  setDraft: (fn: (d: Draft) => Draft) => void
  owned: Set<string>
  selected: string | null
  setSelected: (id: string | null) => void
}) {
  const placed = new Set(draft.layout.map((p) => p.i))
  const mine = DEN_ITEMS.filter((d) => d.price === 0 || owned.has(d.id))
  const tray = mine.filter((d) => !placed.has(d.id))
  const has = (id: string) => id === 'wall-wood' || id === 'floor-planks' || owned.has(id)
  const sel = selected ? DEN_ITEMS.find((d) => d.id === selected) : undefined
  const nudge = (dx: number, dy: number) =>
    setDraft((d) => ({ ...d, layout: d.layout.map((p) => (p.i === selected ? clampPlace({ ...p, x: p.x + dx, y: p.y + dy }) : p)) }))

  return (
    <div className="space-y-3">
      {sel ? (
        <div className="flex flex-wrap items-center gap-2 p-2" style={frame(PANEL_DARK, 2)} aria-label="Selected furniture">
          <span className="mr-auto font-ui text-sm font-bold">✋ {sel.name}</span>
          {([[-4, 0, '←'], [4, 0, '→'], [0, -4, '↑'], [0, 4, '↓']] as const).map(([dx, dy, l]) => (
            <PixelButton key={l} size="sm" tone="stone" onClick={() => nudge(dx, dy)} aria-label={`Move ${l}`}>{l}</PixelButton>
          ))}
          <PixelButton size="sm" tone="stone" onClick={() => setDraft((d) => ({ ...d, layout: d.layout.map((p) => (p.i === selected ? { ...p, f: !p.f } : p)) }))}>⇋ Flip</PixelButton>
          <PixelButton size="sm" tone="danger" onClick={() => { setDraft((d) => ({ ...d, layout: d.layout.filter((p) => p.i !== selected) })); setSelected(null) }}>Put away</PixelButton>
        </div>
      ) : (
        <p className="text-sm text-zinc-400">Drag things around the room. Tap something to flip it or put it away.</p>
      )}

      <div>
        <p className="mb-1.5 font-ui text-xs font-extrabold tracking-wider text-zinc-400 uppercase">Your stuff ({tray.length} to place)</p>
        {tray.length === 0 ? (
          <p className="text-sm text-zinc-400">Everything's out! <Link to="/shop?tab=den" className="font-bold text-amber-300 underline">Get more furniture →</Link></p>
        ) : (
          <div className="flex flex-wrap gap-2" aria-label="Furniture to place">
            {tray.map((d) => {
              const { w, h } = artSize(d.art)
              const scale = Math.min(2, 44 / Math.max(w, h))
              return (
                <button key={d.id} type="button" disabled={draft.layout.length >= MAX_ITEMS} title={d.name} aria-label={`Place ${d.name}`}
                  onClick={() => { setDraft((dr) => ({ ...dr, layout: [...dr.layout, newSpot(d.id, dr.layout)] })); setSelected(d.id); play('pop', 0.4) }}
                  className="px-press flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-xl bg-zinc-800 p-1 hover:bg-zinc-700">
                  <Sprite grid={denArt(d.art)} palette={DEN_PALETTE} scale={scale} />
                  <span className="w-full truncate text-center font-ui text-[10px] text-zinc-300">{d.name}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {(['wall', 'floor'] as const).map((kind) => (
          <div key={kind}>
            <p className="mb-1.5 font-ui text-xs font-extrabold tracking-wider text-zinc-400 uppercase">{kind === 'wall' ? 'Wallpaper' : 'Floor'}</p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={kind === 'wall' ? 'Wallpaper' : 'Floor'}>
              {(kind === 'wall' ? WALL_IDS : FLOOR_IDS).map((id) => {
                const s = (kind === 'wall' ? WALLS : FLOORS)[id]
                const on = draft[kind] === id
                const ok = has(`${kind}-${id}`)
                return (
                  <button key={id} type="button" role="radio" aria-checked={on} disabled={!ok} title={ok ? s.name : `${s.name}: in the shop`}
                    onClick={() => setDraft((d) => ({ ...d, [kind]: id }))}
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-ui text-xs font-bold ${on ? 'bg-croc-500 text-zinc-950' : ok ? 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700' : 'bg-zinc-900 text-zinc-500'}`}>
                    <span className="h-3 w-3 rounded-sm ring-1 ring-black/40" style={{ background: s.base }} />{s.name}{!ok && ' 🔒'}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function DenView({ den, save, like }: { den: DenData } & Pick<ReturnType<typeof useDen>, 'save' | 'like'>) {
  const { profile, refreshProfile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { owned } = useCosmetics()
  const { push } = useToasts()
  const isMe = profile?.id === den.owner.id
  const saved = useMemo<Draft>(() => ({ layout: den.layout ?? STARTER_LAYOUT, wall: den.wall, floor: den.floor }), [den])
  const [draft, setDraftState] = useState<Draft | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cosy, setCosy] = useState({ liked: den.liked, likes: den.likes })
  const setDraft = useCallback((fn: (d: Draft) => Draft) => setDraftState((d) => (d ? fn(d) : d)), [])
  const view = draft ?? saved
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved)

  const onMove = useCallback((id: string, x: number, y: number) => {
    setDraft((d) => ({ ...d, layout: d.layout.map((p) => (p.i === id ? clampPlace({ ...p, x, y }) : p)) }))
  }, [setDraft])

  const doSave = async () => {
    if (!draft) return
    if (isGuest) return openSignup('decorate your den')
    setBusy(true)
    const err = await save(cleanLayout(draft.layout, owned), draft.wall, draft.floor)
    setBusy(false)
    if (err) return push({ croc: 'wow', title: 'Den', body: err })
    play('chest')
    push({ tone: 'success', croc: 'happy', title: 'Den saved! 🏠', body: 'Your mates can drop by from your profile.' })
    setDraftState(null)
    setSelected(null)
  }
  const doLike = async () => {
    if (isGuest) return openSignup('cheer on dens')
    const err = await like()
    if (err) return push({ croc: 'wow', title: 'Den', body: err })
    play('coin')
    setCosy((c) => ({ liked: true, likes: c.likes + 1 }))
    void refreshProfile()
  }

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden p-1.5" style={frame(PANEL_DARK, 2)}>
        <DenRoom layout={view.layout} wall={view.wall} floor={view.floor} owner={den.owner} editing={!!draft}
          selected={selected} onSelect={setSelected} onMove={onMove} />
        {!draft && den.layout === null && (
          <span className="absolute top-3 left-3 rounded-full bg-zinc-950/70 px-2.5 py-0.5 font-ui text-xs font-bold text-zinc-100">
            {isMe ? '📦 Just moved in!' : `📦 ${den.owner.username} just moved in`}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isMe ? (
          draft ? (
            <>
              <PixelButton tone="croc" icon="star" disabled={busy || !dirty} onClick={() => void doSave()}>{busy ? 'Saving…' : 'Save den'}</PixelButton>
              <PixelButton tone="stone" onClick={() => { setDraftState(null); setSelected(null) }}>Cancel</PixelButton>
              <span className="text-xs text-zinc-400">{view.layout.length}/{MAX_ITEMS} things{dirty ? ' · unsaved changes' : ''}</span>
            </>
          ) : (
            <>
              <PixelButton tone="mango" icon="hammer" onClick={() => setDraftState({ ...saved, layout: [...saved.layout] })}>Decorate</PixelButton>
              <PixelButton tone="stone" icon="cart" to="/shop?tab=den">Furniture shop</PixelButton>
            </>
          )
        ) : (
          <PixelButton tone={cosy.liked ? 'stone' : 'mango'} disabled={cosy.liked} onClick={() => void doLike()}>
            {cosy.liked ? '🔥 You said it\'s cosy' : `🔥 Cosy! (+5 🪙 for ${den.owner.username})`}
          </PixelButton>
        )}
        <Chip tone="ink">🔥 {cosy.likes} cosy</Chip>
        {!isMe && <PixelButton tone="stone" size="sm" to={`/profile/${den.owner.username}`}>Profile</PixelButton>}
      </div>

      {draft && <PixelCard title="Decorate" icon="hammer"><Decorator draft={draft} setDraft={setDraft} owned={owned} selected={selected} setSelected={setSelected} /></PixelCard>}

      {den.visitors.length > 0 && (
        <p className="text-sm text-zinc-400">Recent visitors: {den.visitors.map((v, i) => <span key={v}>{i ? ', ' : ''}<Link to={`/den/${v}`} className="font-bold text-billabong-300 hover:underline">{v}</Link></span>)}</p>
      )}
    </div>
  )
}

/** SPEC §33 🏠 /den/:username: a critter's room. Yours to decorate, your mates' to visit. */
export default function Den() {
  const { username } = useParams()
  const { profile } = useAuth()
  const { den, save, like } = useDen(username)
  if (!username) return profile?.username ? <Navigate to={`/den/${profile.username}`} replace /> : <Spinner />
  const isMe = profile?.username === username
  // SPEC §34 friends' dens are for members; a guest can still decorate their own
  if (!isMe && profile?.is_guest) return <MembersOnly what="visit your mates' dens"><></></MembersOnly>
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <div className="flex flex-wrap items-end gap-3">
        <Chomp pose="wink" scale={1.6} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl">{isMe ? 'Your den' : `${username}'s den`}</h1>
          <SpeechBubble className="mt-1 text-sm">
            {isMe ? 'Home sweet billabong! Buy furniture with coins, then drag it wherever you like.' : `Wipe your feet! Leave a 🔥 if ${username}'s den is cosy.`}
          </SpeechBubble>
        </div>
      </div>
      {den === undefined ? <Spinner label="Knocking on the door…" /> : den === null ? (
        <PixelCard title="No den here" icon="home"><p className="text-sm text-zinc-300">Couldn't find a den for <b>{username}</b>.</p></PixelCard>
      ) : (
        <DenView key={`${den.owner.id}:${den.updated_at}:${den.likes}`} den={den} save={save} like={like} />
      )}
    </main>
  )
}
