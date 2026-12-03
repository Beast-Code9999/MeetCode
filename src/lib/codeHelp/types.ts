// SPEC §29 Code hints: one reference entry = one method, function or bit of syntax.

export interface RefEntry {
  /** the word you type: "append", "len", "Counter" (or a key like "slice" for syntax entries) */
  name: string
  /** what it belongs to: list, str, dict, set, tuple, builtin, heapq, deque, Array, String, Map… */
  owner: string
  sig: string
  doc: string
  /** Big-O time */
  cost?: string
  ex?: string
  /** the gotcha */
  warn?: string
  /** what it returns, for chaining (s.lower(). → str methods) */
  ret?: string
  tags?: string[]
  /** syntax/operator entries don't complete after a dot */
  syntax?: boolean
}

interface Extra {
  cost?: string
  ex?: string
  warn?: string
  ret?: string
  tags?: string[]
}

/** Entries that explain syntax (slicing, `in`, comprehensions…) rather than a name you call after a dot. */
const SYNTAX = new Set(['slice', 'in', 'comprehension', 'fstring', 'del', 'tuple', 'peek', 'lambda', 'nonlocal', 'swap', 'operators', 'bitwise', 'recursion', 'spread', 'destructure', 'arrow', 'template'])

/** name = the word before "(" in the signature, unless given explicitly. */
export function entry(owner: string, sig: string, doc: string, extra: Extra = {}, name?: string): RefEntry {
  const word = name ?? sig.match(/^@?([A-Za-z_$][\w$]*)/)?.[1] ?? sig
  return { owner, sig, doc, name: word, syntax: SYNTAX.has(word), ...extra }
}

/** Human labels for owners. */
export const OWNER_LABEL: Record<string, string> = {
  builtin: 'Built-in functions', list: 'list', str: 'str (strings)', dict: 'dict', set: 'set', tuple: 'tuple',
  collections: 'collections', Counter: 'Counter', deque: 'deque', OrderedDict: 'OrderedDict', heapq: 'heapq',
  bisect: 'bisect', math: 'math', itertools: 'itertools', functools: 'functools', syntax: 'Handy syntax',
  global: 'Global functions', Array: 'Array', String: 'String', Map: 'Map', Set: 'Set', Object: 'Object', Math: 'Math', Number: 'Number',
}
