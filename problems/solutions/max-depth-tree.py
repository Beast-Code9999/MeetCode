def max_depth(root):
    return 0 if not root else 1 + max(max_depth(root.left), max_depth(root.right))
