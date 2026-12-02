import type { Language, TestCase } from '../lib/problems'
import { judgeEqual, type CompareMode } from './compare'
import type { ProblemSpec, RunRequest, WorkerMessage } from './types'

export const RUN_TIMEOUT_MS = 5000

export interface TestResult {
  passed: boolean
  input: unknown[]
  expected: unknown
  actual?: unknown
  error?: string
  ms: number
}

export interface RunResult {
  status: 'ok' | 'error' | 'timeout'
  passed: boolean
  testsPassed: number
  testsTotal: number
  results: TestResult[]
  runtimeMs: number
  stdout: string
  error?: string
}

const factories: Record<Language, () => Worker> = {
  python: () => new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }),
  javascript: () => new Worker(new URL('./js.worker.ts', import.meta.url), { type: 'module' }),
}

interface Slot {
  worker: Worker
  ready: Promise<void>
}
const slots: Partial<Record<Language, Slot>> = {}

function spawn(lang: Language): Slot {
  const worker = factories[lang]()
  const ready = new Promise<void>((resolve, reject) => {
    const onMsg = (e: MessageEvent<WorkerMessage>) => {
      if (e.data.type === 'ready') {
        worker.removeEventListener('message', onMsg)
        resolve()
      }
    }
    worker.addEventListener('message', onMsg)
    worker.addEventListener('error', (e) => reject(new Error(e.message || 'Worker failed to load')), { once: true })
  })
  const slot = { worker, ready }
  slots[lang] = slot
  return slot
}

const getSlot = (lang: Language) => slots[lang] ?? spawn(lang)

/** Start loading a runtime ahead of time (Pyodide takes a few seconds on first load). */
export function warmup(lang: Language): Promise<void> {
  return getSlot(lang).ready
}

async function run(lang: Language, code: string, functionName: string, tests: TestCase[], spec: ProblemSpec = {}, compare: CompareMode = 'exact'): Promise<RunResult> {
  let slot = getSlot(lang)
  try {
    await slot.ready
  } catch {
    slot = spawn(lang) // one retry if the runtime failed to load
    await slot.ready
  }
  const base = { testsTotal: tests.length, runtimeMs: 0 }

  return new Promise<RunResult>((resolve) => {
    // The 5s budget starts after the runtime is ready, so Pyodide load time never counts.
    const timer = setTimeout(() => {
      slot.worker.terminate()
      spawn(lang)
      resolve({ ...base, status: 'timeout', passed: false, testsPassed: 0, results: [], stdout: '',
        error: `Time limit exceeded (${RUN_TIMEOUT_MS / 1000}s)` })
    }, RUN_TIMEOUT_MS)

    slot.worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const msg = e.data
      if (msg.type !== 'result') return
      clearTimeout(timer)
      if (!msg.ok) {
        resolve({ ...base, status: 'error', passed: false, testsPassed: 0, results: [], stdout: msg.stdout, error: msg.error })
        return
      }
      const results: TestResult[] = msg.outputs.map((o, i) => ({
        input: tests[i].input,
        expected: tests[i].expected,
        actual: o.actual,
        error: o.error,
        ms: o.ms,
        passed: o.error === undefined && judgeEqual(o.actual, tests[i].expected, compare, tests[i].input),
      }))
      const testsPassed = results.filter((r) => r.passed).length
      resolve({
        status: 'ok',
        passed: testsPassed === tests.length,
        testsPassed,
        testsTotal: tests.length,
        results,
        runtimeMs: Math.max(0, Math.round(results.reduce((s, r) => s + r.ms, 0))),
        stdout: msg.stdout,
      })
    }
    const req: RunRequest = { code, functionName, tests, spec }
    slot.worker.postMessage(req)
  })
}

export const runPython = (code: string, functionName: string, tests: TestCase[], spec?: ProblemSpec, compare?: CompareMode) => run('python', code, functionName, tests, spec, compare)
export const runJS = (code: string, functionName: string, tests: TestCase[], spec?: ProblemSpec, compare?: CompareMode) => run('javascript', code, functionName, tests, spec, compare)
export const runCode = (lang: Language, code: string, functionName: string, tests: TestCase[], spec?: ProblemSpec, compare?: CompareMode) =>
  run(lang, code, functionName, tests, spec, compare)
