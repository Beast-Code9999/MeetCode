import Markdown from 'react-markdown'
import { compareNote, formatArgs, show } from '../lib/display'
import { frame, PANEL_DARK } from '../lib/frame'
import type { Problem } from '../lib/problems'

/** LeetCode-style statement: description, worked examples, constraints, follow-up. */
export function ProblemStatement({ problem, solved }: { problem: Problem; solved: boolean }) {
  const examples = problem.examples ?? []
  const hidden = problem.tests.length - examples.length
  const note = compareNote(problem)
  return (
    <div className="md mt-3">
      <Markdown>{problem.description}</Markdown>

      {examples.map((ex, i) => {
        const t = problem.tests[ex.test]
        if (!t) return null
        return (
          <div key={i} className="mt-4">
            <p className="font-ui text-sm font-extrabold text-zinc-100">Example {i + 1}</p>
            <div className="mt-1 space-y-1 border-l-4 py-1 pl-3 font-mono text-[13px]" style={{ borderColor: 'var(--color-zinc-700)' }}>
              <p className="break-words"><span className="font-ui font-bold text-zinc-300">Input: </span><span className="text-zinc-100">{formatArgs(problem, t.input)}</span></p>
              <p className="break-words"><span className="font-ui font-bold text-zinc-300">Output: </span><span className="text-zinc-100">{show(t.expected)}</span></p>
              {ex.explanation && <p className="font-sans text-sm text-zinc-300"><span className="font-ui font-bold">Explanation: </span>{ex.explanation}</p>}
            </div>
          </div>
        )
      })}
      {note && <p className="mt-2 text-xs text-zinc-400">ℹ️ {note}</p>}

      {problem.constraints?.length ? (
        <div className="mt-4">
          <p className="font-ui text-sm font-extrabold text-zinc-100">Constraints</p>
          <ul>
            {problem.constraints.map((c, i) => <li key={i}><Markdown components={{ p: ({ children }) => <>{children}</> }}>{c}</Markdown></li>)}
          </ul>
        </div>
      ) : null}

      {problem.followUp && (
        <p className="mt-3 p-2 text-sm" style={frame(PANEL_DARK, 2)}>
          <span className="font-ui font-extrabold text-billabong-300">Follow-up: </span>
          <Markdown components={{ p: ({ children }) => <>{children}</> }}>{problem.followUp}</Markdown>
        </p>
      )}

      {solved && problem.pattern && (
        <p className="mt-3 p-2 text-sm" style={frame(PANEL_DARK, 2)}>
          <span className="font-ui font-extrabold text-croc-300">🧠 Key idea: </span>{problem.pattern}
        </p>
      )}

      {hidden > 0 && <p className="mt-3 font-ui text-xs text-zinc-400">🧪 Your code also runs against {hidden} more test{hidden === 1 ? '' : 's'} covering edge cases. Failing ones are shown after you run.</p>}
    </div>
  )
}
