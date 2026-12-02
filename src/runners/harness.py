# MeetCode Python test harness. Runs in Pyodide (browser) AND in scripts/verify-problems.py (reference
# solutions), so both judge code exactly the same way. Mirrors LeetCode: ListNode / TreeNode / Node are
# predefined, tests store LeetCode-style arrays, design problems are classes driven by (ops, args).
import json, sys, io, time, copy, traceback
from collections import deque


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

    def __repr__(self):
        return f"ListNode({self.val})"


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

    def __repr__(self):
        return f"TreeNode({self.val})"


class Node:
    """Graph node (val, neighbors) and random-pointer list node (val, next, random)."""

    def __init__(self, val=0, neighbors=None, next=None, random=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []
        self.next = next
        self.random = random

    def __repr__(self):
        return f"Node({self.val})"


LIMIT = 200000  # guards against accidental cycles when reading results back


def _to_list(a):
    dummy = cur = ListNode()
    for v in a:
        cur.next = ListNode(v)
        cur = cur.next
    return dummy.next


def _from_list(h):
    out = []
    while h is not None and len(out) < LIMIT:
        out.append(h.val)
        h = h.next
    return out


def _to_cycle(pair):
    vals, pos = pair
    head = _to_list(vals)
    if pos >= 0 and head:
        tail, target, i, cur = None, None, 0, head
        while cur:
            if i == pos:
                target = cur
            tail, cur, i = cur, cur.next, i + 1
        tail.next = target
    return head


def _to_tree(a):
    if not a or a[0] is None:
        return None
    root = TreeNode(a[0])
    q, i = deque([root]), 1
    while q and i < len(a):
        node = q.popleft()
        if i < len(a) and a[i] is not None:
            node.left = TreeNode(a[i])
            q.append(node.left)
        i += 1
        if i < len(a) and a[i] is not None:
            node.right = TreeNode(a[i])
            q.append(node.right)
        i += 1
    return root


def _from_tree(root):
    out, q = [], deque([root])
    while q and len(out) < LIMIT:
        n = q.popleft()
        if n is None:
            out.append(None)
            continue
        out.append(n.val)
        q.append(n.left)
        q.append(n.right)
    while out and out[-1] is None:
        out.pop()
    return out


def _to_random(a):
    nodes = [Node(v) for v, _ in a]
    for i, (_, r) in enumerate(a):
        if i + 1 < len(nodes):
            nodes[i].next = nodes[i + 1]
        nodes[i].random = nodes[r] if r is not None else None
    return nodes[0] if nodes else None


def _from_random(h):
    order, idx, cur = [], {}, h
    while cur is not None and len(order) < LIMIT:
        idx[id(cur)] = len(order)
        order.append(cur)
        cur = cur.next
    return [[n.val, idx.get(id(n.random)) if n.random is not None else None] for n in order]


def _to_graph(adj):
    if not adj:
        return None
    nodes = [Node(i + 1) for i in range(len(adj))]
    for i, ns in enumerate(adj):
        nodes[i].neighbors = [nodes[j - 1] for j in ns]
    return nodes[0]


def _from_graph(node):
    if node is None:
        return []
    seen, q = {node.val: node}, deque([node])
    while q:
        n = q.popleft()
        for m in n.neighbors:
            if m.val not in seen:
                seen[m.val] = m
                q.append(m)
    return [[m.val for m in seen[v].neighbors] for v in range(1, max(seen) + 1) if v in seen]


CONV_IN = {"lists": lambda a: [_to_list(x) for x in a], "list": _to_list, "tree": _to_tree, "cycle-list": _to_cycle, "random-list": _to_random, "graph": _to_graph}
CONV_OUT = {"list": _from_list, "tree": _from_tree, "random-list": _from_random, "graph": _from_graph}


def _plain(v):
    return json.loads(json.dumps(v, default=str))


def _call(ns, fname, spec, inp):
    """Run one test; returns the value to compare (already converted back to plain JSON)."""
    kind = spec.get("kind", "function")
    if kind == "design":
        cls = ns.get(fname)
        if not isinstance(cls, type):
            raise NameError(f'class "{fname}" is not defined')
        ops, args = inp
        obj = cls(*args[0])
        out = [None]
        for op, a in zip(ops[1:], args[1:]):
            r = getattr(obj, op)(*a)
            out.append(_plain(r))
        return out
    if kind == "codec":
        cls = ns.get(fname)
        if not isinstance(cls, type):
            raise NameError(f'class "{fname}" is not defined')
        if spec.get("of") == "strings":  # Encode and Decode Strings
            data = cls().encode(list(inp[0]))
            if not isinstance(data, str):
                raise TypeError("encode() must return a single string")
            return _plain(cls().decode(data))
        data = cls().serialize(_to_tree(inp[0]))
        if not isinstance(data, str):
            raise TypeError("serialize() must return a string")
        return _from_tree(cls().deserialize(data))
    fn = ns.get(fname)
    if not callable(fn):
        raise NameError(f'function "{fname}" is not defined')
    types = spec.get("args") or []
    args = [CONV_IN[t](a) if t in CONV_IN else a for t, a in zip(types + [None] * len(inp), inp)]
    for i, t in enumerate(types):  # "tree-node": the node of the tree (argument 0) holding this value, as LeetCode passes p and q
        if t == "tree-node" and i < len(args):
            want, stack, found = args[i], [args[0]], None
            while stack and found is None:
                n = stack.pop()
                if n is not None:
                    found = n if n.val == want else None
                    stack += [n.left, n.right]
            args[i] = found
    r = fn(*args)
    if "inPlace" in spec:
        i = spec["inPlace"]
        t = types[i] if i < len(types) else None
        return _plain(CONV_OUT[t](args[i]) if t in CONV_OUT else args[i])
    ret = spec.get("returns")
    if ret == "node-val":  # e.g. LCA: return the node; we compare its value
        return None if r is None else _plain(r.val)
    return _plain(CONV_OUT[ret](r) if ret in CONV_OUT else r)


def __meetcode_run(code, fname, tests_json, spec_json="{}"):
    out = io.StringIO()
    sys.stdout = out
    try:
        ns = {"__name__": "__solution__", "ListNode": ListNode, "TreeNode": TreeNode, "Node": Node}
        try:
            from typing import List, Optional, Dict, Set, Tuple  # LeetCode-style annotations just work
            ns.update(List=List, Optional=Optional, Dict=Dict, Set=Set, Tuple=Tuple)
            exec(compile(code, "solution.py", "exec"), ns)
        except BaseException:
            return json.dumps({"ok": False, "error": traceback.format_exc(limit=-1), "stdout": out.getvalue()[:10000]})
        spec = json.loads(spec_json)
        outputs = []
        for t in json.loads(tests_json):
            inp = copy.deepcopy(t["input"])
            t0 = time.perf_counter()
            try:
                r = _call(ns, fname, spec, inp)
                outputs.append({"actual": r, "ms": (time.perf_counter() - t0) * 1000})
            except RecursionError:
                outputs.append({"error": "RecursionError: maximum recursion depth exceeded (infinite recursion?)", "ms": (time.perf_counter() - t0) * 1000})
            except BaseException as e:
                outputs.append({"error": f"{type(e).__name__}: {e}", "ms": (time.perf_counter() - t0) * 1000})
        return json.dumps({"ok": True, "outputs": outputs, "stdout": out.getvalue()[:10000]})
    finally:
        sys.stdout = sys.__stdout__
