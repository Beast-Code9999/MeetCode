from collections import defaultdict
def subarray_sum(nums, k):
    count = defaultdict(int)
    count[0] = 1
    total = ans = 0
    for x in nums:
        total += x
        ans += count[total - k]
        count[total] += 1
    return ans
