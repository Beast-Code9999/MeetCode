import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useCosmetics, useGuest } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useToasts } from '../hooks/useToasts'
import { SLOT_LABEL } from '../lib/cosmetics'
import { shownHandle } from '../lib/guest'
import { frame, PANEL_DARK, TONES } from '../lib/frame'
import { tierIndex } from '../lib/ranking'
import { play, setSoundsEnabled, soundsEnabled } from '../lib/sfx'
import { SKINS, TIER_HATS } from '../lib/sprites'
import { supabase } from '../lib/supabase'
import type { CosmeticType } from '../lib/types'
import { Critter, CritterAvatar } from '../components/pixel/Croc'
import { SPECIES_LIST, speciesById } from '../lib/critters'
import { PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { input } from '../components/styles'
import { LeaveGuestModal } from '../components/LeaveGuestModal'
import { SkySettings, ThemePicker } from '../components/ThemePicker'
import { CodeHintSettings } from '../components/CodeHintSettings'
import { usePrefs } from '../hooks/usePrefs'
import type { ChatPopups } from '../lib/prefs'

const OTHER_SLOTS = (Object.keys(SLOT_LABEL) as CosmeticType[]).filter((s) => s !== 'croc_hat')

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="font-ui font-bold">{label}</span>
        <span className="block text-sm text-zinc-300">{hint}</span>
      </span>
      <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="relative h-7 w-12 shrink-0" style={frame(on ? TONES.croc.face : PANEL_DARK, 1.5, undefined, 999)}>
        <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-[3px]'}`} />
      </button>
    </label>
  )
}

