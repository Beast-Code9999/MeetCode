def permute(nums):
    out, cur, used = [], [], [False] * len(nums)
    def go():
        if len(cur) == len(nums):
            out.append(cur[:])
            return
        for i, x in enumerate(nums):
            if not used[i]:
                used[i] = True; cur.append(x)
                go()
                used[i] = False; cur.pop()
    go()
    return out
