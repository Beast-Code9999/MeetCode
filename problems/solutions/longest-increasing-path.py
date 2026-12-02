from functools import lru_cache
def longest_increasing_path(matrix):
    m, n = len(matrix), len(matrix[0])
    @lru_cache(maxsize=None)
    def best(r, c):
        v = matrix[r][c]
        return 1 + max([best(rr, cc) for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1))
                        if 0 <= rr < m and 0 <= cc < n and matrix[rr][cc] > v] or [0])
    return max(best(r, c) for r in range(m) for c in range(n))
