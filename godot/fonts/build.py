"""把 Fusion Pixel 简体的 8、10、12 像素三种字裁成界面用到的字，存成 Godot 资源 px8.res、px10.res、px12.res。

用法（仓库根目录，要 fonttools、brotli 和 Godot 4.7.2）：
  npm pack @vp-tw/cjk-web-fonts-fusion-pixel-font，解开后
  python3 godot/fonts/build.py <解开的 package 目录>
改了 locales/zh.json 或内容表里的字以后重跑。--check 只查有没有缺字，不要字体包。
字体来自 https://github.com/TakWolf/fusion-pixel-font（OFL 1.1，许可见 web/fonts/OFL.txt）。裁过的字体按许可改名 Tower Pixel。
"""
import gzip, json, subprocess, sys, tempfile
from pathlib import Path
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SIZES = (8, 10, 12)
MARKS = "×→←↑↓·…—–“”‘’「」【】（）：；，。、！？％＋－＝／★☆◆◇■□▲△▾▸▴◂▶●○✓✗✕Ⅱ"


def used():
    with gzip.open(ROOT/"web/company48/library.json.gz") as f:
        text = json.dumps(json.load(f)["cast"], ensure_ascii=False)
    for name in ("locales/zh.json", "web/company48/people.json", "content/tower.json"):
        text += json.dumps(json.loads((ROOT/name).read_text()), ensure_ascii=False)
    return {ord(c) for c in text+MARKS if c > "~"} | set(range(0x20, 0x7f))


def check():
    have = set(json.loads((HERE/"chars.json").read_text()))
    lost = sorted(chr(c) for c in used() if chr(c) not in have)
    if lost:
        raise SystemExit("像素字缺字，重跑 godot/fonts/build.py：" + "".join(lost))
    print(f"像素字齐全：{len(have)} 个")


def build(package):
    want, common = used(), None
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        for size in SIZES:
            left, parts = set(want), []
            for p in sorted((package/f"dist/{size}px/proportional/zh_hans").glob("*.woff2")):
                f = TTFont(p)
                valid = left & f.getBestCmap().keys()
                if not valid:
                    continue
                left -= valid
                opts = subset.Options()
                opts.layout_features = []
                s = subset.Subsetter(opts)
                s.populate(unicodes=valid)
                s.subset(f)
                f.flavor = None
                parts.append(str(tmp/f"{size}-{len(parts)}.ttf"))
                f.save(parts[-1])
            print(size, "缺", "".join(map(chr, sorted(left))) or "无")
            out = Merger().merge(parts)
            for r in out["name"].names:
                r.string = r.toUnicode().replace("Fusion", "Tower")
            out.recalcTimestamp = False
            out.save(tmp/f"px{size}.ttf")
            have = set(out.getBestCmap())
            common = have if common is None else common & have
        subprocess.run(["godot", "--headless", "--path", str(ROOT/"godot"), "-s", "res://fonts/pack.gd", "--", str(tmp)], check=True)
    (HERE/"chars.json").write_text(json.dumps("".join(map(chr, sorted(common | (want - common)))), ensure_ascii=False)+"\n")


if __name__ == "__main__":
    check() if sys.argv[1:] == ["--check"] else build(Path(sys.argv[1]))
