def is_valid_bst(root):
    def ok(n, lo, hi):
        if not n:
            return True
        return lo < n.val < hi and ok(n.left, lo, n.val) and ok(n.right, n.val, hi)
    return ok(root, float('-inf'), float('inf'))
