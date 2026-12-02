/// <reference lib="webworker" />
// The same harness judges reference solutions in scripts/verify-problems.py.
import HARNESS from './harness.py?raw'
import type { RunRequest, WorkerMessage } from './types'

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/'

interface Pyodide {
  runPython(code: string): unknown
  globals: { get(name: string): (...args: unknown[]) => string }
}


const post = (m: WorkerMessage) => self.postMessage(m)

const ready: Promise<Pyodide> = (async () => {
  const mod = await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)
  const py: Pyodide = await mod.loadPyodide({ indexURL: PYODIDE_URL })
  py.runPython(HARNESS)
  post({ type: 'ready' })
  return py
})()

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  const py = await ready
  const { code, functionName, tests, spec = {} } = e.data
  try {
    const json = py.globals.get('__meetcode_run')(code, functionName, JSON.stringify(tests), JSON.stringify(spec))
    post({ type: 'result', ...JSON.parse(json) })
  } catch (err) {
    post({ type: 'result', ok: false, error: String(err), stdout: '' })
  }
}
