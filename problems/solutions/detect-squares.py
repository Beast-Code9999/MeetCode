from collections import Counter
class DetectSquares:
    def __init__(self):
        self.pts = Counter()

    def add(self, point):
        self.pts[tuple(point)] += 1

    def count(self, point):
        x, y = point
        total = 0
        for (px, py), c in list(self.pts.items()):
            if abs(px - x) == abs(py - y) and px != x:
                total += c * self.pts.get((x, py), 0) * self.pts.get((px, y), 0)
        return total