export default function Settings() {
  const { profile, refreshProfile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const [leaving, setLeaving] = useState(false)
  const { byId, owned } = useCosmetics()
  const { push } = useToasts()
  const look = useCrocLook(profile)
  const [sounds, setSounds] = useState(soundsEnabled())
  const [prefs, setPrefs] = usePrefs()
  const [crocName, setCrocName] = useState(profile?.croc?.name ?? speciesById(profile?.croc?.species).defaultName)
  const [status, setStatus] = useState(profile?.status ?? '')
  if (!profile) return null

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
  const saveStatus = async () => {
    const { error } = await supabase.rpc('set_status', { p_status: status })
    if (error) push({ croc: 'wow', title: 'Status', body: error.message })
    else push({ tone: 'success', croc: 'happy', title: 'Status updated' })
    void refreshProfile()
  }
  const equip = async (slot: CosmeticType, id: string) => {
    const { error } = await supabase.rpc('set_equipped', { p_slot: slot, p_cosmetic_id: id || null })
    if (error) push({ croc: 'wow', title: 'Equip', body: error.message })
    else if (slot === 'rankup_sound' && id) play((byId.get(id)?.data.sound ?? 'rankup') as 'rankup')
    void refreshProfile()
  }
  const setShame = async (inHall: boolean) => {
    const { error } = await supabase.from('profiles').update({ shame_opt_out: !inHall }).eq('id', profile.id)
    if (error) push({ croc: 'wow', title: 'Settings', body: error.message })
    void refreshProfile()
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-3 pb-24 md:pb-6">
      <h1 className="font-display text-3xl">Wardrobe & settings</h1>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
        <PixelCard className="md:sticky md:top-20 md:self-start" bodyClass="flex flex-col items-center gap-2 py-4">
          <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} ring={look.ring} badge={look.frameEmoji} pose="happy" size={140} alive />
          <p className="font-ui text-xl font-extrabold tracking-tight">{look.critterName}</p>
          <p className="-mt-2 text-xs text-zinc-400">{look.emoji} {look.speciesName}</p>
          <Critter species={look.species} skin={look.skin} hat={look.hat} pose="idle" scale={1.4} walk />
          <SpeechBubble tail="bottom" className="text-xs">Looking sharp, {shownHandle(profile.username) ?? 'mate'}!</SpeechBubble>
        </PixelCard>

        <div className="space-y-4">
          {isGuest && (
            <PixelCard title="Guest account" icon="user">
              <p className="text-sm text-zinc-300">
                👻 You're playing as a guest. Your progress is saved in <b className="text-white">this browser only</b>, and nobody else can see you. Sign up to keep it for good,
                play on any device, and get on the leaderboard. Idle guests are cleared out after 30 days.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <PixelButton tone="mango" icon="star" onClick={() => openSignup()}>Save my progress</PixelButton>
                <PixelButton tone="stone" icon="cross" onClick={() => setLeaving(true)}>Leave guest mode</PixelButton>
              </div>
              <LeaveGuestModal open={leaving} onClose={() => setLeaving(false)} />
            </PixelCard>
          )}
          <PixelCard title="Critter" icon="heart">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Critter">
              {SPECIES_LIST.map((c) => {
                const on = look.species === c.id
                return (
                  <button key={c.id} role="radio" aria-checked={on} onClick={() => switchSpecies(c.id)} className="px-press flex flex-col items-center px-1 pt-1 pb-1.5" style={frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')} title={c.blurb}>
                    <CritterAvatar species={c.id} skin={look.skin} size={52} bg="transparent" ring="transparent" pose={on ? 'happy' : 'idle'} />
                    <span className={`text-center font-ui text-xs leading-tight font-extrabold ${on ? 'text-zinc-950' : 'text-zinc-200'}`}>{c.name}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-sm text-zinc-300">{speciesById(look.species).blurb} All critters are free; your MP, hats and skins come with you.</p>
          </PixelCard>

          <PixelCard title="Skin" icon="egg">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {SKINS.map((s) => {
                const have = s.free || ownedSkins.has(s.id)
                const on = look.skin === s.id
                return (
                  <button key={s.id} disabled={!have} onClick={() => void saveCroc(s.id)} className="px-press flex flex-col items-center p-1 disabled:cursor-not-allowed" style={frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')} title={have ? s.name : `${s.name}: unlock via the Season Pass, mystery boxes or the Wardrobe`}>
                    <CritterAvatar species={look.species} skin={s.id} size={52} bg="transparent" ring="transparent" dim={!have} pose={on ? 'happy' : 'idle'} />
                    <span className={`font-ui text-[11px] font-bold ${on ? 'text-zinc-950' : 'text-zinc-300'}`}>{have ? s.name : `🔒 ${s.name}`}</span>
                  </button>
                )
              })}
            </div>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void saveCroc(look.skin, crocName) }}>
              <input className={input} maxLength={16} value={crocName} onChange={(e) => setCrocName(e.target.value.replace(/[^A-Za-z0-9 _'.-]/g, ''))} placeholder={`${look.speciesName} name`} />
              <PixelButton type="submit">Rename</PixelButton>
            </form>
          </PixelCard>

          <PixelCard title="Hat" icon="crown">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              <button onClick={() => void equip('croc_hat', '')} className="px-press flex flex-col items-center p-1" style={frame(!profile.equipped.croc_hat ? TONES.croc.face : PANEL_DARK, 2, !profile.equipped.croc_hat ? TONES.croc.lip : '#060d09')}>
                <CritterAvatar species={look.species} skin={look.skin} hat={TIER_HATS[tierIndex(profile.mp)]} size={52} bg="transparent" ring="transparent" />
                <span className={`font-ui text-[11px] font-bold ${!profile.equipped.croc_hat ? 'text-zinc-950' : 'text-zinc-300'}`}>Tier hat</span>
              </button>
              {ownedHats.map((c) => (
                <button key={c!.id} onClick={() => void equip('croc_hat', c!.id)} className="px-press flex flex-col items-center p-1" style={frame(profile.equipped.croc_hat === c!.id ? TONES.croc.face : PANEL_DARK, 2, profile.equipped.croc_hat === c!.id ? TONES.croc.lip : '#060d09')}>
                  <CritterAvatar species={look.species} skin={look.skin} hat={c!.data.hat} size={52} bg="transparent" ring="transparent" />
                  <span className={`font-ui text-[11px] font-bold ${profile.equipped.croc_hat === c!.id ? 'text-zinc-950' : 'text-zinc-300'}`}>{c!.name}</span>
                </button>
              ))}
            </div>
            {ownedHats.length === 0 && <p className="mt-2 text-sm text-zinc-400">No hats yet. Grab some in the <a href="/shop" className="text-amber-300 underline">Wardrobe</a>, the Pass or mystery boxes.</p>}
          </PixelCard>

          <PixelCard title="App colours" icon="sparkle">
            <ThemePicker profile={profile} equip={equip} />
          </PixelCard>

          <PixelCard title="Billabong sky" icon="clock">
            <SkySettings species={look.species} skin={look.skin} Toggle={Toggle} />
          </PixelCard>

          {!isGuest && (
            <PixelCard title="Status line" icon="chat">
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void saveStatus() }}>
                <input className={input} maxLength={80} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="grinding DP 🌋 · send hype" />
                <PixelButton type="submit">Save</PixelButton>
              </form>
            </PixelCard>
          )}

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
            <Toggle on={prefs.matesOnMap} onChange={(v) => setPrefs({ matesOnMap: v })} label="👥 Mates on my quest map" hint="Your friends stand on the level they're up to. Tap one to visit their map." />
            <p className="mt-1 text-xs text-zinc-500">These are saved on this device.</p>
          </PixelCard>

          <PixelCard title="Code hints" icon="book">
            <CodeHintSettings />
          </PixelCard>

          <PixelCard title="Fun & games" icon="skull">
            <Toggle on={!profile.shame_opt_out} onChange={(v) => void setShame(v)} label="💀 Hall of Shame & joke titles" hint="Timeouts, 5-WA streaks, Novelist and Professional Debugger. Turn off and you'll never appear." />
            <Toggle on={sounds} onChange={(v) => { setSounds(v); setSoundsEnabled(v); if (v) play('coin') }} label="🔊 8-bit sounds" hint="Chomps, coins, evolutions, duels (this device)." />
          </PixelCard>
        </div>
      </div>
    </main>
  )
}
