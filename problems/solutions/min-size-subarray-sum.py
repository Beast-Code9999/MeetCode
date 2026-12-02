def min_subarray_len(target, nums):
    start = s = 0
    best = float('inf')
    for i, x in enumerate(nums):
        s += x
        while s >= target:
            best = min(best, i - start + 1)
            s -= nums[start]
            start += 1
    return 0 if best == float('inf') else best
