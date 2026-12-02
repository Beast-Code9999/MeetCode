import type { TestCase } from '../lib/problems'

/** How the judge feeds a problem's tests to player code (SPEC §27). */
export interface ProblemSpec {
  /** function (default), design (a class driven by ops/args) or codec (serialize/deserialize round trip) */
  kind?: 'function' | 'design' | 'codec'
  /** per-argument conversion: list → ListNode, lists → ListNode[], tree → TreeNode, cycle-list ([vals, pos]), random-list, graph, tree-node (the node in argument 0's tree with this value) */
  args?: (string | null)[]
  /** conversion of the return value back to JSON (list, tree, random-list, graph) or node-val (return a node, compare its val) */
  returns?: string
  /** in-place problems: judge this argument after the call (the return value is ignored) */
  inPlace?: number
  /** codec problems: what round-trips (default tree; strings = Encode and Decode Strings) */
  of?: 'tree' | 'strings'
}

export interface RunRequest {
  code: string
  functionName: string
  tests: TestCase[]
  spec?: ProblemSpec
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
