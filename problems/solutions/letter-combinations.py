def letter_combinations(digits):
    if not digits:
        return []
    keys = {'2': 'abc', '3': 'def', '4': 'ghi', '5': 'jkl', '6': 'mno', '7': 'pqrs', '8': 'tuv', '9': 'wxyz'}
    out = []
    def go(i, s):
        if i == len(digits):
            out.append(s)
            return
        for ch in keys[digits[i]]:
            go(i + 1, s + ch)
    go(0, '')
    return out
