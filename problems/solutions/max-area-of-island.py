def max_area_of_island(grid):
    m, n = len(grid), len(grid[0])
    seen = set()
    def area(r, c):
        if not (0 <= r < m and 0 <= c < n) or grid[r][c] == 0 or (r, c) in seen:
            return 0
        seen.add((r, c))
        return 1 + area(r + 1, c) + area(r - 1, c) + area(r, c + 1) + area(r, c - 1)
    return max(area(r, c) for r in range(m) for c in range(n))
