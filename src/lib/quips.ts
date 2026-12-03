// Chomp's lines. Top End flavour: Darwin slang, build-up season, Mindil sunsets, salties.
import { darwinTimeOfDay } from './time'

const pick = <T,>(xs: T[], seed = Math.random()) => xs[Math.floor(seed * xs.length) % xs.length]

export function greeting(name: string, now = new Date()): string {
  const tod = darwinTimeOfDay(now)
  const lines: Record<string, string[]> = {
    dawn: [`Early start, ${name}! The billabong's still misty.`, `Morning ${name}. Coffee, then a quick chomp?`, `Up before the sun, ${name}? Legend behaviour.`],
    day: [`G'day ${name}! Ready to chomp some bugs?`, `How ya goin', ${name}? Problems won't solve themselves.`, `Stinger season: no swimming, only coding, ${name}.`, `Humidity's 90% but your code's dry as, ${name}.`],
    dusk: [`Mindil sunset vibes, ${name}. One more problem?`, `Arvo grind time, ${name}. Let's go.`, `Sun's dipping, ${name}. Perfect light for a Hard.`],
    night: [`Night owl mode, ${name}. The crocs are out.`, `Still up, ${name}? Fireflies and for-loops.`, `Quiet night on the billabong, ${name}. Sneak a solve in?`],
  }
  return pick(lines[tod])
}

export const QUIPS = {
  idle: ['Snap snap. 🐊', 'Fair dinkum, that\'s a nice editor.', 'Write it, run it, chomp it.', 'Too easy… probably.', 'She\'ll be right.', 'Forgot a method? Type a dot after the variable. 💡', 'Hover over len, sorted or any built-in for a quick explainer.', 'Stuck on syntax? 📖 Reference is above the editor.', 'Ctrl+Space shows built-ins, with Big-O!'],
  running: ['Crunching…', 'Chewing on it…', 'Hmm, let me taste this…', 'Running the gauntlet…'],
  pass: ['CHOMPED! Too easy!', 'Crikey, that\'s clean!', 'Bonzer solve, mate!', 'You beauty! 🐊', 'Ripper of a solution!'],
  fail: ['Strewth, not quite.', 'No worries, have another crack.', 'Close, but no barra.', 'Croc tears… try again.', 'Bit of a stinker. Keep going!'],
  timeout: ['Fell asleep waiting… 💤', 'Even I swim faster than that.', 'Took the scenic route through Kakadu.'],
  streakRisk: ['Your streak\'s looking hungry. Feed it!', 'Don\'t let the streak go walkabout!'],
  duelWin: ['K.O.! Absolute unit.', 'Death roll! 🐊', 'Bow down to the apex predator.'],
  duelLoss: ['Got snapped. Rematch?', 'Even salties lose sometimes.'],
  empty: ['Nothing here yet… just me and the mozzies.', 'Quiet as a billabong at noon.', 'Crickets. And one croc.'],
}

export const quip = (k: keyof typeof QUIPS, seed?: number) => pick(QUIPS[k], seed)
