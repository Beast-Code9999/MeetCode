import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useCrocLook } from '../hooks/useEquipped'
import { shownHandle } from '../lib/guest'
import { frame, PANEL_DARK, TONES } from '../lib/frame'
import type { IconName } from '../lib/sprites'
import { Critter, CritterAvatar } from '../components/pixel/Croc'
import { PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'
import { PixelIcon } from '../components/pixel/PixelIcon'
import { AccountSection, CodingSection, CritterSection, LookSection, SocialSection, SoundSection } from '../components/settings/Sections'

const TABS = [
  { id: 'critter', label: 'Critter', icon: 'heart', blurb: 'Species, skin, name, hat' },
  { id: 'look', label: 'Look', icon: 'sparkle', blurb: 'App colours, sky, cosmetics, den' },
  { id: 'social', label: 'Social', icon: 'chat', blurb: 'Status, chat, map, Hall of Shame' },
  { id: 'coding', label: 'Coding', icon: 'book', blurb: 'Editor hints' },
  { id: 'sound', label: 'Sound', icon: 'bell', blurb: '8-bit sounds' },
  { id: 'account', label: 'Account', icon: 'user', blurb: 'Sign-in, access, sign out' },
] as const satisfies readonly { id: string; label: string; icon: IconName; blurb: string }[]
type Tab = (typeof TABS)[number]['id']
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.id === v)

/** SPEC §34 ⚙️ The Settings hub: every toggle in one place, one tab per area. Deep link with /settings?tab=social. */
export default function Settings() {
  const { profile } = useAuth()
  const look = useCrocLook(profile)
  const [params, setParams] = useSearchParams()
  const q = params.get('tab')
  const tab: Tab = isTab(q) ? q : 'critter'
  const go = (t: Tab) => setParams(t === 'critter' ? {} : { tab: t }, { replace: true })
  if (!profile) return null

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <h1 className="font-display text-3xl">Settings</h1>
      {/* phones: tabs across the top */}
      <PixelTabs className="md:hidden" value={tab} onChange={go} tabs={TABS.map((t) => ({ id: t.id, label: t.label, icon: t.icon }))} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="hidden space-y-3 md:sticky md:top-20 md:block md:self-start">
          <PixelCard bodyClass="flex flex-col items-center gap-2 py-3">
            <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} ring={look.ring} badge={look.frameEmoji} pose="happy" size={96} alive />
            <p className="font-ui text-lg font-extrabold tracking-tight">{look.critterName}</p>
            <Critter species={look.species} skin={look.skin} hat={look.hat} pose="idle" scale={1.1} walk />
            <SpeechBubble tail="bottom" className="order-first text-xs">Looking sharp, {shownHandle(profile.username) ?? 'mate'}!</SpeechBubble>
          </PixelCard>
          <nav className="space-y-1.5" aria-label="Settings sections">
            {TABS.map((t) => {
              const on = t.id === tab
              return (
                <button key={t.id} type="button" onClick={() => go(t.id)} aria-current={on ? 'page' : undefined}
                  className="px-press flex w-full items-center gap-2.5 px-3 py-2 text-left" style={frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')}>
                  <PixelIcon name={t.icon} size={18} />
                  <span className="min-w-0">
                    <span className={`block font-ui text-sm font-extrabold ${on ? 'text-zinc-950' : 'text-zinc-100'}`}>{t.label}</span>
                    <span className={`block truncate text-[11px] ${on ? 'text-zinc-800' : 'text-zinc-400'}`}>{t.blurb}</span>
                  </span>
                </button>
              )
            })}
          </nav>
        </div>
        <div className="space-y-4" data-settings-tab={tab}>
          {tab === 'critter' && <CritterSection key={profile.id} profile={profile} />}
          {tab === 'look' && <LookSection profile={profile} />}
          {tab === 'social' && <SocialSection profile={profile} />}
          {tab === 'coding' && <CodingSection />}
          {tab === 'sound' && <SoundSection />}
          {tab === 'account' && <AccountSection profile={profile} />}
        </div>
      </div>
    </main>
  )
}
