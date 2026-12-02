def num_islands(grid):
    m, n = len(grid), len(grid[0])
    seen = set()
    def sink(r, c):
        stack = [(r, c)]
        while stack:
            r, c = stack.pop()
            if 0 <= r < m and 0 <= c < n and grid[r][c] == '1' and (r, c) not in seen:
                seen.add((r, c))
                stack += [(r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)]
    count = 0
    for r in range(m):
        for c in range(n):
            if grid[r][c] == '1' and (r, c) not in seen:
                count += 1
                sink(r, c)
    return count
