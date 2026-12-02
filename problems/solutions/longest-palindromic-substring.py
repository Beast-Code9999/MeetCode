def longest_palindrome(s):
    best = s[0]
    for c in range(2 * len(s) - 1):
        i, j = c // 2, c // 2 + c % 2
        while i >= 0 and j < len(s) and s[i] == s[j]:
            i, j = i - 1, j + 1
        if j - i - 1 > len(best):
            best = s[i + 1:j]
    return best
