import { useCallback, useEffect, useState } from 'react'
import { functionNameFor, type Language, type Problem } from '../lib/problems'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import type { SubmitResponse } from '../lib/types'
import { RUN_TIMEOUT_MS, runCode, warmup, type RunResult } from '../runners/runner'
import { useAuth } from './useAuth'
import { useToasts } from './useToasts'

const LANG_KEY = 'meetcode:lang'
const draftKey = (scope: string, id: string, lang: Language) => `meetcode:draft:${scope}:${id}:${lang}`

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable — drafts just won't persist */
  }
}

export interface Workspace {
  problem: Problem
  lang: Language
  code: string
  setLang: (l: Language) => void
  setCode: (c: string) => void
  reset: () => void
  ready: boolean
  busy: 'run' | 'submit' | null
  run: RunResult | null
  result: SubmitResponse | null
  failCount: number
  doRun: () => Promise<RunResult>
  doSubmit: (context?: string, contextId?: string | null) => Promise<{ run: RunResult; response: SubmitResponse | null }>
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

/** Editor state + run/submit flow shared by the Problem, Duel and Arena pages. */
export function useWorkspace(problem: Problem, scope = 'practice'): Workspace {
  const { refreshProfile } = useAuth()
  const { push } = useToasts()
  const [lang, setLangState] = useState<Language>(() => (safeGet(LANG_KEY) as Language) || 'python')
  const [code, setCodeState] = useState(() => safeGet(draftKey(scope, problem.id, lang)) ?? problem.starterCode[lang])
  const [readyMap, setReadyMap] = useState<Record<Language, boolean>>({ python: false, javascript: false })
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null)
  const [run, setRun] = useState<RunResult | null>(null)
  const [result, setResult] = useState<SubmitResponse | null>(null)
  const [failCount, setFailCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    warmup(lang)
      .then(() => !cancelled && setReadyMap((r) => ({ ...r, [lang]: true })))
      .catch(() => !cancelled && push({ tone: 'error', emoji: '⚠️', title: `Couldn't load the ${lang} runtime`, body: 'Check your connection and reload.' }))
    return () => {
      cancelled = true
    }
  }, [lang, push])

  const setLang = useCallback(
    (next: Language) => {
      safeSet(LANG_KEY, next)
      setLangState(next)
      setCodeState(safeGet(draftKey(scope, problem.id, next)) ?? problem.starterCode[next])
      setRun(null)
    },
    [problem, scope],
  )

  const setCode = useCallback(
    (c: string) => {
      setCodeState(c)
      safeSet(draftKey(scope, problem.id, lang), c)
    },
    [problem.id, lang, scope],
  )

  const reset = useCallback(() => setCode(problem.starterCode[lang]), [problem, lang, setCode])

  const execute = useCallback(() => runCode(lang, code, functionNameFor(problem, lang), problem.tests, problem.spec, problem.compare), [lang, code, problem])

  const doRun = useCallback(async () => {
    setBusy('run')
    setResult(null)
    const res = await execute()
    setRun(res)
    setBusy(null)
    if (!res.passed) {
      play('fail', 0.3)
      setFailCount((n) => n + 1)
    }
    return res
  }, [execute])

  const doSubmit = useCallback(
    async (context = 'practice', contextId: string | null = null) => {
      setBusy('submit')
      setResult(null)
      play('submit', 0.3)
      let res = await execute()
      // Crowns use the median of 3 runs because browser timing is noisy (SPEC §13).
      if (res.passed) {
        const more = [await execute(), await execute()].filter((r) => r.passed)
        res = { ...res, runtimeMs: median([res.runtimeMs, ...more.map((r) => r.runtimeMs)]) }
      }
      setRun(res)
      const { data, error } = await supabase.rpc('submit_result', {
        p_problem_id: problem.id,
        p_language: lang,
        p_code: code,
        p_passed: res.passed,
        p_tests_passed: res.testsPassed,
        p_tests_total: res.testsTotal,
        // Timeouts report the full budget so the Hall of Shame can spot the scenic route (§11.2).
        p_runtime_ms: res.status === 'timeout' ? RUN_TIMEOUT_MS : res.runtimeMs,
        p_context: context,
        p_context_id: contextId,
      })
      setBusy(null)
      if (error) {
        push({ tone: 'error', emoji: '🛑', title: 'Submit failed', body: error.message })
        return { run: res, response: null }
      }
      const response = data as SubmitResponse
      if (res.passed) {
        setResult(response)
        play('pass')
      } else {
        play('fail', 0.4)
        setFailCount((n) => n + 1)
      }
      void refreshProfile()
      return { run: res, response }
    },
    [execute, problem.id, lang, code, push, refreshProfile],
  )

  return { problem, lang, code, setLang, setCode, reset, ready: readyMap[lang], busy, run, result, failCount, doRun, doSubmit }
}
