def clone_graph(node):
    copies = {}
    def clone(n):
        if n in copies:
            return copies[n]
        c = Node(n.val)
        copies[n] = c
        c.neighbors = [clone(m) for m in n.neighbors]
        return c
    return clone(node) if node else None
