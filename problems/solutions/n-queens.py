def solve_n_queens(n):
    out, cols, d1, d2 = [], set(), set(), set()
    board = [['.'] * n for _ in range(n)]
    def go(r):
        if r == n:
            out.append([''.join(row) for row in board])
            return
        for c in range(n):
            if c in cols or r - c in d1 or r + c in d2:
                continue
            cols.add(c); d1.add(r - c); d2.add(r + c); board[r][c] = 'Q'
            go(r + 1)
            cols.remove(c); d1.remove(r - c); d2.remove(r + c); board[r][c] = '.'
    go(0)
    return out
