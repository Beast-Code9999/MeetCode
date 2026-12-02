// Chomp's home-banner banter (SPEC §26.4): circumstantial, accurate, a bit cheeky. Every line is built from
// what's actually true right now (streak, rank, who's close, the daily, the weather), then the most relevant
// ones win. Pure function so it can be tested; the Home banner picks one and cycles on tap.
import type { Season, Weather } from './sky'
import { nextTier, tierFor } from './ranking'

export interface BanterPlayer {
  username: string
  mp: number
}

export interface BanterCtx {
  name: string
  /** local hour 0..24 */
  hour: number
  /** 0 = Sunday … 6 = Saturday (Darwin) */
  weekday: number
  weather: Weather
  season: Season
  mp: number
  streak: number
  bestStreak: number
  freezes: number
  coins: number
  prestige: number
  solved: number
  weekMp: number
  /** days since the last solve (0 = solved today, null = never) */
  idleDays: number | null
  isGuest: boolean
  /** all-time rank (1-based; 0 = not on the board) and board size */
  rank: number
  total: number
  /** the player directly above / below you on the all-time board */
  above?: BanterPlayer
  below?: BanterPlayer
  rival?: BanterPlayer
  weekLeader?: BanterPlayer & { weekMp: number }
  daily?: { title: string; difficulty: string; solved: boolean }
}

export interface Line {
  /** 5 = drop everything · 4 = big news · 3 = relevant · 2 = nice to know · 1 = flavour */
  p: number
  text: string
}

const L = (p: number, ...texts: string[]): Line[] => texts.map((text) => ({ p, text }))

