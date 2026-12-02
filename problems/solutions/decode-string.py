def decode_string(s):
    st, cur, k = [], '', 0
    for ch in s:
        if ch.isdigit():
            k = k * 10 + int(ch)
        elif ch == '[':
            st.append((cur, k))
            cur, k = '', 0
        elif ch == ']':
            prev, n = st.pop()
            cur = prev + cur * n
        else:
            cur += ch
    return cur
