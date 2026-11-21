import type { TestCase } from '../lib/problems'

export interface RunRequest {
  code: string
  functionName: string
  tests: TestCase[]
}

/** Raw per-test output from a worker (comparison happens on the main thread). */
export interface RawTestOutput {
  actual?: unknown
  error?: string
  ms: number
}

export type WorkerMessage =
  | { type: 'ready' }
  | { type: 'result'; ok: true; outputs: RawTestOutput[]; stdout: string }
  | { type: 'result'; ok: false; error: string; stdout: string }
