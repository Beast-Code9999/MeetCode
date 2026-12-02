from collections import deque
def walls_and_gates(rooms):
    INF = 2147483647
    m, n = len(rooms), len(rooms[0]) if rooms else 0
    q = deque((r, c) for r in range(m) for c in range(n) if rooms[r][c] == 0)
    while q:
        r, c = q.popleft()
        for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= rr < m and 0 <= cc < n and rooms[rr][cc] == INF:
                rooms[rr][cc] = rooms[r][c] + 1
                q.append((rr, cc))
