def longest_common_prefix(strs):
    out = []
    for chars in zip(*strs):
        if len(set(chars)) != 1:
            break
        out.append(chars[0])
    return ''.join(out)
