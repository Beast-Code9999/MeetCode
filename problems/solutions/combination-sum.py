def combination_sum(candidates, target):
    out, cur = [], []
    def go(i, left):
        if left == 0:
            out.append(cur[:])
            return
        if i == len(candidates) or left < 0:
            return
        cur.append(candidates[i]); go(i, left - candidates[i]); cur.pop()
        go(i + 1, left)
    go(0, target)
    return out
