import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useCosmetics, useGuest } from '../../hooks/useCtx'
import { useCrocLook } from '../../hooks/useEquipped'
import { usePrefs } from '../../hooks/usePrefs'
import { useToasts } from '../../hooks/useToasts'
import { SLOT_LABEL } from '../../lib/cosmetics'
import { SPECIES_LIST, speciesById } from '../../lib/critters'
import { timeAgo } from '../../lib/feed'
import { frame, PANEL_DARK, TONES } from '../../lib/frame'
import type { ChatPopups } from '../../lib/prefs'
import { tierIndex } from '../../lib/ranking'
import { play, setSoundsEnabled, soundsEnabled } from '../../lib/sfx'
import { SKINS, TIER_HATS } from '../../lib/sprites'
import { supabase } from '../../lib/supabase'
import type { CosmeticType, Profile } from '../../lib/types'
import { CodeHintSettings } from '../CodeHintSettings'
import { LeaveGuestModal } from '../LeaveGuestModal'
import { CritterAvatar } from '../pixel/Croc'
import { Chip, PixelButton, PixelCard } from '../pixel/kit'
import { input } from '../styles'
import { SkySettings, ThemePicker } from '../ThemePicker'
import { Toggle } from './Toggle'

const OTHER_SLOTS = (Object.keys(SLOT_LABEL) as CosmeticType[]).filter((s) => s !== 'croc_hat')
const DEVICE = <p className="mt-1 text-xs text-zinc-500">Saved on this device.</p>

/** Equip a cosmetic (or '' for the default) and refresh. */
function useEquip() {
  const { refreshProfile } = useAuth()
  const { byId } = useCosmetics()
  const { push } = useToasts()
  return async (slot: CosmeticType, id: string) => {
    const { error } = await supabase.rpc('set_equipped', { p_slot: slot, p_cosmetic_id: id || null })
    if (error) push({ croc: 'wow', title: 'Equip', body: error.message })
    else if (slot === 'rankup_sound' && id) play((byId.get(id)?.data.sound ?? 'rankup') as 'rankup')
    void refreshProfile()
  }
}

