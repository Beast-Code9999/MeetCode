from bisect import bisect_right
class TimeMap:
    def __init__(self):
        self.times, self.vals = {}, {}

    def set(self, key, value, timestamp):
        self.times.setdefault(key, []).append(timestamp)
        self.vals.setdefault(key, []).append(value)

    def get(self, key, timestamp):
        i = bisect_right(self.times.get(key, []), timestamp)
        return self.vals[key][i - 1] if i else ''
