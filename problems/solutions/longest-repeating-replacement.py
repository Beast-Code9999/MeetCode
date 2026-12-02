from collections import defaultdict
def character_replacement(s, k):
    count = defaultdict(int)
    start = top = best = 0
    for i, ch in enumerate(s):
        count[ch] += 1
        top = max(top, count[ch])
        while i - start + 1 - top > k:
            count[s[start]] -= 1
            start += 1
        best = max(best, i - start + 1)
    return best
