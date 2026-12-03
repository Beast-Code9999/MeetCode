// SPEC §29 Plugs the code hints into Monaco: Python completions after ".", hovers, parameter hints;
// JavaScript keeps VS Code's own engine and gains our notes (Big-O, gotchas) on hover.
import type * as MonacoApi from 'monaco-editor'
import { callAt, entryMarkdown, exprBeforeDot, exprType, lookupJs, lookupPy, PY_MODULES, pyAllMethods, pyBuiltins, pyMembers, sigParams } from './engine'
import { hintPrefs } from './prefs'
import { PY_REF } from './python'
import { OWNER_LABEL, type RefEntry } from './types'

type Monaco = typeof MonacoApi

/** The problem currently in the editor (its parameter types help the Python type guesser). */
const ctx = { params: {} as Record<string, string> }
export const setHintParams = (params: Record<string, string>) => (ctx.params = params)

const KEYWORDS = ['def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'is', 'None', 'True', 'False', 'class', 'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'pass', 'break', 'continue', 'lambda', 'yield', 'global', 'nonlocal', 'assert', 'del', 'raise', 'self']
const NODE_FIELDS: Record<string, [string, string][]> = {
  TreeNode: [['val', 'The value stored in this node.'], ['left', 'The left child (a TreeNode, or None).'], ['right', 'The right child (a TreeNode, or None).']],
  ListNode: [['val', 'The value stored in this node.'], ['next', 'The next node (a ListNode, or None at the end).']],
}
const MORE = '\n\n---\n📖 *More in the Reference panel above the editor.*'

