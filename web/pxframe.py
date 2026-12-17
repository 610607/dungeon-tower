"""像素边框（#77）：按钮和页签的九宫格边框，按像素画好，打包时生成成样式变量。
每个框 12×12：1 像素黑描边、切角、上沿高光、下沿厚底。不存图片，这里就是源。"""
import base64, struct, zlib

N = 12


def _png(px):
    raw = b"".join(b"\x00" + bytes(c for p in row for c in p) for row in px)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", N, N, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def _rgb(s):
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def frame(out, hi, face, lo, deep, bot=2, cut=2):
    """out 描边，hi 上沿高光，face 面，lo 下沿暗线，deep 厚底；bot 厚底几行；cut 切角几级。"""
    out, hi, face, lo, deep = map(_rgb, (out, hi, face, lo, deep))

    def inside(x, y, c):
        if not (0 <= x < N and 0 <= y < N):
            return False
        return all(abs(x - cx) + abs(y - cy) >= c for cx in (0, N - 1) for cy in (0, N - 1))

    px = [[(0, 0, 0, 0)] * N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            if not inside(x, y, cut):
                continue
            if not all(inside(x + dx, y + dy, cut) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                px[y][x] = out
            elif y >= N - 1 - bot:
                px[y][x] = deep
            elif y == 1 or (y == 2 and x in (1, N - 2)):
                px[y][x] = hi
            elif y == N - 2 - bot:
                px[y][x] = lo
            else:
                px[y][x] = face
    # 九宫格四角保留锻痕与包边，中央拉伸区保持纯色。
    if bot:
        for y in range(3, N - 2 - bot):
            px[y][1], px[y][-2] = hi, lo
        for x in (2, N - 3):
            px[2][x] = deep
            px[-4][x] = hi
        for x in (3, N - 4):
            px[-3][x] = lo
            px[1][x] = face
    return "url(data:image/png;base64," + base64.b64encode(_png(px)).decode() + ")"


FRAMES = {
    "stone": frame("0a1019", "91aaab", "48646c", "30444f", "1b2d38"),
    "gold": frame("2a1a08", "ffe9a8", "ffc94a", "d99a2a", "8a5a10"),
    "crim": frame("2a0a12", "e68c65", "ad3535", "852633", "551d2b"),
    "panel": frame("0a1019", "48646c", "2d434e", "22323b", "10212b"),
    # 凹下去的：不可用、没选中的页签。上沿是暗线，没有厚底
    "off": frame("0a1019", "15202a", "1b2d38", "1b2d38", "22323b", bot=0),
    "well": frame("0a1019", "0a1019", "11212b", "11212b", "283d46", bot=0),
}


def css():
    return ":root { " + " ".join(f"--bf-{k}:{v};" for k, v in FRAMES.items()) + " }\n"
