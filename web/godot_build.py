"""正式单文件和调试多文件共用同一个 Godot 项目与官方单线程运行时。"""
import base64
import gzip
import hashlib
import html
import json
import os
from pathlib import Path
import shutil
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "godot"
OUT = ROOT / "dist/godot"
NAME = "web_nothreads_release.zip"
SHA256 = "d3ee2f08cef0cf3cf6678a6355a92a8db48ccdd35cbd2e8bfd5f0e8a0b4032a0"


def template():
    if "GODOT_WEB_TEMPLATE" in os.environ:
        return Path(os.environ["GODOT_WEB_TEMPLATE"])
    local = PROJECT / ".godot/export_templates" / NAME
    if local.exists():
        return local
    return Path.home() / ".local/share/godot/export_templates/4.7.2.stable" / NAME


def installed():
    return bool(shutil.which("godot") and template().is_file())


def export():
    version = subprocess.check_output(["godot", "--version"], text=True).strip()
    if not version.startswith("4.7.2.stable."):
        raise SystemExit("需要 Godot 4.7.2 stable")
    # --export-pack 遇到依赖脚本语法错误仍可能成功，先检查完整场景依赖。
    check = subprocess.run(["godot", "--headless", "--path", str(PROJECT),
                            "--check-only", "--script", "res://main.gd"],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if check.returncode or "SCRIPT ERROR:" in check.stdout:
        raise SystemExit(check.stdout)
    archive = template()
    if not archive.is_file() or hashlib.sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise SystemExit("请用 GODOT_WEB_TEMPLATE 指定 Godot 4.7.2 官方 web_nothreads_release.zip")
    OUT.mkdir(exist_ok=True, parents=True)
    with zipfile.ZipFile(archive) as z:
        for suffix in ("js", "wasm", "audio.worklet.js", "audio.position.worklet.js"):
            (OUT / ("tower." + suffix)).write_bytes(z.read("godot." + suffix))
    # 固定的单线程 WebGL2 牌桌没有交换链。让引擎直接写入持久的透明缓冲，
    # 免去 Emscripten 每次强制提交时额外的离屏复制和同步状态查询。
    runtime = OUT / "tower.js"
    source = runtime.read_text()
    swap = ("if(contextAttributes.explicitSwapControl&&!contextAttributes.renderViaOffscreenBackBuffer)"
            "{contextAttributes.renderViaOffscreenBackBuffer=true}")
    if source.count(swap) != 1:
        raise ValueError("请检查 Godot 模板的帧提交接口")
    direct = ("if(contextAttributes.explicitSwapControl&&contextAttributes.majorVersion===2)"
              "{contextAttributes.renderViaOffscreenBackBuffer=false;contextAttributes.preserveDrawingBuffer=true}")
    runtime.write_text(source.replace(swap, direct + "else " + swap))
    shutil.copyfile(ROOT / "web/godot-stage.js", OUT / "godot-stage.js")
    subprocess.run(["godot", "--headless", "--path", str(PROJECT), "--export-pack",
                    "Web", str(OUT / "tower.pck")], check=True)


def inline_runtime(bridge=None):
    # 只给引擎自己的加载器提供内嵌资源，不覆盖页面的 fetch。
    runtime = (OUT / "tower.js").read_text()
    # 单文件只会初始化一次。直接消费解压流，避免跟踪进度和复制无人读取的第二份流。
    # 多文件构建继续使用官方加载器的进度通知和重用逻辑。
    tracked = "const tr = getTrackedResponse(response, tracker[file]);"
    clone = "response.clone().body"
    if runtime.count(tracked) != 1 or runtime.count(clone) != 1:
        raise ValueError("请检查单文件流加载接口")
    runtime = runtime.replace(tracked, "tracker[file].done=true; const tr=response;")
    runtime = runtime.replace(clone, "response.body")
    for suffix in (".audio.worklet.js", ".audio.position.worklet.js"):
        data = base64.b64encode((OUT / ("tower" + suffix)).read_bytes()).decode()
        token = "`${loadPath}" + suffix + "`"
        if token not in runtime:
            raise ValueError("Godot 音频运行时接口有变")
        runtime = runtime.replace(token, json.dumps("data:text/javascript;base64," + data))
    files = {name: base64.b64encode(gzip.compress((OUT / name).read_bytes(), compresslevel=5,
                                                  mtime=0)).decode()
             for name in ("tower.wasm", "tower.pck")}
    loader = """(files=>async path=>{
      if(!Object.hasOwn(files,path))throw Error("缺少内嵌资源 "+path);
      const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(files[path])
        :Uint8Array.from(atob(files[path]),c=>c.charCodeAt(0));
      const body=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Response(body);
    })(""" + json.dumps(files) + ")"
    return "(function(fetch){\n" + runtime + "\n})(" + loader + ");\n" + ((OUT / "godot-stage.js").read_text() if bridge is None else bridge)


def build(page):
    export()
    notices = "\n".join(p.read_text() for p in sorted((PROJECT / "licenses").glob("*.txt")))
    boot = '<template id="godot-license">' + html.escape(notices) + '</template>'
    boot += '<canvas id="godot-stage" width="384" height="512" hidden></canvas>'
    split = '<script src="tower.js"></script><script src="godot-stage.js"></script>'
    page = page.replace('<div id="app">', boot + split + '<div id="app">', 1)
    page = page.replace('.then(b => TowerEngine.init(b))',
                        '.then(b => Promise.all([TowerEngine.init(b),TowerStage.ready]))', 1)
    (OUT / "index.html").write_text(page)
    single = page.replace(split, "<script>" + inline_runtime().replace("</script", r"<\/script") + "</script>", 1)
    trial = single.replace('id="godot-stage"', 'id="godot-stage" data-tactile', 1)
    (ROOT / "dist/tactile.html").write_text(trial)
    return single
