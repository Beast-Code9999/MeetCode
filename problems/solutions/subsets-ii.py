def subsets_with_dup(nums):
    nums = sorted(nums)
    out, cur = [], []
    def go(i):
        out.append(cur[:])
        for j in range(i, len(nums)):
            if j > i and nums[j] == nums[j - 1]:
                continue
            cur.append(nums[j]); go(j + 1); cur.pop()
    go(0)
    return out
