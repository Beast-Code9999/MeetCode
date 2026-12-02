import { describe, expect, it } from 'vitest'
import { getProblem, jsName, PROBLEMS, type Problem } from '../lib/problems'
import { CORE, ROADMAP, TOPIC_LIST } from '../lib/roadmap'
import { judgeEqual } from './compare'
import { callJS, fromList, fromTree, ListNode, Node, toList, toTree, TreeNode } from './judge'

// The judge passes ListNode / TreeNode / Node to player code as globals (like LeetCode).
Object.assign(globalThis, { ListNode, TreeNode, Node })

/** Run a JS solution through the JS judge against every test of a problem. */
function passes(id: string, src: string) {
  const p = getProblem(id) as Problem
  const name = jsName(p.functionName)
  const symbol = new Function(`"use strict";\n${src}\n;return ${name};`)()
  return p.tests.map((t, i) => {
    const actual = callJS(symbol, name, p.spec ?? {}, structuredClone(t.input))
    return { i, ok: judgeEqual(actual, t.expected, p.compare, t.input), actual, expected: t.expected }
  })
}
const allPass = (id: string, src: string) => expect(passes(id, src).filter((r) => !r.ok)).toEqual([])

describe('judge conversions', () => {
  it('round-trips LeetCode level-order trees and lists', () => {
    for (const a of [[], [1], [4, 2, 7, 1, 3, 6, 9], [1, null, 2, null, 3], [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1]]) expect(fromTree(toTree(a))).toEqual(a)
    for (const a of [[], [1], [1, 2, 3]]) expect(fromList(toList(a))).toEqual(a)
  })
})

