// Dev-only visual check of the design system (served at /__kit in `npm run dev`).
import { Chomp, Critter, CritterAvatar, CrocAvatar } from '../components/pixel/Croc'
import { SPECIES_LIST } from '../lib/critters'
import { Arcade, Chip, PixelBar, PixelButton, PixelCard, PixelTabs, SpeechBubble, Well } from '../components/pixel/kit'
import { PixelIcon } from '../components/pixel/PixelIcon'
import { SwampScene } from '../components/pixel/SwampScene'
import type { TimeOfDay } from '../lib/time'
import { HAT_COSMETICS, ICONS, SKINS, TIER_HATS, type IconName } from '../lib/sprites'
import { useState } from 'react'

export default function KitPreview() {
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a')
  return (
    <main className="space-y-6 p-6">
      <h1 className="font-display text-4xl">MeetCode kit</h1>
      <div className="grid grid-cols-2 gap-4">
        {(['dawn', 'day', 'dusk', 'night'] as TimeOfDay[]).map((t) => (
          <SwampScene key={t} tod={t} className="h-40" skin={t === 'night' ? 'midnight' : 'classic'}>
            <div className="p-3 font-ui text-2xl text-white text-outline">{t}</div>
          </SwampScene>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <Chomp pose="idle" scale={4} />
        <Chomp pose="happy" chomping scale={3} skin="golden" hat="crown" />
        <Chomp walk scale={2} skin="ocean" hat="akubra" />
        <SpeechBubble>G'day mate! Ready to chomp some bugs?</SpeechBubble>
      </div>
      <div className="flex flex-wrap items-end gap-6" data-testid="species">
        {SPECIES_LIST.map((sp, i) => (
          <div key={sp.id} className="flex flex-col items-center gap-2">
            <Critter species={sp.id} pose={i % 3 === 1 ? 'happy' : 'idle'} hat={TIER_HATS[i % TIER_HATS.length]} scale={2} walk />
            <CritterAvatar species={sp.id} size={64} hat={HAT_COSMETICS[i]} pose={i % 2 ? 'happy' : 'idle'} alive ring={i === 0 ? '#ffc53d' : null} />
            <span className="font-ui text-xs font-bold text-zinc-300">{sp.emoji} {sp.name}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        {TIER_HATS.map((h) => <CrocAvatar key={h} hat={h} size={72} alive />)}
        {SKINS.map((s, i) => <CrocAvatar key={s.id} skin={s.id} hat={HAT_COSMETICS[i]} size={56} pose={i % 2 ? 'happy' : 'idle'} ring={i === 2 ? '#ffc53d' : null} />)}
        {[24, 32, 40].map((s) => <CrocAvatar key={s} size={s} />)}
      </div>
      <div className="flex flex-wrap gap-3">
        {(['croc', 'mango', 'sunset', 'hibiscus', 'billabong', 'violet', 'stone', 'ink', 'danger'] as const).map((t) => <PixelButton key={t} tone={t} icon="star">{t}</PixelButton>)}
        <PixelButton size="lg" icon="sword">Duel!</PixelButton>
        <PixelButton size="sm" tone="mango">small</PixelButton>
        <PixelButton disabled>disabled</PixelButton>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <PixelCard title="Leaderboard" icon="trophy" action={<Chip tone="croc">LIVE</Chip>}>
          <p className="text-sm text-zinc-300">Readable UI + body in Nunito; pixel display face (Tiny5) for titles; pixel art everywhere else.</p>
          <PixelBar value={0.62} segments={10} label="62 / 100 XP" className="mt-3" />
          <PixelBar value={0.3} tone="mango" className="mt-2" />
          <PixelBar value={0.85} tone="hibiscus" height={8} className="mt-2" />
        </PixelCard>
        <PixelCard title="Wallet" icon="coin" variant="raised">
          <Arcade className="text-2xl text-amber-300">1,234</Arcade>
          <div className="mt-3 flex flex-wrap gap-2"><Chip tone="mango">🪙 25</Chip><Chip tone="croc">+40 MP</Chip><Chip tone="hibiscus">🔥 7</Chip><Chip>Easy</Chip></div>
          <PixelTabs className="mt-3" value={tab} onChange={setTab} tabs={[{ id: 'a', label: 'All-time' }, { id: 'b', label: 'Week' }, { id: 'c', label: 'Duels' }]} />
        </PixelCard>
        <Well className="p-3"><div className="flex flex-wrap gap-2">{(Object.keys(ICONS) as IconName[]).map((n) => <PixelIcon key={n} name={n} size={20} title={n} />)}</div></Well>
      </div>
    </main>
  )
}