let registered = false
export function registerCodeHelp(monaco: Monaco) {
  if (registered) return
  registered = true
  const { languages } = monaco
  const on = () => hintPrefs.get() !== 'off'

  // ── JavaScript: modern built-ins only (no browser DOM noise) + LeetCode's node classes
  // monaco ≥ 0.55 moved the TS/JS service to a top-level namespace; older builds keep it under languages
  const tsApi = (monaco.typescript?.javascriptDefaults ? monaco.typescript : (languages as unknown as { typescript: typeof monaco.typescript }).typescript)
  const js = tsApi.javascriptDefaults
  js.setCompilerOptions({ target: tsApi.ScriptTarget.ESNext, lib: ['es2022'], allowNonTsExtensions: true, allowJs: true, checkJs: false })
  js.addExtraLib(
    `/** A linked-list node (already defined for you). */
declare class ListNode { val: any; next: ListNode | null; constructor(val?: any, next?: ListNode | null) }
/** A binary-tree node (already defined for you). */
declare class TreeNode { val: any; left: TreeNode | null; right: TreeNode | null; constructor(val?: any, left?: TreeNode | null, right?: TreeNode | null) }
/** A graph / random-pointer node (already defined for you). */
declare class Node { val: any; neighbors: Node[]; next: Node | null; random: Node | null; constructor(val?: any, neighbors?: Node[], next?: Node | null, random?: Node | null) }`,
    'file:///meetcode-globals.d.ts',
  )

  const md = (e: RefEntry, lang: 'python' | 'javascript') => ({ value: entryMarkdown(e, lang) + MORE })

  // ── Python completions
  languages.registerCompletionItemProvider('python', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      if (!on()) return { suggestions: [] }
      const word = model.getWordUntilPosition(position)
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn }
      const before = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1)
      const code = model.getValue()
      const K = languages.CompletionItemKind
      if (before.endsWith('.')) {
        const expr = exprBeforeDot(before)
        const owner = exprType(expr, code, ctx.params)
        if (owner && NODE_FIELDS[owner]) {
          return { suggestions: NODE_FIELDS[owner].map(([f, doc]) => ({ label: { label: f, description: owner }, kind: K.Field, insertText: f, range, documentation: doc })) }
        }
        const entries = owner ? pyMembers(owner) : expr === 'collections' ? pyMembers('collections') : pyAllMethods()
        const known = !!owner && entries.length > 0
        const list = known ? entries : pyAllMethods()
        return {
          suggestions: list.map((e) => ({
            label: { label: e.name, detail: e.sig.includes('(') ? e.sig.slice(e.sig.indexOf('('), e.sig.indexOf(')') + 1) : '', description: `${known ? '' : `${e.owner} · `}${e.cost ?? ''}` },
            kind: PY_MODULES.includes(e.owner) ? K.Function : K.Method,
            insertText: e.name,
            range,
            documentation: md(e, 'python'),
            sortText: (known ? '0' : String(['list', 'str', 'dict', 'set', 'deque', 'Counter'].indexOf(e.owner))) + e.name,
          })),
        }
      }
      // no dot: built-ins, collections classes, modules, keywords and your own names
      const mine = [...new Set<string>(code.match(/\b[A-Za-z_]\w*\b/g) ?? [])].filter((w) => w !== word.word && !KEYWORDS.includes(w))
      const builtins = [...pyBuiltins(), ...pyMembers('collections'), ...PY_REF.filter((e) => e.owner === 'functools')]
      return {
        suggestions: [
          ...builtins.map((e) => ({ label: { label: e.name, description: e.cost ?? '' }, kind: K.Function, insertText: e.name, range, documentation: md(e, 'python'), sortText: '1' + e.name })),
          ...PY_MODULES.map((m) => ({ label: { label: m, description: 'module' }, kind: K.Module, insertText: m, range, sortText: '2' + m })),
          ...KEYWORDS.map((k) => ({ label: k, kind: K.Keyword, insertText: k, range, sortText: '3' + k })),
          ...mine.map((w) => ({ label: w, kind: K.Variable, insertText: w, range, sortText: '0' + w })),
        ],
      }
    },
  })

  // ── Python hovers
  languages.registerHoverProvider('python', {
    provideHover(model, position) {
      if (!on()) return null
      const w = model.getWordAtPosition(position)
      if (!w) return null
      const before = model.getLineContent(position.lineNumber).slice(0, w.startColumn - 1)
      const code = model.getValue()
      let e: RefEntry | undefined
      if (before.endsWith('.')) {
        const owner = exprType(exprBeforeDot(before), code, ctx.params)
        if (owner && NODE_FIELDS[owner]) {
          const f = NODE_FIELDS[owner].find(([n]) => n === w.word)
          return f ? { contents: [{ value: `**${owner}.${f[0]}**\n\n${f[1]}` }] } : null
        }
        e = lookupPy(w.word, owner)
      } else {
        // only true built-ins / library names here, so your own variables aren't mistaken for methods
        e = PY_REF.find((x) => x.name === w.word && ['builtin', 'collections', 'functools', 'syntax'].includes(x.owner) && !(x.syntax && x.owner !== 'syntax'))
        if (!e && PY_MODULES.includes(w.word)) {
          const names = pyMembers(w.word).map((x) => `\`${x.name}\``).join(', ')
          return { contents: [{ value: `**${w.word}** module\n\n${names}${MORE}` }] }
        }
      }
      return e ? { range: { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn }, contents: [md(e, 'python')] } : null
    },
  })

  // ── Python parameter hints inside ( )
  languages.registerSignatureHelpProvider('python', {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [','],
    provideSignatureHelp(model, position) {
      if (!on()) return null
      const start = Math.max(1, position.lineNumber - 6)
      const text = model.getValueInRange({ startLineNumber: start, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column })
      const call = callAt(text)
      if (!call) return null
      const owner = call.receiver ? exprType(call.receiver, model.getValue(), ctx.params) : null
      const e = call.receiver ? lookupPy(call.name, owner) : PY_REF.find((x) => x.name === call.name && ['builtin', 'collections', 'functools'].includes(x.owner))
      if (!e) return null
      const label = e.sig.split(' / ')[0].split('  ')[0]
      const params = sigParams(label)
      return {
        value: {
          signatures: [{ label, documentation: { value: `${e.doc}${e.cost ? `  ⏱ ${e.cost}` : ''}` }, parameters: params.map((p) => ({ label: p })) }],
          activeSignature: 0,
          activeParameter: Math.min(call.arg, Math.max(0, params.length - 1)),
        },
        dispose() {},
      }
    },
  })

  // ── JavaScript: our notes next to VS Code's own hover
  languages.registerHoverProvider('javascript', {
    provideHover(model, position) {
      if (!on()) return null
      const w = model.getWordAtPosition(position)
      if (!w) return null
      const before = model.getLineContent(position.lineNumber).slice(0, w.startColumn - 1)
      const afterDot = before.endsWith('.')
      const recv = afterDot ? exprBeforeDot(before) : ''
      let hits = lookupJs(w.word, afterDot)
      if (afterDot && ['Math', 'Object', 'Number', 'JSON', 'console', 'String', 'Array'].includes(recv)) {
        const byRecv = hits.filter((e) => e.owner === recv || (recv === 'JSON' || recv === 'console' ? e.owner === 'global' : false))
        hits = byRecv.length ? byRecv : JS_GLOBAL_FALLBACK(w.word, recv)
      } else if (afterDot) hits = hits.filter((e) => ['Array', 'String', 'Map', 'Set'].includes(e.owner))
      if (!hits.length) return null
      return { contents: [{ value: '🐊 **MeetCode notes**' }, ...hits.slice(0, 2).map((e) => ({ value: `*${OWNER_LABEL[e.owner] ?? e.owner}*\n\n` + entryMarkdown(e, 'javascript') }))] }
    },
  })
}

const JS_GLOBAL_FALLBACK = (word: string, recv: string): RefEntry[] => lookupJs(word, false).filter((e) => e.owner === 'global' && (recv === 'JSON' || recv === 'console'))
