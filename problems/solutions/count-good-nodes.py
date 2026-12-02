def good_nodes(root):
    def dfs(n, hi):
        if not n:
            return 0
        good = n.val >= hi
        hi = max(hi, n.val)
        return good + dfs(n.left, hi) + dfs(n.right, hi)
    return dfs(root, root.val)
