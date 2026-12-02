#!/usr/bin/env python3
"""Verify every problem (SPEC §27): its reference solution passes every test through the real judge
(src/runners/harness.py, the same code Pyodide runs in the browser), and the problem page is complete.

  python3 scripts/verify-problems.py            # all problems
  python3 scripts/verify-problems.py two-sum    # just these
"""
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.setrecursionlimit(10000)
harness = {}
exec(open(os.path.join(ROOT, "src/runners/harness.py")).read(), harness)
run = harness["__meetcode_run"]

TOPICS = ["arrays-hashing", "two-pointers", "stack", "sliding-window", "binary-search", "linked-list", "trees", "tries",
          "heap", "backtracking", "graphs", "advanced-graphs", "1d-dp", "2d-dp", "greedy", "intervals", "math-geometry",
          "bit-manipulation"]
hints = json.load(open(os.path.join(ROOT, "problems/hints.json")))


def key(v):
    return json.dumps(v, sort_keys=True)


def normalize(v, mode):
    if mode not in ("any-order", "any-order-nested") or not isinstance(v, list):
        return v
    if mode == "any-order-nested":
        v = [sorted(x, key=key) if isinstance(x, list) else x for x in v]
    return sorted(v, key=key)


def valid_topo(actual, expected, inp):
    n, pre = inp
    if not isinstance(actual, list) or not isinstance(expected, list):
        return False
    if not expected:
        return actual == []
    if sorted(actual) != list(range(n)):
        return False
    at = {c: i for i, c in enumerate(actual)}
    return all(at[b] < at[a] for a, b in pre)


def alien_rules(words):
    letters, edges = set(''.join(words)), []
    for a, b in zip(words, words[1:]):
        j = 0
        while j < len(a) and j < len(b) and a[j] == b[j]:
            j += 1
        if j < len(a) and j < len(b):
            edges.append((a[j], b[j]))
        elif len(a) > len(b):
            return letters, edges, False
    return letters, edges, True


def valid_alien(actual, expected, inp):
    if not isinstance(actual, str):
        return False
    if expected == "":
        return actual == ""
    letters, edges, _ = alien_rules(inp[0])
    if len(actual) != len(letters) or set(actual) != letters:
        return False
    return all(actual.index(x) < actual.index(y) for x, y in edges)


def judge(actual, expected, mode, inp):
    if mode == "topo-order":
        return valid_topo(actual, expected, inp)
    if mode == "alien-order":
        return valid_alien(actual, expected, inp)
    if mode == "longest-palindrome":
        return isinstance(actual, str) and len(actual) == len(expected) and actual in inp[0] and actual == actual[::-1]
    return equal(normalize(actual, mode), normalize(expected, mode))


def equal(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b if isinstance(a, bool) and isinstance(b, bool) else False
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b or abs(a - b) <= 1e-9 * max(1, abs(a), abs(b))
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(equal(a[k], b[k]) for k in a)
    return a == b


def js_name(s):
    return re.sub(r"_([a-z0-9])", lambda m: m.group(1).upper(), s)


def check(path):
    p = json.load(open(path))
    pid = os.path.basename(path)[:-5]
    errs = []
    need = ["id", "title", "difficulty", "topic", "description", "examples", "constraints", "functionName", "starterCode", "tests", "params", "pattern"]
    errs += [f"missing {k}" for k in need if not p.get(k)]
    if p.get("id") != pid:
        errs.append("id does not match the file name")
    if p.get("topic") not in TOPICS:
        errs.append(f"unknown topic {p.get('topic')}")
    if p.get("difficulty") not in ("Easy", "Medium", "Hard"):
        errs.append("bad difficulty")
    spec = p.get("spec", {})
    kind = spec.get("kind", "function")
    tests = p.get("tests", [])
    if len(tests) < (4 if kind != "function" else 6):
        errs.append(f"only {len(tests)} tests")
    if len({key(t) for t in tests}) != len(tests):
        errs.append("duplicate tests")
    for i, ex in enumerate(p.get("examples", [])):
        if not (0 <= ex.get("test", -1) < len(tests)):
            errs.append(f"example {i} points at a missing test")
    if kind == "function":
        for i, t in enumerate(tests):
            if len(t["input"]) != len(p.get("params", [])):
                errs.append(f"test {i} has {len(t['input'])} args, params has {len(p.get('params', []))}")
                break
    fn = p.get("functionName", "")
    py, js = p.get("starterCode", {}).get("python", ""), p.get("starterCode", {}).get("javascript", "")
    if kind == "function":
        if f"def {fn}(" not in py:
            errs.append("python starter is missing def " + fn)
        if f"function {js_name(fn)}(" not in js and f"{js_name(fn)} =" not in js:
            errs.append("javascript starter is missing " + js_name(fn))
    elif f"class {fn}" not in py or f"class {fn}" not in js:
        errs.append("starter code is missing class " + fn)
    if re.search(r'\{\s*"?val"?\s*:', p.get("description", "")):
        errs.append("description still shows dict nodes")
    if pid not in hints:
        errs.append("no hint in hints.json")
    sol_path = os.path.join(ROOT, "problems/solutions", pid + ".py")
    if not os.path.exists(sol_path):
        errs.append("no reference solution")
    else:
        res = json.loads(run(open(sol_path).read(), fn, json.dumps(tests), json.dumps(spec)))
        if not res["ok"]:
            errs.append("reference solution crashed: " + res["error"][-300:])
        else:
            mode = p.get("compare", "exact")
            for i, (t, o) in enumerate(zip(tests, res["outputs"])):
                if "error" in o:
                    errs.append(f"test {i}: reference raised {o['error']}")
                elif not judge(o["actual"], t["expected"], mode, t["input"]):
                    errs.append(f"test {i}: expected {json.dumps(t['expected'])[:120]} but reference gave {json.dumps(o['actual'])[:120]}")
    return pid, p, errs


def main():
    only = set(sys.argv[1:])
    files = [f for f in sorted(glob.glob(os.path.join(ROOT, "problems/*.json"))) if not f.endswith(("hints.json", "quests.json"))]
    bad, seen_order, counts = 0, {}, {}
    for f in files:
        pid = os.path.basename(f)[:-5]
        if only and pid not in only:
            continue
        pid, p, errs = check(f)
        counts[p.get("topic")] = counts.get(p.get("topic"), 0) + 1
        o = (p.get("topic"), p.get("order"))
        if o in seen_order:
            errs.append(f"order clashes with {seen_order[o]}")
        seen_order[o] = pid
        if errs:
            bad += 1
            print(f"✗ {pid}")
            for e in errs:
                print("    " + e)
    total = len(only) if only else len(files)
    print(f"\n{total - bad}/{total} problems verified" + ("" if only else "  · " + ", ".join(f"{t}: {counts.get(t, 0)}" for t in TOPICS)))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
