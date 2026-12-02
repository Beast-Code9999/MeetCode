class Codec:
    def serialize(self, root):
        out = []
        def dfs(n):
            if not n:
                out.append('N')
                return
            out.append(str(n.val))
            dfs(n.left)
            dfs(n.right)
        dfs(root)
        return ','.join(out)

    def deserialize(self, data):
        vals = iter(data.split(','))
        def build():
            v = next(vals)
            if v == 'N':
                return None
            n = TreeNode(int(v))
            n.left = build()
            n.right = build()
            return n
        return build()
