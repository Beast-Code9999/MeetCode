import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { retroFrame } from '../lib/frame'
import { supabase } from '../lib/supabase'
import { darwinWeekStart } from '../lib/time'
import { Avatar } from '../components/Avatar'
import { Chomp } from '../components/pixel/Croc'
import { Arcade, PixelButton } from '../components/pixel/kit'
import { Spinner } from '../components/ui'

interface Named { username: string; n: number }
interface Bugle {
  week_start: string
  week_no: number
  solves: number
  players: number
  top_solvers: Named[]
  mp_gainers: Named[]
  first_bloods: Named[]
  crown_steals: (Named & { example: string })[]
  biggest_bounty: { username: string; poster: string; amount: number; title: string } | null
  duels: number
  upset: { winner: string; loser: string; gap: number; mp: number } | null
  most_hyped: Named | null
  chattiest: Named | null
  shame: { n: number; top: string | null } | null
  streak_king: Named | null
  quests: number
  newbies: string[]
  rank_ups: { username: string; tier: string }[]
  goal: { target: number; progress: number } | null
}

const PAPER = { edge: '#3a2a12', fill: '#f1e4c3', light: '#fbf1d9', dark: '#d8c79d' }
const INK = 'text-[#2a1d0c]'

/** The front page headline: the week's juiciest story. */
function headline(b: Bugle): { head: string; sub: string } {
  if (b.upset && b.upset.gap >= 50) return { head: `UPSET! ${b.upset.winner} SNAPS ${b.upset.loser}`, sub: `Underdog overcomes a ${b.upset.gap} MP gap to pocket ${b.upset.mp} MP in a stunning duel.` }
  const thief = b.crown_steals[0]
  if (thief && thief.n >= 2) return { head: `CROWN HEIST: ${thief.username} STRIKES ${thief.n}×`, sub: `Royalty across the billabong on alert after a string of brazen crown thefts${thief.example ? `, including ${thief.example}` : ''}.` }
  if (b.biggest_bounty) return { head: `${b.biggest_bounty.username} BAGS ${b.biggest_bounty.amount} MP BOUNTY`, sub: `${b.biggest_bounty.poster}'s bounty on ${b.biggest_bounty.title} has been claimed. Wallets weep.` }
  const top = b.top_solvers[0]
  if (top) return { head: `${top.username} CHOMPS ${top.n} PROBLEM${top.n === 1 ? '' : 'S'}`, sub: `The group knocked over ${b.solves} accepted solutions this week across ${b.players} active critters.` }
  return { head: 'QUIET WEEK ON THE BILLABONG', sub: 'Reporters found only mozzies and an unopened editor. Someone, anyone, please solve something.' }
}

const WEATHER = ['Humidity: 94%. Build-up season. Code indoors.', 'Storms rolling in over the harbour. Perfect DP weather.', 'Dry season bliss: 31° and clear skies.', 'Mango madness alert: tempers and temperatures high.', 'Wet season deluge. Billabong levels: record high.']

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t-4 border-double border-[#2a1d0c]/60 pt-2">
      <h3 className={`font-display text-lg leading-none tracking-wider ${INK}`}>{title}</h3>
      <div className={`mt-1.5 text-sm ${INK}`}>{children}</div>
    </section>
  )
}

function Ranked({ list, unit }: { list: Named[]; unit: string }) {
  const { rows } = useLeaderboard()
  if (!list.length) return <p className="italic opacity-70">No entries this week.</p>
  return (
    <ol className="space-y-1">
      {list.map((x, i) => (
        <li key={x.username} className="flex items-center gap-2">
          <span className="font-ui font-bold">{['🥇', '🥈', '🥉'][i]}</span>
          <Avatar user={rows.find((r) => r.username === x.username)} size={22} />
          <span className="font-ui font-bold">{x.username}</span>
          <span className="ml-auto font-ui tabular-nums">{x.n} {unit}</span>
        </li>
      ))}
    </ol>
  )
}

