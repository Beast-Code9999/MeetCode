// SPEC §29 The brains of the code hints: a light Python "type guesser" (from assignments, type hints, loops and
// the problem's own inputs) plus lookups. Pure functions, so they are unit-tested.
import type { Problem } from '../problems'
import { JS_REF } from './javascript'
import { PY_REF } from './python'
import type { RefEntry } from './types'

export const PY_MODULES = ['heapq', 'bisect', 'math', 'collections', 'itertools', 'functools']
const CONTAINERS = ['list', 'str', 'dict', 'set', 'deque', 'Counter']

/** Which entries belong to a type (subclasses inherit: Counter and defaultdict are dicts). */
export function pyMembers(owner: string): RefEntry[] {
  const owners =
    owner === 'Counter' ? ['Counter', 'dict'] : owner === 'defaultdict' ? ['dict'] : owner === 'OrderedDict' ? ['OrderedDict', 'dict'] : [owner]
  return PY_REF.filter((e) => owners.includes(e.owner) && !e.syntax)
}

/** Every method of the common containers, for when we can't tell the type. */
export function pyAllMethods(): RefEntry[] {
  return PY_REF.filter((e) => CONTAINERS.includes(e.owner) && !e.syntax)
}

export const pyBuiltins = () => PY_REF.filter((e) => e.owner === 'builtin')

/** Python type of a JSON test input (so `nums.` knows nums is a list). */
function typeOfValue(v: unknown, spec?: string | null): string | null {
  if (spec === 'tree' || spec === 'tree-node') return 'TreeNode'
  if (spec === 'list' || spec === 'cycle-list') return 'ListNode'
  if (spec === 'lists') return 'list'
  if (typeof v === 'string') return 'str'
  if (Array.isArray(v)) return 'list'
  if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float'
  if (typeof v === 'boolean') return 'bool'
  if (v && typeof v === 'object') return 'dict'
  return null
}

/** Parameter name → type, read from the problem's first test. */
export function paramTypes(p: Pick<Problem, 'params' | 'tests' | 'spec'> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!p?.params || !p.tests?.length || (p.spec?.kind && p.spec.kind !== 'function')) return out
  p.params.forEach((name, i) => {
    const t = typeOfValue(p.tests[0].input[i], p.spec?.args?.[i])
    if (t) out[name] = t
  })
  return out
}

