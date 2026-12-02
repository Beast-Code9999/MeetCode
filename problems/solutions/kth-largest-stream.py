import heapq
class KthLargest:
    def __init__(self, k, nums):
        self.k, self.h = k, sorted(nums)[-k:] if k else []
        heapq.heapify(self.h)

    def add(self, val):
        heapq.heappush(self.h, val)
        if len(self.h) > self.k:
            heapq.heappop(self.h)
        return self.h[0]