export default function BuglePage() {
  const [offset, setOffset] = useState(0)
  const [loaded, setLoaded] = useState<{ week: string; data: Bugle } | null>(null)
  const week = new Date(darwinWeekStart().getTime() + 9.5 * 3600_000 - offset * 7 * 86400_000).toISOString().slice(0, 10)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('get_bugle', { p_week: week }).then(({ data: d }) => !cancelled && d && setLoaded({ week, data: d as Bugle }))
    return () => {
      cancelled = true
    }
  }, [week])

  const data = loaded?.week === week ? loaded.data : null
  const end = new Date(new Date(week + 'T00:00:00Z').getTime() + 6 * 86400_000)
  return (
    <main className="mx-auto max-w-4xl space-y-3 p-3 pb-24 md:pb-6">
      <div className="flex items-center justify-between">
        <PixelButton size="sm" tone="stone" onClick={() => setOffset((o) => o + 1)}>◀ Older</PixelButton>
        <span className="font-ui text-sm text-zinc-300">{offset === 0 ? 'This week (live)' : `${offset} week${offset === 1 ? '' : 's'} ago`}</span>
        <PixelButton size="sm" tone="stone" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - 1))}>Newer ▶</PixelButton>
      </div>
      {!data ? (
        <Spinner label="Hot off the press…" />
      ) : (
        <motion.article key={week} initial={{ opacity: 0, rotate: -1, y: 20 }} animate={{ opacity: 1, rotate: 0, y: 0 }} className="p-4 sm:p-6" style={retroFrame(PAPER, 3, '#050b07')}>
          <header className={`text-center ${INK}`}>
            <p className="font-ui text-xs tracking-[0.3em] uppercase">Est. Top End · Price: 1 🪙</p>
            <Arcade className="mt-2 block text-xl sm:text-3xl">THE BILLABONG BUGLE</Arcade>
            <p className="mt-2 border-y-2 border-[#2a1d0c] py-1 font-ui text-xs tracking-wider uppercase">
              Week {data.week_no} · {new Date(week + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – {end.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · {data.solves} solves · {data.players} critters
            </p>
          </header>

          {(() => {
            const h = headline(data)
            return (
              <div className={`mt-4 grid items-center gap-4 sm:grid-cols-[1fr_auto] ${INK}`}>
                <div>
                  <h2 className="font-ui text-3xl leading-tight font-bold sm:text-4xl">{h.head}</h2>
                  <p className="mt-2 text-base">{h.sub}</p>
                </div>
                <div className="flex flex-col items-center">
                  <Chomp pose="happy" hat="akubra" scale={1.6} />
                  <p className="mt-1 font-ui text-[10px] italic">Chomp, our roving reporter</p>
                </div>
              </div>
            )
          })()}

          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            <div className="space-y-4">
              <Section title="TOP CHOMPERS"><Ranked list={data.top_solvers} unit="solved" /></Section>
              <Section title="MP MOVERS"><Ranked list={data.mp_gainers} unit="MP" /></Section>
            </div>
            <div className="space-y-4">
              <Section title="CROWN WATCH">
                {data.crown_steals.length ? data.crown_steals.map((c) => <p key={c.username}>👑 <b>{c.username}</b> nicked {c.n} crown{c.n === 1 ? '' : 's'}</p>) : <p className="italic opacity-70">All crowns safe. Suspiciously safe.</p>}
              </Section>
              <Section title="FIRST BLOOD">
                {data.first_bloods.length ? data.first_bloods.map((c) => <p key={c.username}>🩸 <b>{c.username}</b> × {c.n}</p>) : <p className="italic opacity-70">No fresh blood.</p>}
              </Section>
              <Section title="DUEL DESK">
                <p>⚔️ {data.duels} duel{data.duels === 1 ? '' : 's'} fought.</p>
                {data.upset && <p>Upset of the week: <b>{data.upset.winner}</b> beat <b>{data.upset.loser}</b> (+{data.upset.mp} MP).</p>}
              </Section>
            </div>
            <div className="space-y-4">
              <Section title="DARWIN WEATHER">
                <p>☀️ {WEATHER[data.week_no % WEATHER.length]}</p>
              </Section>
              <Section title="SOCIAL PAGES">
                {data.most_hyped && <p>🙌 Most hyped: <b>{data.most_hyped.username}</b> ({data.most_hyped.n})</p>}
                {data.chattiest && <p>💬 Chattiest critter: <b>{data.chattiest.username}</b> ({data.chattiest.n} msgs)</p>}
                {data.streak_king && <p>🔥 Streak king: <b>{data.streak_king.username}</b> ({data.streak_king.n} days)</p>}
                {!data.most_hyped && !data.chattiest && !data.streak_king && <p className="italic opacity-70">Nobody said anything nice. Typical.</p>}
              </Section>
              <Section title="HALL OF SHAME">
                {data.shame?.n ? <p>💀 {data.shame.n} incident{data.shame.n === 1 ? '' : 's'} reported{data.shame.top ? <>, led by <b>{data.shame.top}</b></> : ''}.</p> : <p className="italic opacity-70">Spotless. For now.</p>}
              </Section>
              <Section title="CLASSIFIEDS">
                {data.biggest_bounty && <p>💰 {data.biggest_bounty.poster}'s {data.biggest_bounty.amount} MP bounty: CLAIMED by {data.biggest_bounty.username}.</p>}
                {data.rank_ups.map((r, i) => <p key={i}>🎉 {r.username} evolved into {r.tier}</p>)}
                {data.newbies.length > 0 && <p>🥚 New hatchlings: {data.newbies.join(', ')}</p>}
                {data.quests > 0 && <p>🗺️ {data.quests} quest{data.quests === 1 ? '' : 's'} conquered</p>}
                {data.goal && <p>🤝 Mega Croc fed {data.goal.progress}/{data.goal.target}{data.goal.progress >= data.goal.target ? ' (STUFFED!)' : ''}</p>}
              </Section>
            </div>
          </div>
        </motion.article>
      )}
    </main>
  )
}
