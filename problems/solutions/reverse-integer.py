def reverse(x):
    sign = -1 if x < 0 else 1
    r = int(str(abs(x))[::-1]) * sign
    return r if -2 ** 31 <= r <= 2 ** 31 - 1 else 0
