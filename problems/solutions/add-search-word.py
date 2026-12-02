class WordDictionary:
    def __init__(self):
        self.root = {}

    def addWord(self, word):
        node = self.root
        for ch in word:
            node = node.setdefault(ch, {})
        node['$'] = True

    def search(self, word):
        def dfs(node, i):
            if i == len(word):
                return '$' in node
            if word[i] == '.':
                return any(dfs(child, i + 1) for k, child in node.items() if k != '$')
            return word[i] in node and dfs(node[word[i]], i + 1)
        return dfs(self.root, 0)