describe('the JS judge runs real problems like LeetCode', () => {
  it('tree in, tree out (Invert Binary Tree)', () =>
    allPass('invert-tree', 'function invertTree(root) { if (root) [root.left, root.right] = [invertTree(root.right), invertTree(root.left)]; return root }'))
  it('list in, list out (Reverse Linked List)', () =>
    allPass('reverse-linked-list', 'function reverseList(head) { let prev = null; while (head) { const n = head.next; head.next = prev; prev = head; head = n } return prev }'))
  it('a list of lists (Merge k Sorted Lists)', () =>
    allPass('merge-k-sorted-lists', 'function mergeKLists(lists) { const v = []; for (let l of lists) for (; l; l = l.next) v.push(l.val); v.sort((a, b) => a - b); let h = null; for (let i = v.length - 1; i >= 0; i--) h = new ListNode(v[i], h); return h }'))
  it('a cycle (Linked List Cycle)', () =>
    allPass('linked-list-cycle', 'function hasCycle(head) { let s = head, f = head; while (f && f.next) { s = s.next; f = f.next.next; if (s === f) return true } return false }'))
  it('random pointers (Copy List with Random Pointer)', () =>
    allPass('copy-random-list', 'function copyRandomList(head) { const m = new Map([[null, null]]); for (let c = head; c; c = c.next) m.set(c, new Node(c.val)); for (let c = head; c; c = c.next) { m.get(c).next = m.get(c.next); m.get(c).random = m.get(c.random) } return m.get(head) }'))
  it('graphs (Clone Graph)', () =>
    allPass('clone-graph', 'function cloneGraph(node) { const m = new Map(); const go = (n) => { if (m.has(n)) return m.get(n); const c = new Node(n.val); m.set(n, c); c.neighbors = n.neighbors.map(go); return c }; return node ? go(node) : null }'))
  it('the node of a tree (LCA of a BST)', () =>
    allPass('lca-of-bst', 'function lowestCommonAncestor(root, p, q) { while (root) { if (p.val < root.val && q.val < root.val) root = root.left; else if (p.val > root.val && q.val > root.val) root = root.right; else return root } }'))
  it('design classes (LRU Cache)', () =>
    allPass('lru-cache', 'class LRUCache { constructor(c) { this.c = c; this.m = new Map() } get(k) { if (!this.m.has(k)) return -1; const v = this.m.get(k); this.m.delete(k); this.m.set(k, v); return v } put(k, v) { this.m.delete(k); this.m.set(k, v); if (this.m.size > this.c) this.m.delete(this.m.keys().next().value) } }'))
  it('tree codecs (Serialize and Deserialize Binary Tree)', () =>
    allPass('serialize-deserialize-tree', 'class Codec { serialize(r) { return JSON.stringify(r) } deserialize(d) { const b = (o) => (o ? new TreeNode(o.val, b(o.left), b(o.right)) : null); return b(JSON.parse(d)) } }'))
  it('string codecs (Encode and Decode Strings)', () =>
    allPass('encode-decode-strings', 'class Codec { encode(s) { return s.map((x) => x.length + "#" + x).join("") } decode(s) { const o = []; let i = 0; while (i < s.length) { const j = s.indexOf("#", i); const n = +s.slice(i, j); o.push(s.slice(j + 1, j + 1 + n)); i = j + 1 + n } return o } }'))
  it('in-place arrays (Move Zeroes) and in-place lists (Reorder List)', () => {
    allPass('move-zeroes', 'function moveZeroes(nums) { let w = 0; for (const x of nums) if (x) nums[w++] = x; while (w < nums.length) nums[w++] = 0 }')
    allPass('reorder-list', 'function reorderList(head) { const a = []; for (let c = head; c; c = c.next) a.push(c); let i = 0, j = a.length - 1; while (i < j) { a[i].next = a[j]; i++; if (i === j) break; a[j].next = a[i]; j-- } a[i].next = null }')
  })
  it('any order (Group Anagrams) and any valid order (Course Schedule II)', () => {
    allPass('group-anagrams', 'function groupAnagrams(strs) { const m = new Map(); for (const w of strs) { const k = [...w].sort().join(""); m.set(k, [...(m.get(k) ?? []), w]) } return [...m.values()].reverse() }')
    allPass('course-schedule-ii', 'function findOrder(n, pre) { const g = Array.from({ length: n }, () => []), d = Array(n).fill(0); for (const [a, b] of pre) { g[b].push(a); d[a]++ } const q = []; for (let i = n - 1; i >= 0; i--) if (!d[i]) q.push(i); const o = []; while (q.length) { const c = q.pop(); o.push(c); for (const x of g[c]) if (!--d[x]) q.push(x) } return o.length === n ? o : [] }')
  })
  it('rejects wrong answers', () => {
    expect(passes('invert-tree', 'function invertTree(root) { return root }').some((r) => !r.ok)).toBe(true)
    expect(judgeEqual([1, 0], [0, 1], 'topo-order', [2, [[1, 0]]])).toBe(false)
    expect(judgeEqual('aba', 'bab', 'longest-palindrome', ['babad'])).toBe(true)
    expect(judgeEqual('bad', 'bab', 'longest-palindrome', ['babad'])).toBe(false)
  })
})

describe('the problem set', () => {
  it('is the NeetCode 150 plus extras, all on the roadmap', () => {
    expect(CORE).toHaveLength(150)
    expect(ROADMAP).toHaveLength(PROBLEMS.length)
    expect(new Set(PROBLEMS.map((p) => p.topic))).toEqual(new Set(TOPIC_LIST.map((t) => t.id)))
  })
  it('every problem has a full statement and matching starter code', () => {
    for (const p of PROBLEMS) {
      expect(p.examples?.length, p.id).toBeGreaterThan(0)
      expect(p.constraints?.length, p.id).toBeGreaterThan(0)
      for (const ex of p.examples ?? []) expect(p.tests[ex.test], p.id).toBeTruthy()
      const kind = p.spec?.kind ?? 'function'
      const js = p.starterCode.javascript
      expect(kind === 'function' ? js.includes(`function ${jsName(p.functionName)}(`) : js.includes(`class ${p.functionName}`), p.id).toBe(true)
    }
  })
})
