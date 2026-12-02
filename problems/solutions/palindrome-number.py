def is_palindrome(x):
    if x < 0:
        return False
    rev, y = 0, x
    while y:
        rev = rev * 10 + y % 10
        y //= 10
    return rev == x
