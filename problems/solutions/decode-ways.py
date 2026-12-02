def num_decodings(s):
    a, b = 1, 0 if s[0] == '0' else 1
    for i in range(1, len(s)):
        cur = b if s[i] != '0' else 0
        if 10 <= int(s[i - 1:i + 1]) <= 26:
            cur += a
        a, b = b, cur
    return b
