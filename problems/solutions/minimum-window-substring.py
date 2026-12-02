from collections import Counter
def min_window(s, t):
    need = Counter(t)
    missing = len(t)
    start, best = 0, (0, float('inf'))
    for i, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1
        if missing == 0:
            while need[s[start]] < 0:
                need[s[start]] += 1
                start += 1
            if i - start < best[1] - best[0]:
                best = (start, i)
            need[s[start]] += 1
            missing += 1
            start += 1
    return '' if best[1] == float('inf') else s[best[0]:best[1] + 1]
