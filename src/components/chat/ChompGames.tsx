import { useState } from 'react'
import type { ChompToday } from '../../hooks/useChomp'
import { highlight, type TokenKind } from '../../lib/chat'
import { PixelBar } from '../pixel/kit'

const TOKEN: Record<TokenKind, string> = {
  kw: 'text-[#ff8fb1]', str: 'text-[#b5e8a0]', num: 'text-[#ffcf7a]', com: 'text-zinc-500 italic', fn: 'text-[#8fd3ff]', plain: 'text-zinc-100',
}
const LETTERS = ['A', 'B', 'C', 'D']

/** 🧠 Chomp's daily quiz: one guess each; the answer (and why) shows once you've guessed. */
export function QuizCard({ quiz, onAnswer }: { quiz: NonNullable<ChompToday['quiz']>; onAnswer: (choice: number) => Promise<unknown> }) {
  const [busy, setBusy] = useState<number | null>(null)
  const done = quiz.mine !== null
  return (
    <div className="mt-2 max-w-md space-y-2 rounded-xl border border-zinc-700 bg-zinc-950/60 p-2.5" aria-label="Chomp's quiz">
      <p className="font-ui text-[15px] font-extrabold text-zinc-50">{quiz.kind === 'output' ? '🔮 ' : '❓ '}{quiz.question}</p>
      {quiz.code && (
        <pre className="overflow-auto rounded-lg border border-zinc-700 bg-[#0b120e] p-2 font-mono text-[12.5px] leading-snug" aria-label={`${quiz.lang} code`}>
          <code>{highlight(quiz.code, quiz.lang ?? 'python').map((t, j) => <span key={j} className={TOKEN[t.k]}>{t.s}</span>)}</code>
        </pre>
      )}
      <div className="grid gap-1.5 sm:grid-cols-2" role="group" aria-label="Answers">
        {quiz.options.map((o, i) => {
          const right = done && quiz.answer === i
          const wrongPick = done && quiz.mine?.choice === i && !quiz.mine.correct
          return (
            <button key={i} disabled={done || busy !== null} onClick={async () => { setBusy(i); await onAnswer(i); setBusy(null) }}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-ui text-sm transition-colors ${
                right ? 'bg-croc-500/30 text-croc-100 ring-2 ring-croc-400' : wrongPick ? 'bg-rose-500/25 text-rose-100 ring-2 ring-rose-400' : done ? 'bg-zinc-800/60 text-zinc-400' : 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-600 hover:bg-zinc-700 hover:ring-zinc-400'
              }`}>
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-zinc-950/60 text-[11px] font-extrabold">{busy === i ? '…' : right ? '✓' : wrongPick ? '✗' : LETTERS[i]}</span>
              <span className="min-w-0 font-mono text-[13px] break-words">{o}</span>
            </button>
          )
        })}
      </div>
      {done ? (
        <p className="text-sm text-zinc-200">{quiz.mine!.correct ? '🎉 Correct! ' : '😬 Not quite. '}{quiz.explain}</p>
      ) : (
        <p className="text-xs text-zinc-400">One guess each. No googling, I'm watching 👀</p>
      )}
      <p className="font-ui text-xs text-zinc-400">
        {quiz.answers === 0 ? 'Nobody has answered yet.' : `${quiz.answers} answered${done ? ` · ${quiz.right} got it right` : ''}`}
        {quiz.winner && <> · 🏆 First right: <b className="text-amber-200">{quiz.winner}</b> (+15 🪙)</>}
      </p>
    </div>
  )
}

/** 🎯 Chomp's group dare: enough of the crew solve the Daily → each of them claims coins. */
export function DareCard({ dare, me, onClaim }: { dare: ChompToday['dare']; me?: string | null; onClaim: () => Promise<unknown> }) {
  const n = dare.solvers.length
  const met = n >= dare.target
  const iSolved = !!me && dare.solvers.includes(me)
  return (
    <div className="mt-2 max-w-md space-y-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 p-2.5" aria-label="Chomp's dare">
      <p className="font-ui text-sm font-extrabold text-amber-100">🎯 Chomp's dare: if {dare.target} of you solve today's Daily, everyone who did gets +{dare.coins} 🪙</p>
      <PixelBar value={Math.min(1, n / dare.target)} height={8} label={`${Math.min(n, dare.target)}/${dare.target}`} />
      <p className="text-xs text-zinc-300">{n ? `Done: ${dare.solvers.join(', ')}` : 'Nobody yet. Be the first!'}</p>
      {dare.claimed ? (
        <p className="font-ui text-xs font-bold text-croc-300">✓ You claimed your {dare.coins} 🪙</p>
      ) : met && iSolved ? (
        <button onClick={() => void onClaim()} className="px-press rounded-lg bg-amber-300 px-3 py-1 font-ui text-sm font-extrabold text-zinc-950 shadow-[0_3px_0_#8a5a0a]">Claim {dare.coins} 🪙</button>
      ) : met ? (
        <p className="text-xs text-zinc-300">Dare complete! Solve the Daily today to claim yours too.</p>
      ) : null}
    </div>
  )
}
