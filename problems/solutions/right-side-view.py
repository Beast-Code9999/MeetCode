from collections import deque
def right_side_view(root):
    out, q = [], deque([root] if root else [])
    while q:
        for i in range(len(q)):
            n = q.popleft()
            if n.left: q.append(n.left)
            if n.right: q.append(n.right)
        out.append(n.val)
    return out
