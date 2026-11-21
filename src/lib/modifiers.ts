// SPEC §8.2 Daily Modifiers. checkModifier mirrors check_modifier() in supabase/functions.sql —
// the server is authoritative; this powers the live "modifier respected?" indicator in the editor.
import type { Language } from './problems'

export type ModifierKey = 'no_loops' | 'short_king' | 'js_day' | 'snake_day' | 'one_shot' | 'speedrun' | 'no_comments'

export const MODIFIERS: Record<ModifierKey, { emoji: string; name: string; rule: string }> = {
  no_loops: { emoji: '➰', name: 'No Loops', rule: 'No `for` / `while` (recursion, map etc. are fine)' },
  short_king: { emoji: '👑', name: 'Short King', rule: '10 non-empty lines or fewer' },
  js_day: { emoji: '🟨', name: 'JS Day', rule: 'Must be JavaScript' },
  snake_day: { emoji: '🐍', name: 'Snake Day', rule: 'Must be Python' },
  one_shot: { emoji: '🎯', name: 'One Shot', rule: 'Only your first submit counts for the bonus' },
  speedrun: { emoji: '⏱️', name: 'Speedrun', rule: 'Accepted within 10 min of opening' },
  no_comments: { emoji: '🤐', name: 'No Comments', rule: 'Zero comments in your code' },
}

export function stripComments(lang: Language, code: string): string {
  return lang === 'python' ? code.replace(/#[^\n]*/g, '') : code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}

export interface ModifierContext {
  language: Language
  code: string
  priorSubmits: number
  openedAt: Date | null
  now?: Date
}

export function checkModifier(mod: ModifierKey, ctx: ModifierContext): boolean {
  const { language, code, priorSubmits, openedAt, now = new Date() } = ctx
  switch (mod) {
    case 'no_loops':
      return !/\b(for|while)\b/.test(stripComments(language, code))
    case 'short_king':
      return code.split('\n').filter((l) => l.trim() !== '').length <= 10
    case 'js_day':
      return language === 'javascript'
    case 'snake_day':
      return language === 'python'
    case 'one_shot':
      return priorSubmits === 0
    case 'speedrun':
      return openedAt !== null && now.getTime() - openedAt.getTime() <= 10 * 60 * 1000
    case 'no_comments':
      return language === 'python' ? !code.includes('#') : !/\/\/|\/\*/.test(code)
  }
}
