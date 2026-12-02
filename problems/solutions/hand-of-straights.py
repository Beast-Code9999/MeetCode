from collections import Counter
def is_n_straight_hand(hand, group_size):
    if len(hand) % group_size:
        return False
    count = Counter(hand)
    for x in sorted(count):
        k = count[x]
        if k:
            for v in range(x, x + group_size):
                if count[v] < k:
                    return False
                count[v] -= k
    return True
