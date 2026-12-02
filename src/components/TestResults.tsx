import { frame } from '../lib/frame'
import { formatArgs, show } from '../lib/display'
import type { Problem } from '../lib/problems'
import type { RunResult } from '../runners/runner'
const OK = { edge: '#1f4a10', fill: '#13261a', light: '#183020', dark: '#102016' }
const BAD = { edge: '#5a0f12', fill: '#2a1214', light: '#34171a', dark: '#220e10' }

export function TestResults({ result, problem }: { result: RunResult; problem?: Pick<Problem, 'params' | 'spec'> }) {
  if (result.status !== 'ok') {
    return (
      <div className="space-y-2">
        <p className="font-ui font-bold text-rose-400">{result.status === 'timeout' ? '🐢 Timed out (5s)' : '💥 Error'}</p>
        <pre className="overflow-x-auto p-2 font-mono text-xs whitespace-pre-wrap text-rose-200" style={frame(BAD, 2)}>{result.error}</pre>
        {result.stdout && <Stdout text={result.stdout} />}
      </div>
    )
  }
  return (
    <div className="space-y-2">
      <p className={`font-ui font-bold ${result.passed ? 'text-croc-400' : 'text-rose-400'}`}>
        {result.testsPassed}/{result.testsTotal} tests passed
        <span className="ml-2 text-xs font-normal text-zinc-400">{result.runtimeMs} ms</span>
      </p>
      <div className="flex flex-wrap gap-1">
        {result.results.map((r, i) => (
          <span key={i} className={`h-3 w-5 ${r.passed ? 'bg-croc-500' : 'bg-rose-500'}`} title={`test ${i + 1}: ${r.passed ? 'pass' : 'fail'}`} />
        ))}
      </div>
      <ul className="space-y-1">
        {result.results.map((r, i) => (
          <li key={i} className="overflow-x-auto px-2 py-1.5 font-mono text-xs" style={frame(r.passed ? OK : BAD, 1.5)}>
            <span className="mr-2">{r.passed ? '✅' : '❌'}</span>
            <span className="text-zinc-300">{problem ? formatArgs(problem, r.input) : `(${r.input.map(show).join(', ')})`}</span>
            {!r.passed && (
              <div className="mt-1 pl-6">
                <div><span className="text-zinc-400">expected </span><span className="text-croc-300">{show(r.expected)}</span></div>
                <div><span className="text-zinc-400">{r.error ? 'error    ' : 'got      '}</span><span className="text-rose-300">{r.error ?? show(r.actual)}</span></div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {result.stdout && <Stdout text={result.stdout} />}
    </div>
  )
}

function Stdout({ text }: { text: string }) {
  return (
    <div>
      <p className="mb-1 font-ui text-xs text-zinc-400">stdout</p>
      <pre className="max-h-40 overflow-auto p-2 font-mono text-xs text-zinc-200" style={frame({ edge: '#22332a', fill: '#0c1611' }, 1.5)}>{text}</pre>
    </div>
  )
}
