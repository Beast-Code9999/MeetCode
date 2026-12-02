from collections import Counter
def check_inclusion(s1, s2):
    k = len(s1)
    need, win = Counter(s1), Counter(s2[:k])
    if win == need:
        return True
    for i in range(k, len(s2)):
        win[s2[i]] += 1
        win[s2[i - k]] -= 1
        if win[s2[i - k]] == 0:
            del win[s2[i - k]]
        if win == need:
            return True
    return False
