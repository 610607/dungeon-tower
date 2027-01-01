"""控制台样机（#343）：在已打好的 dist/native.html 上换一份 Godot 包，再嵌入机台底图。

底图不进仓库，用 --art 指定目录；--save 指定开局存档。样机用自己的存档键，不碰正式存档。
"""
import argparse
import base64
import gzip
import json
import re
from pathlib import Path

import godot_build

ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("--art", type=Path, required=True)
ap.add_argument("--save", type=Path, default=ROOT / "web/preview/late.save")
ap.add_argument("--base", type=Path, default=ROOT / "dist/native.html")
ap.add_argument("--out", type=Path, default=ROOT / "dist/machine.html")
a = ap.parse_args()
godot_build.export()
page = a.base.read_text()
pack = base64.b64encode(gzip.compress((godot_build.OUT / "tower.pck").read_bytes(), 9, mtime=0)).decode()
page, n = re.subn(r'("tower\.pck": ")[^"]+', lambda m: m[1] + pack, page)
assert n == 1, n
key = '"dicheng-table-v1"'
assert page.count("const source = " + key) == 1
page = page.replace("const source = " + key, 'const source = "dicheng-machine-v1"')
art = {p.stem: base64.b64encode(p.read_bytes()).decode() for p in sorted(a.art.glob("*.webp"))}
boot = ("window.TowerMachineArt=" + json.dumps(art) + ";try{const k='dicheng-machine-v1';"
        "if(!localStorage.getItem(k))localStorage.setItem(k," + json.dumps(a.save.read_text()).replace("</", "<\\/") + ")}catch{}")
page = page.replace("<canvas id=\"game\"", "<title>地下城控制台样机</title><meta name=\"claude:search\" content=\"像素风地下城卡牌游戏的可玩样机。整个界面是一台石头和黄铜做的控制台：观察窗看战斗，卡牌插在石槽里，拉杆换层，抽屉是仓库，炉子分解，压机合成。点和拖都能操作。\"><script>" + boot + "</script><canvas id=\"game\"", 1)
a.out.write_text(page)
print(a.out, a.out.stat().st_size)