export function banterLines(c: BanterCtx): Line[] {
  const n = c.name
  const out: Line[] = []
  const tierNow = tierFor(c.mp)
  const next = nextTier(c.mp)
  const toNext = next ? next.minMp - c.mp : 0
  const late = c.hour >= 18 || c.hour < 2
  const solvedToday = c.idleDays === 0

  // ── streaks
  if (c.streak > 0 && !solvedToday && late) {
    out.push(...L(5,
      `Your ${c.streak}-day streak dies at midnight, ${n}. No pressure. (Heaps of pressure.)`,
      `Tick tock, ${n}. ${c.streak} days of streak and nothing chomped today.`,
      c.freezes > 0 ? `You've got ${c.freezes} streak freeze${c.freezes > 1 ? 's' : ''}, ${n}, but real crocs don't use floaties.` : `No freezes left, ${n}. One solve keeps the ${c.streak}-day streak breathing.`,
    ))
  } else if (c.streak > 0 && !solvedToday) {
    out.push(...L(3, `${c.streak}-day streak, ${n}. Today's solve is still in the fridge.`, `Feed the streak, ${n}. It's been ${c.streak} days and it's getting peckish.`))
  }
  if (c.streak >= 30) out.push(...L(4, `${c.streak} days straight, ${n}. At this point the streak has its own postcode.`, `${c.streak}-day streak. Scientists want to study you, ${n}.`))
  else if (c.streak >= 14) out.push(...L(4, `${c.streak} days in a row, ${n}. That's not a streak, that's a lifestyle.`, `Two weeks plus of chomping, ${n}. The billabong's naming a rock after you.`))
  else if (c.streak >= 7) out.push(...L(4, `A ${c.streak}-day streak! You're cooking, ${n}. 🔥`, `${c.streak} days on fire, ${n}. Somebody call the burn-off crew.`))
  else if (c.streak >= 3) out.push(...L(3, `${c.streak} days running, ${n}. Momentum's a beautiful thing.`))
  if (c.streak >= 3 && c.streak >= c.bestStreak) out.push(...L(4, `New personal best streak, ${n}: ${c.streak} days. Every day now is a record.`))
  if (c.streak === 0 && c.bestStreak >= 5 && !solvedToday) out.push(...L(3, `Your best streak was ${c.bestStreak} days, ${n}. Day one of the comeback starts with one solve.`))

  // ── rank + the people around you
  if (c.rank === 1 && c.total > 1) {
    out.push(...L(4, `#1 on the board, ${n}. Heavy is the head that wears the croc crown.`, `Top of the billabong, ${n}. Everyone's looking at you. Mostly to overtake you.`))
    const lead = c.below ? c.mp - c.below.mp : 0
    if (c.below && lead === 0) {
      if (c.solved > 0 && c.mp !== 1000) out.push(...L(4, `You're tied for first with ${c.below.username}, ${n}. One solve and the crown is yours alone.`))
    } else if (c.below && lead <= 40) out.push(...L(5, `${c.below.username} is ${lead} MP behind you, ${n}. I can hear them breathing.`))
    else if (c.below) out.push(...L(3, `${lead} MP clear of ${c.below.username}. Comfy. Too comfy?`))
  } else if (c.above) {
    const gap = c.above.mp - c.mp
    if (gap === 0) {
      if (c.solved > 0 && c.mp !== 1000) out.push(...L(4, `You're dead level with ${c.above.username}, ${n}. One solve breaks the tie.`))
    } else if (gap <= 40) out.push(...L(5, `Only ${gap} MP between you and ${c.above.username}'s spot. Go and take it, ${n}.`, `${c.above.username} is ${gap} MP ahead. That's one Easy and a bit of attitude.`))
    else if (gap <= 120) out.push(...L(3, `${gap} MP to catch ${c.above.username}. A couple of Mediums, ${n}. Just saying.`))
  }
  if (c.rank > 1 && c.below && c.mp - c.below.mp <= 25 && c.rank !== 1) out.push(...L(4, `${c.below.username} is ${c.mp - c.below.mp} MP behind and closing, ${n}. Check your mirrors.`))
  if (c.total > 2 && c.rank === c.total && c.solved > 0) out.push(...L(4, `Last place has a great view of everyone else, ${n}. Let's fix that.`, `Bottom of the board, ${n}. The only way is up. Literally, there's nothing below you.`))

  // ── tiers
  if (next && toNext <= 40) out.push(...L(5, `${toNext} MP from ${next.emoji} ${next.name}, ${n}. Your critter's already practising its new pose.`, `So close to evolving, ${n}: ${toNext} MP to ${next.name}. One good solve.`))
  else if (next && toNext <= 100) out.push(...L(3, `${toNext} MP until ${next.name}, ${n}. I can smell the evolution.`))
  if (tierNow.name === 'MeetCode Legend') out.push(...L(3, c.prestige ? `Legend with ${c.prestige} prestige star${c.prestige > 1 ? 's' : ''}. Show-off, ${n}.` : `You're a Legend, ${n}. Prestige is right there if you're brave.`))

  // ── rival
  if (c.rival) {
    const d = c.mp - c.rival.mp
    if (d < 0) out.push(...L(4, `Your rival ${c.rival.username} is ${-d} MP ahead, ${n}. Unacceptable.`, `${c.rival.username} is beating you by ${-d}. Are we letting that slide? We are not.`))
    else if (d > 0) out.push(...L(3, `You're ${d} MP ahead of your rival ${c.rival.username}. Rub it in. Respectfully.`))
    else out.push(...L(4, `Dead level with your rival ${c.rival.username}, ${n}. This is the moment.`))
  }

  // ── this week
  if (c.weekLeader && c.weekLeader.username !== c.name && c.weekLeader.weekMp > 0 && c.weekMp === 0 && c.weekday >= 3)
    out.push(...L(4, `${c.weekLeader.username} has ${c.weekLeader.weekMp} MP this week. You have zero, ${n}. Zero.`))
  else if (c.weekLeader?.username === c.name && c.weekMp > 0) out.push(...L(4, `You're winning the week with ${c.weekMp} MP, ${n}. Defend the billabong.`))
  if (c.weekMp === 0 && c.weekday === 0) out.push(...L(4, `Last day of the week and 0 MP, ${n}. Sunday scaries, but make it code.`))

  // ── activity
  if (c.solved === 0) out.push(...L(5, `First time, ${n}? Start with an Easy. Everyone's a Hatchling once.`, `Fresh egg energy, ${n}. Your first solve is worth bragging about.`))
  else if (c.idleDays !== null && c.idleDays >= 14) out.push(...L(5, `${c.idleDays} days, ${n}! I thought a salty got you.`, `Welcome back, ${n}. Your critter survived ${c.idleDays} days on mozzies alone.`))
  else if (c.idleDays !== null && c.idleDays >= 4) out.push(...L(4, `${c.idleDays} days since your last solve, ${n}. The keyboard misses you.`, `Haven't seen you in ${c.idleDays} days, ${n}. Thought you went walkabout.`))
  else if (c.idleDays === 2 || c.idleDays === 3) out.push(...L(3, `Couple of quiet days, ${n}. Shake the rust off with an Easy?`))
  if (solvedToday) out.push(...L(3, `Already chomped today, ${n}. Anything else is a flex.`, `Today's box is ticked, ${n}. Bonus round?`))

  // ── milestones + the calendar
  if (c.solved >= 100) out.push(...L(2, `${c.solved} problems solved, ${n}. Your critter's applying for a library card.`))
  else if (c.solved > 0 && c.solved % 25 === 0) out.push(...L(3, `${c.solved} problems solved, ${n}. Round numbers look good on you.`))
  if (c.weekday === 1 && c.weekMp === 0) out.push(...L(2, `New week, clean slate, ${n}. Everyone's on zero. Go first.`))
  if (c.weekday === 5 && c.hour >= 17) out.push(...L(2, `Friday night, ${n}. Everyone else is at the pub. Perfect time to overtake them.`))
  if (c.weekday === 6 || (c.weekday === 0 && c.weekMp > 0)) out.push(...L(1, `Weekend chomping, ${n}. The leaderboard never sleeps in.`))

  // ── the daily
  if (c.daily && !c.daily.solved) out.push(...L(3,
    `Today's daily is ${/^[AEIOU]/.test(c.daily.difficulty) ? 'an' : 'a'} ${c.daily.difficulty}: "${c.daily.title}". Smells like +50% MP.`,
    `"${c.daily.title}" is sitting there unsolved, ${n}. Rude of it.`,
  ))
  if (c.daily?.solved) out.push(...L(2, `Daily done, ${n}. Now go and make someone else's day harder.`))

  // ── coins + guests
  if (c.coins >= 150) out.push(...L(2, `You're sitting on ${c.coins} coins, ${n}. The Trading Post is right there.`, `${c.coins} coins and nothing to show for it? Get yourself a hat, ${n}.`))
  if (c.isGuest) out.push(...L(3, `Guest mode: nobody can see you, so this is a judgement-free zone, ${n}. For now.`, `You'd be on the board by now, ${n}. Save your progress and make it official.`))

  // ── weather + time (always available as flavour)
  const wx: Record<Weather, string[]> = {
    storm: [`Storm's rolling in, ${n}. Perfect excuse to stay inside and code.`, `Thunder outside, ${n}. Make your code louder.`, `Lightning outside. Be the lightning, ${n}.`],
    rain: [`Raining in the Top End, ${n}. The frogs are thrilled. Are you?`, `Rain on the tin roof, code on the screen. Bliss, ${n}.`],
    rainbow: [`Rainbow's out, ${n}. The pot of gold is the daily, apparently.`, `Rainbow over the billabong, ${n}. Good omen for a Hard.`],
    haze: [`Smoky out, ${n}. Burn-off season. Your code's fire too, hopefully.`, `Hazy skies, clear logic. Let's go, ${n}.`],
    cloudy: [`Bit of cloud cover, ${n}. Nice and cool for a big think.`],
    clear: [],
  }
  out.push(...L(1, ...wx[c.weather]))
  if (c.season === 'buildup') out.push(...L(1, `Build-up humidity, ${n}. Mango madness is real. Code it out.`, `Humidity's 90% but your code's dry as, ${n}.`))
  if (c.season === 'wet') out.push(...L(1, `Stinger season: no swimming, only coding, ${n}.`, `The wet's here, ${n}. Everything's growing. Including your MP, ideally.`))
  if (c.season === 'dry') out.push(...L(1, `Dry season, blue skies, zero excuses, ${n}.`, `Perfect dry season arvo, ${n}. Mindil markets after one more solve?`))
  if (c.hour >= 23 || c.hour < 4) out.push(...L(2, `It's ${c.hour < 4 ? 'basically morning' : 'late'}, ${n}. Bugs are attracted to light. And to your code.`, `Night owl mode, ${n}. The crocs are out. So are the off-by-one errors.`))
  else if (c.hour < 7) out.push(...L(1, `Up before the sun, ${n}? Legend behaviour.`, `Early start, ${n}! The billabong's still misty.`))
  else if (c.hour < 11) out.push(...L(1, `Morning ${n}. Coffee, then a quick chomp?`, `G'day ${n}! Ready to chomp some bugs?`))
  else if (c.hour < 17) out.push(...L(1, `How ya goin', ${n}? Problems won't solve themselves.`, `Arvo grind time, ${n}. Let's go.`))
  else out.push(...L(1, `Mindil sunset vibes, ${n}. One more problem?`, `Sun's dipping, ${n}. Perfect light for a Hard.`))
  return out
}

/** The most relevant lines (top priority level) and the next level down, for variety when you tap Chomp. */
export function topLines(c: BanterCtx): { best: string[]; more: string[] } {
  const lines = banterLines(c)
  const [p1, p2] = [...new Set(lines.map((l) => l.p))].sort((a, b) => b - a)
  return { best: lines.filter((l) => l.p === p1).map((l) => l.text), more: lines.filter((l) => l.p === p2).map((l) => l.text) }
}

/** Darwin calendar date (YYYY-MM-DD) for a moment. */
export function darwinDate(d: Date): string {
  return new Date(d.getTime() + 9.5 * 3600_000).toISOString().slice(0, 10)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400_000)
}
