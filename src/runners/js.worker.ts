/// <reference lib="webworker" />
import { callJS, ListNode, Node, TreeNode } from './judge'
import type { RawTestOutput, RunRequest, WorkerMessage } from './types'

const MAX_STDOUT = 10_000
const post = (m: WorkerMessage) => self.postMessage(m)

// LeetCode predefines these; player code can use them directly.
Object.assign(self, { ListNode, TreeNode, Node })

const fmt = (v: unknown) => {
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

self.onmessage = (e: MessageEvent<RunRequest>) => {
  const { code, functionName, tests, spec = {} } = e.data
  let stdout = ''
  const log = (...args: unknown[]) => {
    if (stdout.length < MAX_STDOUT) stdout += args.map(fmt).join(' ') + '\n'
  }
  console.log = console.info = console.warn = console.error = log

  let symbol: unknown
  try {
    symbol = new Function(`"use strict";\n${code}\n;return typeof ${functionName} !== "undefined" ? ${functionName} : undefined;`)()
    if (typeof symbol !== 'function') throw new Error(`${spec.kind && spec.kind !== 'function' ? 'Class' : 'Function'} "${functionName}" is not defined`)
  } catch (err) {
    post({ type: 'result', ok: false, error: String(err), stdout })
    return
  }

  const outputs: RawTestOutput[] = tests.map((t) => {
    const t0 = performance.now()
    try {
      const actual = callJS(symbol, functionName, spec, structuredClone(t.input))
      return { actual, ms: performance.now() - t0 }
    } catch (err) {
      return { error: err instanceof Error ? `${err.name}: ${err.message}` : String(err), ms: performance.now() - t0 }
    }
  })
  post({ type: 'result', ok: true, outputs, stdout })
}

post({ type: 'ready' })
