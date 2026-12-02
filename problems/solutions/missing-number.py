def missing_number(nums):
    out = len(nums)
    for i, x in enumerate(nums):
        out ^= i ^ x
    return out