// ─────────────────────────────────────────────────────────── 🐊 Critter
export function CritterSection({ profile }: { profile: Profile }) {
  const { refreshProfile } = useAuth()
  const { byId, owned } = useCosmetics()
  const { push } = useToasts()
  const equip = useEquip()
  const look = useCrocLook(profile)
  const [crocName, setCrocName] = useState(profile.croc?.name ?? speciesById(profile.croc?.species).defaultName)
  const ownedSkins = new Set([...owned].map((id) => byId.get(id)).filter((c) => c?.type === 'croc_skin').map((c) => c!.data.skin))
  const ownedHats = [...owned].map((id) => byId.get(id)).filter((c) => c?.type === 'croc_hat')

  const saveCroc = async (skin: string, name = crocName, species = look.species) => {
    const { error } = await supabase.rpc('set_critter', { p_species: species, p_skin: skin, p_name: name })
    if (error) push({ croc: 'wow', title: 'Critter', body: error.message })
    else play('pop')
    void refreshProfile()
  }
  /** Switching critters keeps a custom name, but swaps a default one (Chomp → Skip). */
  const switchSpecies = (id: string) => {
    if (id === look.species) return
    const name = !crocName || crocName === speciesById(look.species).defaultName ? speciesById(id).defaultName : crocName
    setCrocName(name)
    void saveCroc(look.skin, name, id)
  }
  const pick = (on: boolean) => frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')

  return (
    <>
      <PixelCard title="Critter" icon="heart">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Critter">
          {SPECIES_LIST.map((c) => {
            const on = look.species === c.id
            return (
              <button key={c.id} role="radio" aria-checked={on} onClick={() => switchSpecies(c.id)} className="px-press flex flex-col items-center px-1 pt-1 pb-1.5" style={pick(on)} title={c.blurb}>
                <CritterAvatar species={c.id} skin={look.skin} size={52} bg="transparent" ring="transparent" pose={on ? 'happy' : 'idle'} />
                <span className={`text-center font-ui text-xs leading-tight font-extrabold ${on ? 'text-zinc-950' : 'text-zinc-200'}`}>{c.name}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-sm text-zinc-300">{speciesById(look.species).blurb} All critters are free; your MP, hats and skins come with you.</p>
      </PixelCard>

      <PixelCard title="Skin & name" icon="egg">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {SKINS.map((s) => {
            const have = s.free || ownedSkins.has(s.id)
            const on = look.skin === s.id
            return (
              <button key={s.id} disabled={!have} onClick={() => void saveCroc(s.id)} className="px-press flex flex-col items-center p-1 disabled:cursor-not-allowed" style={pick(on)} title={have ? s.name : `${s.name}: unlock via the Season Pass, mystery boxes or the Wardrobe`}>
                <CritterAvatar species={look.species} skin={s.id} size={52} bg="transparent" ring="transparent" dim={!have} pose={on ? 'happy' : 'idle'} />
                <span className={`font-ui text-[11px] font-bold ${on ? 'text-zinc-950' : 'text-zinc-300'}`}>{have ? s.name : `🔒 ${s.name}`}</span>
              </button>
            )
          })}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void saveCroc(look.skin, crocName) }}>
          <input className={input} maxLength={16} value={crocName} onChange={(e) => setCrocName(e.target.value.replace(/[^A-Za-z0-9 _'.-]/g, ''))} placeholder={`${look.speciesName} name`} aria-label="Critter name" />
          <PixelButton type="submit">Rename</PixelButton>
        </form>
      </PixelCard>

      <PixelCard title="Hat" icon="crown">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          <button onClick={() => void equip('croc_hat', '')} className="px-press flex flex-col items-center p-1" style={pick(!profile.equipped.croc_hat)}>
            <CritterAvatar species={look.species} skin={look.skin} hat={TIER_HATS[tierIndex(profile.mp)]} size={52} bg="transparent" ring="transparent" />
            <span className={`font-ui text-[11px] font-bold ${!profile.equipped.croc_hat ? 'text-zinc-950' : 'text-zinc-300'}`}>Tier hat</span>
          </button>
          {ownedHats.map((c) => (
            <button key={c!.id} onClick={() => void equip('croc_hat', c!.id)} className="px-press flex flex-col items-center p-1" style={pick(profile.equipped.croc_hat === c!.id)}>
              <CritterAvatar species={look.species} skin={look.skin} hat={c!.data.hat} size={52} bg="transparent" ring="transparent" />
              <span className={`font-ui text-[11px] font-bold ${profile.equipped.croc_hat === c!.id ? 'text-zinc-950' : 'text-zinc-300'}`}>{c!.name}</span>
            </button>
          ))}
        </div>
        {ownedHats.length === 0 && <p className="mt-2 text-sm text-zinc-400">No hats yet. Grab some in the <Link to="/shop?tab=wardrobe" className="text-amber-300 underline">Wardrobe</Link>, the Pass or mystery boxes.</p>}
      </PixelCard>
    </>
  )
}

// ─────────────────────────────────────────────────────────── 🎨 Look
export function LookSection({ profile }: { profile: Profile }) {
  const { byId, owned } = useCosmetics()
  const equip = useEquip()
  const look = useCrocLook(profile)
  return (
    <>
      <PixelCard title="App colours" icon="sparkle">
        <ThemePicker profile={profile} equip={equip} />
      </PixelCard>
      <PixelCard title="Billabong sky" icon="clock">
        <SkySettings species={look.species} skin={look.skin} Toggle={Toggle} />
      </PixelCard>
      <PixelCard title="Other cosmetics" icon="sparkle">
        <div className="space-y-2">
          {OTHER_SLOTS.map((slot) => {
            const options = [...owned].map((id) => byId.get(id)).filter((c) => c?.type === slot)
            return (
              <label key={slot} className="flex items-center justify-between gap-4 text-sm">
                <span className="font-ui">{SLOT_LABEL[slot]}</span>
                <select value={profile.equipped[slot] ?? ''} onChange={(e) => void equip(slot, e.target.value)} className="max-w-[55%] bg-zinc-950 px-2 py-1.5 text-zinc-100" style={frame(PANEL_DARK, 2)}>
                  <option value="">Default</option>
                  {options.map((c) => <option key={c!.id} value={c!.id}>{c!.name}</option>)}
                </select>
              </label>
            )
          })}
        </div>
      </PixelCard>
      {!profile.is_guest && (
        <PixelCard title="Your den" icon="home">
          <p className="text-sm text-zinc-300">Furniture, wallpaper and floors live in your den.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <PixelButton tone="mango" size="sm" icon="home" to="/den">Decorate my den</PixelButton>
            <PixelButton tone="stone" size="sm" icon="cart" to="/shop?tab=den">Furniture shop</PixelButton>
          </div>
        </PixelCard>
      )}
    </>
  )
}

// ─────────────────────────────────────────────────────────── 💬 Social
export function SocialSection({ profile }: { profile: Profile }) {
  const { refreshProfile } = useAuth()
  const { isGuest } = useGuest()
  const { push } = useToasts()
  const [prefs, setPrefs] = usePrefs()
  const [status, setStatus] = useState(profile.status ?? '')
  const saveStatus = async () => {
    const { error } = await supabase.rpc('set_status', { p_status: status })
    if (error) push({ croc: 'wow', title: 'Status', body: error.message })
    else push({ tone: 'success', croc: 'happy', title: 'Status updated' })
    void refreshProfile()
  }
  const setShame = async (inHall: boolean) => {
    const { error } = await supabase.from('profiles').update({ shame_opt_out: !inHall }).eq('id', profile.id)
    if (error) push({ croc: 'wow', title: 'Settings', body: error.message })
    void refreshProfile()
  }
  return (
    <>
      {!isGuest && (
        <PixelCard title="Status line" icon="chat">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void saveStatus() }}>
            <input className={input} maxLength={80} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="grinding DP 🌋 · send hype" aria-label="Status line" />
            <PixelButton type="submit">Save</PixelButton>
          </form>
        </PixelCard>
      )}
      <PixelCard title="Chat" icon="chat">
        <div className="flex items-start justify-between gap-4 py-2">
          <span>
            <span className="font-ui font-bold">💬 Chat pop-ups</span>
            <span className="block text-sm text-zinc-300">When a mate posts in Swamp Chat while you're on another page (never during duels or Battle Royale).</span>
          </span>
          <select aria-label="Chat pop-ups" value={prefs.chatPopups} onChange={(e) => setPrefs({ chatPopups: e.target.value as ChatPopups })} className="shrink-0 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-100" style={frame(PANEL_DARK, 2)}>
            <option value="all">Every message</option>
            <option value="mentions">Only @mentions</option>
            <option value="off">Off</option>
          </select>
        </div>
        <Toggle on={prefs.chatMoments} onChange={(v) => setPrefs({ chatMoments: v })} label="🔥 Game moments in chat" hint="First bloods, rank-ups, duel results and more show up between messages." />
        {DEVICE}
      </PixelCard>
      <PixelCard title="Quest map" icon="map">
        <Toggle on={prefs.matesOnMap} onChange={(v) => setPrefs({ matesOnMap: v })} label="👥 Mates on my quest map" hint="Your friends stand on the level they're up to. Tap one to visit their map." />
        {DEVICE}
      </PixelCard>
      <PixelCard title="Fun & games" icon="skull">
        <Toggle on={!profile.shame_opt_out} onChange={(v) => void setShame(v)} label="💀 Hall of Shame & joke titles" hint="Timeouts, 5-WA streaks, Novelist and Professional Debugger. Turn off and you'll never appear." />
      </PixelCard>
    </>
  )
}

// ─────────────────────────────────────────────────────────── 💻 Coding
export function CodingSection() {
  return (
    <PixelCard title="Code hints" icon="book">
      <CodeHintSettings />
    </PixelCard>
  )
}

// ─────────────────────────────────────────────────────────── 🔊 Sound
export function SoundSection() {
  const [sounds, setSounds] = useState(soundsEnabled())
  return (
    <PixelCard title="Sound" icon="bell">
      <Toggle on={sounds} onChange={(v) => { setSounds(v); setSoundsEnabled(v); if (v) play('coin') }} label="🔊 8-bit sounds" hint="Chomps, coins, evolutions, duels and chat pops." />
      {DEVICE}
      <p className="mt-2 text-sm text-zinc-400">Rank-up fanfare: pick one under <b>Look → Other cosmetics</b>.</p>
    </PixelCard>
  )
}

// ─────────────────────────────────────────────────────────── 👤 Account
export function AccountSection({ profile }: { profile: Profile }) {
  const { session, signOut } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const [leaving, setLeaving] = useState(false)
  const user = session?.user
  const provider = (user?.app_metadata?.provider as string | undefined) ?? 'email'
  return (
    <>
      {isGuest ? (
        <PixelCard title="Guest account" icon="user">
          <p className="text-sm text-zinc-300">
            👻 You're playing as a guest. Your progress is saved in <b className="text-white">this browser only</b>, and nobody else can see you. Sign up to keep it for good
            and play on any device (Jason approves new accounts). Idle guests are cleared out after 30 days.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <PixelButton tone="mango" icon="star" onClick={() => openSignup()}>Save my progress</PixelButton>
            <PixelButton tone="stone" icon="cross" onClick={() => setLeaving(true)}>Leave guest mode</PixelButton>
          </div>
          <LeaveGuestModal open={leaving} onClose={() => setLeaving(false)} />
        </PixelCard>
      ) : (
        <PixelCard title="Account" icon="user">
          <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            <dt className="text-zinc-400">Username</dt><dd className="font-ui font-bold">@{profile.username}</dd>
            <dt className="text-zinc-400">Signed in with</dt><dd className="truncate">{provider === 'github' ? 'GitHub' : 'Email magic link'}{user?.email ? ` · ${user.email}` : ''}</dd>
            <dt className="text-zinc-400">Member since</dt><dd>{new Date(profile.created_at).toLocaleDateString()} ({timeAgo(profile.created_at)})</dd>
            <dt className="text-zinc-400">Access</dt><dd>{profile.is_admin ? <Chip tone="violet">👑 Admin</Chip> : <Chip tone="croc">✓ Member</Chip>}</dd>
          </dl>
          <p className="mt-3 text-xs text-zinc-500">Want a different username? Ask Jason; he can rename accounts.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {profile.is_admin && <PixelButton tone="violet" size="sm" icon="shield" to="/admin">Control room</PixelButton>}
            <PixelButton tone="stone" size="sm" onClick={() => void signOut()}>Sign out</PixelButton>
          </div>
        </PixelCard>
      )}
    </>
  )
}
