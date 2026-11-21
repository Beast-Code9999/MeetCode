/// <reference lib="webworker" />
import type { RunRequest, RawTestOutput, WorkerMessage } from './types'

const MAX_STDOUT = 10_000
const post = (m: WorkerMessage) => self.postMessage(m)

const fmt = (v: unknown) => {
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

self.onmessage = (e: MessageEvent<RunRequest>) => {
  const { code, functionName, tests } = e.data
  let stdout = ''
  const log = (...args: unknown[]) => {
    if (stdout.length < MAX_STDOUT) stdout += args.map(fmt).join(' ') + '\n'
  }
  console.log = console.info = console.warn = console.error = log

  let fn: (...args: unknown[]) => unknown
  try {
    fn = new Function(`"use strict";\n${code}\n;return typeof ${functionName} === "function" ? ${functionName} : undefined;`)()
    if (typeof fn !== 'function') throw new Error(`Function "${functionName}" is not defined`)
  } catch (err) {
    post({ type: 'result', ok: false, error: String(err), stdout })
    return
  }

  const outputs: RawTestOutput[] = tests.map((t) => {
    const args = structuredClone(t.input)
    const t0 = performance.now()
    try {
      const actual = fn(...args)
      const ms = performance.now() - t0
      // JSON round-trip: normalises undefined → null and guarantees postMessage-able data.
      return { actual: actual === undefined ? null : JSON.parse(JSON.stringify(actual)), ms }
    } catch (err) {
      return { error: err instanceof Error ? `${err.name}: ${err.message}` : String(err), ms: performance.now() - t0 }
    }
  })
  post({ type: 'result', ok: true, outputs, stdout })
}

post({ type: 'ready' })
