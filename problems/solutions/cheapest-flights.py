def find_cheapest_price(n, flights, src, dst, k):
    INF = float('inf')
    price = [INF] * n
    price[src] = 0
    for _ in range(k + 1):
        nxt = price[:]
        for a, b, p in flights:
            if price[a] + p < nxt[b]:
                nxt[b] = price[a] + p
        price = nxt
    return -1 if price[dst] == INF else price[dst]