const HINTS: [RegExp, string][] = [
  [/^(List|list)\b/, 'list'], [/^(str)\b/, 'str'], [/^(Dict|dict)\b/, 'dict'], [/^(Set|set)\b/, 'set'], [/^(Tuple|tuple)\b/, 'tuple'],
  [/^(int)\b/, 'int'], [/^(Optional\[)?TreeNode/, 'TreeNode'], [/^(Optional\[)?ListNode/, 'ListNode'], [/^Counter/, 'Counter'], [/^deque/, 'deque'],
]

/** Type of the value an expression on the right-hand side of `=` produces. */
export function typeOfRhs(rhs: string, code: string, params: Record<string, string>, depth = 0): string | null {
  const r = rhs.trim()
  if (/^(f|r|b)?["']/.test(r)) return 'str'
  if (/^\[/.test(r)) return 'list'
  if (/^\{\s*\}/.test(r)) return 'dict'
  if (/^\{/.test(r)) return /^\{[^}]*:/.test(r) ? 'dict' : 'set'
  if (/^\(/.test(r) && /,/.test(r)) return 'tuple'
  if (/^-?\d/.test(r) || /^(len|sum|int|abs|ord|round)\(/.test(r)) return 'int'
  const call = r.match(/^(?:collections\.)?([A-Za-z_]\w*)\(/)
  if (call) {
    const fn = call[1]
    const ctor: Record<string, string> = { list: 'list', sorted: 'list', str: 'str', dict: 'dict', set: 'set', tuple: 'tuple', Counter: 'Counter', defaultdict: 'defaultdict', deque: 'deque', OrderedDict: 'OrderedDict', TreeNode: 'TreeNode', ListNode: 'ListNode', float: 'float' }
    if (ctor[fn]) return ctor[fn]
  }
  // a method call: x.split(...) → what split returns
  const m = r.match(/^(.*)\.([A-Za-z_]\w*)\([^()]*\)$/)
  if (m && depth < 4) {
    const owner = exprType(m[1], code, params, depth + 1)
    const e = (owner ? pyMembers(owner) : PY_REF).find((x) => x.name === m[2] && x.ret)
    if (e?.ret) return e.ret
  }
  if (/^[A-Za-z_]\w*$/.test(r) && depth < 4) return exprType(r, code, params, depth + 1)
  if (/\.join\(/.test(r)) return 'str'
  return null
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Best guess at the type of `expr` (a name like `nums`, `self.cache`, `heapq`, `s.lower()`, `"abc"`). */
export function exprType(expr: string, code: string, params: Record<string, string> = {}, depth = 0): string | null {
  const e = expr.trim()
  if (!e || depth > 5) return null
  if (PY_MODULES.includes(e)) return e
  if (/^(f|r)?["']/.test(e) || /["']$/.test(e)) return 'str'
  if (/^\[.*\]$/.test(e)) return 'list'
  if (/\)$/.test(e)) return typeOfRhs(e, code, params, depth)
  if (!/^[A-Za-z_][\w.]*$/.test(e)) return null
  // 1. a type hint in a signature: def f(nums: List[int], s: str)
  const hint = code.match(new RegExp(`[(,]\\s*${esc(e)}\\s*:\\s*([^,)=]+)`))
  if (hint) for (const [re, t] of HINTS) if (re.test(hint[1].trim())) return t
  // 2. the last plain assignment: name = <rhs>   (also self.name = …, and annotated: name: list = …)
  const assigns = [...code.matchAll(new RegExp(`(?:^|[\\s;])${esc(e)}\\s*(?::\\s*[^=\\n]+)?=(?!=)\\s*([^\\n#]+)`, 'gm'))]
  for (let i = assigns.length - 1; i >= 0; i--) {
    const t = typeOfRhs(assigns[i][1], code, params, depth)
    if (t) return t
  }
  // 3. a loop variable: for ch in s → a character of a str
  const loop = code.match(new RegExp(`for\\s+${esc(e)}\\s+in\\s+([^:\\n]+):`))
  if (loop) {
    const src = loop[1].trim()
    if (/^range\(/.test(src)) return 'int'
    if (exprType(src, code, params, depth + 1) === 'str') return 'str'
  }
  // 4. the problem's parameters
  return params[e] ?? null
}

/** The expression right before the dot being typed (handles calls, indexes and self.x). */
export function exprBeforeDot(line: string): string {
  let i = line.length - 1
  if (line[i] === '.') i--
  let depth = 0
  let j = i
  for (; j >= 0; j--) {
    const ch = line[j]
    if (ch === ')' || ch === ']') depth++
    else if (ch === '(' || ch === '[') {
      if (depth === 0) break
      depth--
    } else if (depth === 0 && !/[\w.'"]/.test(ch)) break
  }
  return line.slice(j + 1, i + 1)
}

/** Function call around the cursor: name, receiver and which argument we're on (for parameter hints). */
export function callAt(text: string): { name: string; receiver: string | null; arg: number } | null {
  let depth = 0
  let arg = 0
  for (let i = text.length - 1; i >= 0; i--) {
    const ch = text[i]
    if (ch === ')' || ch === ']' || ch === '}') depth++
    else if (ch === '[' || ch === '{') depth = Math.max(0, depth - 1)
    else if (ch === '(') {
      if (depth === 0) {
        const before = text.slice(0, i)
        const m = before.match(/([A-Za-z_][\w]*)\s*$/)
        if (!m) {
          // a grouping/tuple bracket, not a call: we're inside one argument of an outer call
          arg = 0
          continue
        }
        const recv = before.slice(0, before.length - m[0].length)
        return { name: m[1], receiver: recv.endsWith('.') ? exprBeforeDot(recv) : null, arg }
      }
      depth--
    } else if (ch === ',' && depth === 0) arg++
    else if (ch === '\n' && depth === 0 && arg === 0 && i < text.length - 200) return null
  }
  return null
}

/** The entry for a name, preferring the given owner. */
export function lookupPy(name: string, owner: string | null): RefEntry | undefined {
  if (owner) {
    const hit = pyMembers(owner).find((e) => e.name === name)
    if (hit) return hit
    if (owner === 'TreeNode' || owner === 'ListNode') return undefined
  }
  return PY_REF.find((e) => e.name === name && e.owner === 'builtin') ?? PY_REF.find((e) => e.name === name && !e.syntax)
}

export function lookupJs(name: string, afterDot: boolean): RefEntry[] {
  return JS_REF.filter((e) => e.name === name && (afterDot ? e.owner !== 'global' : true))
}

/** Parameter names from a signature like "sorted(iterable, key=None, reverse=False) / …". */
export function sigParams(sig: string): string[] {
  const m = sig.match(/\(([^)]*)\)/)
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []
}

/** Markdown card for hovers and completion docs. */
export function entryMarkdown(e: RefEntry, lang: 'python' | 'javascript'): string {
  const parts = [`**${e.sig}**${e.cost ? `  ·  ⏱ ${e.cost}` : ''}`, e.doc]
  if (e.ex) parts.push('```' + lang + '\n' + e.ex + '\n```')
  if (e.warn) parts.push(`⚠️ ${e.warn}`)
  return parts.join('\n\n')
}

/** Search the reference (the 📖 panel). */
export function searchRef(entries: RefEntry[], q: string): RefEntry[] {
  const s = q.trim().toLowerCase()
  if (!s) return entries
  const words = s.split(/\s+/)
  return entries
    .map((e) => {
      const hay = `${e.name} ${e.sig} ${e.owner} ${e.doc} ${(e.tags ?? []).join(' ')}`.toLowerCase()
      const name = e.name.toLowerCase()
      const tagHit = (e.tags ?? []).some((t) => words.some((w) => t.toLowerCase().includes(w)))
      const score = words.every((w) => hay.includes(w)) ? (name.startsWith(s) ? 4 : name.includes(s) ? 3 : tagHit ? 2 : 1) : 0
      return { e, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.e)
}
