def pacific_atlantic(heights):
    m, n = len(heights), len(heights[0])
    def reach(starts):
        seen, stack = set(starts), list(starts)
        while stack:
            r, c = stack.pop()
            for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= rr < m and 0 <= cc < n and (rr, cc) not in seen and heights[rr][cc] >= heights[r][c]:
                    seen.add((rr, cc))
                    stack.append((rr, cc))
        return seen
    pac = reach([(0, c) for c in range(n)] + [(r, 0) for r in range(m)])
    atl = reach([(m - 1, c) for c in range(n)] + [(r, n - 1) for r in range(m)])
    return [[r, c] for r, c in sorted(pac & atl)]
