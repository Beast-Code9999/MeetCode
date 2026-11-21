/// <reference lib="webworker" />
import type { RunRequest, WorkerMessage } from './types'

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/'

interface Pyodide {
  runPython(code: string): unknown
  globals: { get(name: string): (...args: unknown[]) => string }
}

const HARNESS = `
import json, sys, io, time, copy, traceback

def __meetcode_run(code, fname, tests_json):
    out = io.StringIO()
    sys.stdout = out
    try:
        ns = {"__name__": "__solution__"}
        try:
            exec(compile(code, "solution.py", "exec"), ns)
        except BaseException:
            return json.dumps({"ok": False, "error": traceback.format_exc(limit=-1), "stdout": out.getvalue()[:10000]})
        fn = ns.get(fname)
        if not callable(fn):
            return json.dumps({"ok": False, "error": f'Function "{fname}" is not defined', "stdout": out.getvalue()[:10000]})
        outputs = []
        for t in json.loads(tests_json):
            args = copy.deepcopy(t["input"])
            t0 = time.perf_counter()
            try:
                r = fn(*args)
                ms = (time.perf_counter() - t0) * 1000
                outputs.append({"actual": json.loads(json.dumps(r, default=str)), "ms": ms})
            except BaseException as e:
                ms = (time.perf_counter() - t0) * 1000
                outputs.append({"error": f"{type(e).__name__}: {e}", "ms": ms})
        return json.dumps({"ok": True, "outputs": outputs, "stdout": out.getvalue()[:10000]})
    finally:
        sys.stdout = sys.__stdout__
`

const post = (m: WorkerMessage) => self.postMessage(m)

const ready: Promise<Pyodide> = (async () => {
  const mod = await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)
  const py: Pyodide = await mod.loadPyodide({ indexURL: PYODIDE_URL })
  py.runPython(HARNESS)
  post({ type: 'ready' })
  return py
})()

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  const py = await ready
  const { code, functionName, tests } = e.data
  try {
    const json = py.globals.get('__meetcode_run')(code, functionName, JSON.stringify(tests))
    post({ type: 'result', ...JSON.parse(json) })
  } catch (err) {
    post({ type: 'result', ok: false, error: String(err), stdout: '' })
  }
}
