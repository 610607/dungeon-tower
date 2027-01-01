import base64, gzip, json, os
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def data_uri(path):
    with open(path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode()

import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import court
import godot_build
# 数值表（content/tables/*.csv）是数的源头：打包前先写回 content/tower.json
import subprocess
subprocess.run([sys.executable, os.path.join(ROOT, "content/tables.py"), "push"], check=True)
with open(os.path.join(ROOT, "content/tower.json"), encoding="utf-8") as f:
    data = json.load(f)
liba, libm = court.build(data)
with open(os.path.join(ROOT, "locales/zh.json"), encoding="utf-8") as f:
    loc = json.load(f)
# 规则在 Rust 核心（core/），编成 WebAssembly 压缩后嵌进页面；web/core.js 是界面用的垫片
import subprocess
WASM = os.path.join(ROOT, "core/target/wasm32-unknown-unknown/release/tower.wasm")
if not os.environ.get("TOWER_NO_BUILD"):
    subprocess.run(["cargo", "build", "--quiet", "--release", "--target", "wasm32-unknown-unknown"],
                   cwd=os.path.join(ROOT, "core"), check=True)
with open(WASM, "rb") as f:
    wasm_gz = base64.b64encode(gzip.compress(f.read(), 9, mtime=0)).decode()
with open(os.path.join(ROOT, "web/core.js"), encoding="utf-8") as f:
    engine_js = f.read() + "\nconst TOWER_WASM_GZ = \"" + wasm_gz + "\";\n"
with open(os.path.join(ROOT, "web/template.html"), encoding="utf-8") as f:
    tpl = f.read()

if "--native" in sys.argv:
    if len(sys.argv) != 2:
        raise SystemExit("--native 单独使用")
    import native_build
    godot_build.export()
    native_build.build(data, loc, engine_js, (liba,libm))
    sys.exit(0)

party_code = []
renderers = [arg for arg in ("--pixi", "--canvas", "--godot") if arg in sys.argv]
if len(renderers)>1 or (renderers and ("--company" in sys.argv or "--classic" in sys.argv)):
    raise SystemExit("牌桌构建只能指定一种渲染器")
# 正式入口固定为 Godot，缺少模板时不能覆盖成旧版。
normal = not renderers and "--company" not in sys.argv and "--classic" not in sys.argv
godot = "--godot" in sys.argv or normal
pixi = not godot and "--canvas" not in sys.argv
if godot and not godot_build.installed():
    raise SystemExit("正式牌桌需要 Godot 4.7.2 与匹配的 Web 导出模板，安装方法见 docs/design/78-godot.md")
company = "--company" in sys.argv
dev = "--dev" in sys.argv  # 设计者用的试玩页：倍速常显（#32）

def read(file):
    return file.read_text(encoding="utf-8")

# 美术的图、运行脚本和数据都从美术仓库的成品包取进 web/（node playtest/art.js fetch，art.lock 记提交号）。
# 构建只读 web/。--company 是六人试玩页：独立存档、预设开局（web/preview/），写 dist/company.html。
published = Path(ROOT) / "web/company48"
assets = published
runtime = {name: published / name for name in (
    "standard.js", "skeleton.js", "rig.js", "adapter.js", "assemble.cjs", "dresser.js",
    "portraits.js", "link.js", "stage.js", "stage.css", "people.json", "layout.json")}
preview = Path(ROOT) / "web/preview"

roster = json.loads(read(runtime["people.json"]))
component_layout = json.dumps(json.loads(read(runtime["layout.json"])))
library = gzip.decompress((assets / "library.json.gz").read_bytes()).decode("utf-8")
party_code.append("const six48=(()=>{")
for src in ("standard.js", "skeleton.js", "rig.js", "adapter.js", "assemble.cjs", "dresser.js", "portraits.js"):
    party_code.append(read(runtime[src]))
# 纸娃娃库明文 3 MB 多，占了试玩页一半（12-15 设计者：试玩启动特别慢）。页面里只放压缩包，
# 名录（cast）照旧同步给界面排来客，整份库在 attach 里解压（attach 本来就是异步的，等画布图解码）。
link_js = read(runtime["link.js"])
for old, new in (
    ("const art=__SIX_ART__", "let art={cast:__SIX_CAST__}\n  const artReady=new Response(new Blob([Uint8Array.from(atob(__SIX_ART_GZ__),c=>c.charCodeAt(0))]).stream()"
     ".pipeThrough(new DecompressionStream('gzip'))).json().then(a=>{art=a})"),
    ("const attach=async(native,roster,pixels)=>{", "const attach=async(native,roster,pixels)=>{\n    await artReady"),
):
    if link_js.count(old) != 1:
        raise SystemExit("美术包的 link.js 变了，改一下 build.py 里解压纸娃娃库的那段：" + old)
    link_js = link_js.replace(old, new)
cast = json.dumps(json.loads(library)["cast"], ensure_ascii=False, separators=(",", ":"))
party_code.append(link_js
    .replace("__SIX_CATALOG__", read(assets / "catalog.json"))
    .replace("__SIX_CAST__", cast)
    .replace("__SIX_ART_GZ__", json.dumps(base64.b64encode(gzip.compress(library.encode("utf-8"), 9, mtime=0)).decode()))
    .replace("__SIX_PORTRAITS__", json.dumps(data_uri(assets / "bust-parts.png"))))
party_code.append("})();")
if company:
    loc["ui"].update(json.loads(read(preview / "preview.json")))
    tpl = tpl.replace("dicheng-tower-idle-v5", "dicheng-company48-preview-v1")

for filename in ("party48.js", "party-layer.js"):
    with open(os.path.join(ROOT, "web", filename), encoding="utf-8") as f:
        party_code.append(f.read())

def component(name):
    if godot and name == "card-physics.js":
        return component("godot-paper.js")+"\n"+read(Path(ROOT)/"web/ui"/name)
    with open(os.path.join(ROOT, "web", "ui", name), encoding="utf-8") as f:
        return f.read()

def bundle(names, ext):
    return "\n".join(component(name + ext) for name in names.split())

# Plain script fragments share the closure in template.html. Keep relative script order explicit.
styles = bundle("shell pages dialogs inventory responsive skin court formation collection wardrobe keywords chain", ".css")
scripts = bundle(
    "table atlas wardrobe cells surfaces keywords descriptions muster chain chips card-physics card-motion stage card-face card-sheet inspect feedback hud talents court-panels formation detail workshop "
    "collection settings region navigation card-transfer actions drag rewards reports", ".js")
styles += "\n" + read(runtime["stage.css"])
# 风格规格（#59）放最后，盖过美术包的 stage.css；像素字内嵌进来
font_path = os.path.join(ROOT, "web", "fonts", "fp12.woff2")
import pxframe
import stoneart
styles += "\n" + pxframe.css() + stoneart.css()
styles += "\n" + component("theme.css").replace("__FONT__", "data:font/woff2;base64," + base64.b64encode(open(font_path, "rb").read()).decode())
styles += "\n" + component("surfaces.css") + "\n" + component("muster.css") + "\n" + component("folio.css")
# 美术包的 stage.js（六人试玩页的钩子）还按旧的全局变量名读写界面状态；界面状态收进 ui 以后（#139），
# 打包时把这些名字改写成 ui.xxx。美术仓库改成直接写 ui.xxx 以后删掉这段。
import re
# 存取器写的字段（pick、sel）也算：选中状态收成 selection 以后，pick 是 ui 上的存取器。
UI_KEYS = sorted(set(re.findall(r"^      (?:[gs]et )?(\w+)(?::|\()", component("store.js"), re.M)))
stage_js = re.sub(r"(?<![\w.$'\"])(" + "|".join(UI_KEYS) + r")\b(?!\s*:)", r"ui.\1", read(runtime["stage.js"]))
# 演武面板按六种职业排来客，冒险者 12-14 涨到十二人后第 7 人起没有职业、画不出来：按职业轮。
# 美术仓库修好（art-tools issue 32）以后这行就不再起作用，可以删掉。
stage_js = stage_js.replace("kind:kinds[i]}", "kind:kinds[i%kinds.length]}")
# 图鉴页换成组件以后（#139 第 5 步），“演武”和上阵按钮由 web/pages/team-page.js 的 CrewTools 画，
# 去掉美术包里改写 pages.team 的那段（不然会和组件页叠两份；art-tools issue 33）。美术仓库删掉那段以后这里找不到就跳过。
TEAM_OVERRIDE = re.compile(r"pages\.team = \(\) => \{\n  const body = pageTeam\(\);\n  return \(companyPreview \|\| G\.captureOpen\(\) \? crewControls\(\) : \"\"\)\+body;\n\};\n")
stage_js, n_team = TEAM_OVERRIDE.subn("", stage_js)
if n_team == 0 and "pages.team" in stage_js:
    raise SystemExit("web/build.py：美术包 stage.js 改写 pages.team 的写法变了，图鉴页会叠两份，请对一下 CrewTools")
scripts += "\n" + stage_js
# 部件库（#139 第 3 步）：web/kit/，用 web/vendor/ 里的 Preact + htm
def kit(name):
    with open(os.path.join(ROOT, "web", "kit", name), encoding="utf-8") as f:
        return f.read()
scripts += "\n" + kit("kit.js") + "\n" + kit("preview.js")
# 页面组件（#139 第 4 步起）：web/pages/，用部件库拼，排在部件库后面
for name in ("floor-pane.js", "goal-page.js", "region-page.js", "team-page.js", "chain-page.js", "rune-page.js", "bag-page.js", "here-page.js"):
    with open(os.path.join(ROOT, "web", "pages", name), encoding="utf-8") as f:
        scripts += "\n" + f.read()
styles += "\n" + kit("kit.css") + "\n" + component("table.css") + "\n" + component("detail.css")
with open(os.path.join(ROOT, "web", "vendor", "htm-preact.umd.js"), encoding="utf-8") as f:
    htm_preact = f.read()
if company:
    scripts = read(preview / "start.js") + scripts
height = max(y + h for group in libm.values() for x, y, w, h in group)

table = None
if not company and "--classic" not in sys.argv:
    table = subprocess.check_output(
        [sys.executable, os.path.join(ROOT,"web/card-lab/build.py"),"--table"] + (["--pixi"] if pixi else []) + (["--godot"] if godot else []), encoding="utf-8"
    )
    styles += component("table-host.css")
out = (
    tpl.replace("__PAGES__", scripts)
       .replace("__COMPANY_PREVIEW__", "true" if company else "false")
       .replace("__DEV_BUILD__", "true" if dev else "false")
       .replace("__PORTRAITS_IMG__", json.dumps(data_uri(os.path.join(ROOT, "web", "portraits.png"))))
       .replace("__PORTRAITS__", open(os.path.join(ROOT, "web", "portraits.json"), encoding="utf-8").read())
       .replace("__LATE_SAVE__", json.dumps(open(os.path.join(ROOT, "web", "preview", "late.save"), encoding="utf-8").read()) if dev and os.path.exists(os.path.join(ROOT, "web", "preview", "late.save")) else "null")
       .replace("__ATLAS_HEIGHT__", str(height))
       .replace("__STYLE__", styles)
       .replace("__SKINS__", "")
       .replace("__COMPONENTS__", bundle("targets sparks", ".js"))
       .replace("__STORE__", component("store.js"))
       .replace("__HTM_PREACT__", htm_preact)
       .replace("__ENGINE__", engine_js)
       .replace("__WORKSHOP__", "six48")
       .replace("__PARTY_CODE__", "\n".join(party_code))
       .replace("__PARTY_DATA__", json.dumps(roster, ensure_ascii=False))
       .replace("__PARTY_IMG__", json.dumps(data_uri(os.path.join(ROOT, "web", "party48.png"))))
       .replace("__COURT_IMG__", json.dumps(data_uri(os.path.join(ROOT, "web", "wardrobe48.png"))))
       .replace("__LAYOUT__", component_layout)
       .replace("__FACE_IMG__", json.dumps(data_uri(os.path.join(ROOT, "web", "faces48.png"))))
       .replace("__DATA__", json.dumps(data, ensure_ascii=False))
       .replace("__LOCALE__", json.dumps(loc, ensure_ascii=False))
       .replace("__LIBA__", json.dumps(liba))
       .replace("__LIBM__", json.dumps(libm))
       .replace("__TABLE_HOST__",component("table-host.js") if table else "const cardBridge=null;")
       .replace("__TABLE_SOURCE__",json.dumps(table,ensure_ascii=False).replace("<","\\u003c"))
)

os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
out_path = os.path.join(ROOT, "dist", renderers[0][2:] + ".html" if renderers else "index.html")
if godot:
    out = godot_build.build(out)
    # 同一次导出保留可回退的嵌入版，默认入口直接运行整桌视口。
    import native_build
    native_build.build(data, loc, engine_js, (liba,libm))
    out_path = os.path.join(ROOT, "dist/embedded.html")
elif company:
    out_path = os.path.join(ROOT, "dist/company.html")
elif "--classic" in sys.argv:
    # 旧入口单独一页，和牌桌入口并存到牌桌补齐为止（设计者 2026-12-20）；旧页面的巡检和美术检查都开这页
    out_path = os.path.join(ROOT, "dist/classic.html")
with open(out_path, "w", encoding="utf-8") as f:
    f.write(out)
print(f"Built {out_path} ({os.path.getsize(out_path)} bytes)")

if godot:
    dist = Path(ROOT) / "dist"
    index = dist / "index.html"
    temp = dist / "index.html.tmp"
    temp.write_bytes((dist / "native.html").read_bytes())
    temp.replace(index)
    print(f"Built {index} ({index.stat().st_size} bytes)")
