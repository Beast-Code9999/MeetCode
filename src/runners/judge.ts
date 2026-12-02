// The JavaScript half of the judge (the Python half is harness.py; both behave the same).
// LeetCode-style: ListNode / TreeNode / Node are globals, tests store arrays, design problems are classes.
import type { ProblemSpec } from './types'

export class ListNode {
  val: unknown
  next: ListNode | null
  constructor(val: unknown = 0, next: ListNode | null = null) {
    this.val = val
    this.next = next
  }
}

export class TreeNode {
  val: unknown
  left: TreeNode | null
  right: TreeNode | null
  constructor(val: unknown = 0, left: TreeNode | null = null, right: TreeNode | null = null) {
    this.val = val
    this.left = left
    this.right = right
  }
}

/** Graph node (val, neighbors) and random-pointer list node (val, next, random). */
export class Node {
  val: unknown
  neighbors: Node[]
  next: Node | null
  random: Node | null
  constructor(val: unknown = 0, neighbors: Node[] = [], next: Node | null = null, random: Node | null = null) {
    this.val = val
    this.neighbors = neighbors
    this.next = next
    this.random = random
  }
}

const LIMIT = 200_000

export function toList(a: unknown[]): ListNode | null {
  const dummy = new ListNode()
  let cur = dummy
  for (const v of a) cur = cur.next = new ListNode(v)
  return dummy.next
}

export function fromList(h: ListNode | null): unknown[] {
  const out: unknown[] = []
  while (h && out.length < LIMIT) {
    out.push(h.val)
    h = h.next
  }
  return out
}

function toCycle([vals, pos]: [unknown[], number]): ListNode | null {
  const head = toList(vals)
  if (pos >= 0 && head) {
    let tail = head
    let target: ListNode | null = null
    let i = 0
    for (let cur: ListNode | null = head; cur; cur = cur.next, i++) {
      if (i === pos) target = cur
      tail = cur
    }
    tail.next = target
  }
  return head
}

export function toTree(a: unknown[]): TreeNode | null {
  if (!a.length || a[0] === null) return null
  const root = new TreeNode(a[0])
  const q: TreeNode[] = [root]
  let i = 1
  for (let qi = 0; qi < q.length && i < a.length; qi++) {
    const node = q[qi]
    if (i < a.length && a[i] !== null) q.push((node.left = new TreeNode(a[i])))
    i++
    if (i < a.length && a[i] !== null) q.push((node.right = new TreeNode(a[i])))
    i++
  }
  return root
}

export function fromTree(root: TreeNode | null): unknown[] {
  const out: unknown[] = []
  const q: (TreeNode | null)[] = [root]
  for (let qi = 0; qi < q.length && out.length < LIMIT; qi++) {
    const n = q[qi]
    if (!n) {
      out.push(null)
      continue
    }
    out.push(n.val)
    q.push(n.left, n.right)
  }
  while (out.length && out[out.length - 1] === null) out.pop()
  return out
}

function toRandom(a: [unknown, number | null][]): Node | null {
  const nodes = a.map(([v]) => new Node(v))
  a.forEach(([, r], i) => {
    nodes[i].next = nodes[i + 1] ?? null
    nodes[i].random = r === null ? null : nodes[r]
  })
  return nodes[0] ?? null
}

function fromRandom(h: Node | null): [unknown, number | null][] {
  const order: Node[] = []
  const idx = new Map<Node, number>()
  for (let cur = h; cur && order.length < LIMIT; cur = cur.next) {
    idx.set(cur, order.length)
    order.push(cur)
  }
  return order.map((n) => [n.val, n.random ? (idx.get(n.random) ?? null) : null])
}

function toGraph(adj: number[][]): Node | null {
  if (!adj.length) return null
  const nodes = adj.map((_, i) => new Node(i + 1))
  adj.forEach((ns, i) => (nodes[i].neighbors = ns.map((j) => nodes[j - 1])))
  return nodes[0]
}

function fromGraph(node: Node | null): unknown[][] {
  if (!node) return []
  const seen = new Map<unknown, Node>([[node.val, node]])
  const q = [node]
  for (let qi = 0; qi < q.length; qi++)
    for (const m of q[qi].neighbors)
      if (!seen.has(m.val)) {
        seen.set(m.val, m)
        q.push(m)
      }
  const max = Math.max(...[...seen.keys()].map(Number))
  const out: unknown[][] = []
  for (let v = 1; v <= max; v++) if (seen.has(v)) out.push(seen.get(v)!.neighbors.map((m) => m.val))
  return out
}

const CONV_IN: Record<string, (a: never) => unknown> = { lists: (a: unknown[][]) => a.map(toList), list: toList, tree: toTree, 'cycle-list': toCycle, 'random-list': toRandom, graph: toGraph }
const CONV_OUT: Record<string, (a: never) => unknown> = { list: fromList, tree: fromTree, 'random-list': fromRandom, graph: fromGraph }

/** JSON round-trip: undefined → null, Sets/Maps become {} (players should return arrays). */
const plain = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)))

type Ctor = new (...a: unknown[]) => Record<string, (...a: unknown[]) => unknown>

/** Run one test against the player's symbol (a function, or a class for design / codec problems). */
export function callJS(symbol: unknown, name: string, spec: ProblemSpec, input: unknown[]): unknown {
  const kind = spec.kind ?? 'function'
  if (typeof symbol !== 'function') throw new Error(`${kind === 'function' ? 'Function' : 'Class'} "${name}" is not defined`)
  if (kind === 'design') {
    const [ops, args] = input as [string[], unknown[][]]
    const obj = new (symbol as Ctor)(...args[0])
    const out: unknown[] = [null]
    for (let i = 1; i < ops.length; i++) {
      if (typeof obj[ops[i]] !== 'function') throw new Error(`method "${ops[i]}" is not defined`)
      out.push(plain(obj[ops[i]](...args[i])))
    }
    return out
  }
  if (kind === 'codec') {
    const Cls = symbol as Ctor
    if (spec.of === 'strings') {
      const enc = new Cls().encode([...(input[0] as string[])])
      if (typeof enc !== 'string') throw new Error('encode() must return a single string')
      return plain(new Cls().decode(enc))
    }
    const data = new Cls().serialize(toTree(input[0] as unknown[]))
    if (typeof data !== 'string') throw new Error('serialize() must return a string')
    return fromTree(new Cls().deserialize(data) as TreeNode | null)
  }
  const types = spec.args ?? []
  const args = input.map((a, i) => (types[i] && CONV_IN[types[i]!] ? CONV_IN[types[i]!](a as never) : a))
  // "tree-node": the node of the tree (argument 0) holding this value, as LeetCode passes p and q
  types.forEach((t, i) => {
    if (t !== 'tree-node' || i >= args.length) return
    const stack = [args[0] as TreeNode | null]
    let found: TreeNode | null = null
    while (stack.length && !found) {
      const n = stack.pop()
      if (n) {
        if (n.val === args[i]) found = n
        stack.push(n.left, n.right)
      }
    }
    args[i] = found
  })
  const r = (symbol as (...a: unknown[]) => unknown)(...args)
  if (spec.inPlace !== undefined) {
    const t = types[spec.inPlace]
    return plain(t && CONV_OUT[t] ? CONV_OUT[t](args[spec.inPlace] as never) : args[spec.inPlace])
  }
  if (spec.returns === 'node-val') return r == null ? null : plain((r as { val: unknown }).val)
  return plain(spec.returns && CONV_OUT[spec.returns] ? CONV_OUT[spec.returns](r as never) : r)
}
