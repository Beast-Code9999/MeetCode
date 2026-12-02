import heapq
def swim_in_water(grid):
    n = len(grid)
    heap, seen = [(grid[0][0], 0, 0)], {(0, 0)}
    while heap:
        t, r, c = heapq.heappop(heap)
        if (r, c) == (n - 1, n - 1):
            return t
        for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= rr < n and 0 <= cc < n and (rr, cc) not in seen:
                seen.add((rr, cc))
                heapq.heappush(heap, (max(t, grid[rr][cc]), rr, cc))
