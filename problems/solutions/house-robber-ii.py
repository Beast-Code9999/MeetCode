def rob_circle(nums):
    def line(xs):
        a = b = 0
        for x in xs:
            a, b = b, max(b, a + x)
        return b
    if len(nums) == 1:
        return nums[0]
    return max(line(nums[1:]), line(nums[:-1]))
