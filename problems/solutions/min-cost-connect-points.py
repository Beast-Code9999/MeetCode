import heapq
def min_cost_connect_points(points):
    n = len(points)
    seen, heap, total = set(), [(0, 0)], 0
    while len(seen) < n:
        cost, i = heapq.heappop(heap)
        if i in seen:
            continue
        seen.add(i)
        total += cost
        xi, yi = points[i]
        for j in range(n):
            if j not in seen:
                heapq.heappush(heap, (abs(xi - points[j][0]) + abs(yi - points[j][1]), j))
    return total
