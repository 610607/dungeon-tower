// Exercise the shipped page, with actual browser storage, without review hooks.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const source = "dicheng-table-v1", target = source + ".native";
const original = fs.readFileSync("web/preview/late.save", "utf8");
const html = fs.readFileSync("dist/index.html");
assert(html.equals(fs.readFileSync("dist/native.html")));
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
  try {
    const p = await b.newPage({viewport:{width:390,height:844}});
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0,160)); });
    await p.route("http://localhost/**", r => r.fulfill({body:html,contentType:"text/html"}));
    await p.addInitScript(([source,original]) => {
      if (location.origin !== "http://localhost") return;
      if (!localStorage.getItem(source)) localStorage.setItem(source,original);
    }, [source,original]);
    for (let i=0; i<2; i++) {
      await p.goto("http://localhost/");
      await p.waitForFunction(() => window.TowerNative && document.querySelector("canvas")?.width===390,null,{timeout:60000});
      await p.waitForTimeout(1600);
      const state = await p.evaluate(() => {
        const h=window.TowerNative;
        return [document.querySelectorAll("iframe,canvas").length,!!document.querySelector("canvas").getContext("webgl2"),h.review,h.failed,JSON.parse(h.snapshot()).floors[0].mob];
      });
      assert.deepEqual(state,[1,true,false,false,JSON.parse(original).state.floors[0].mobs]);
      await p.goto("about:blank");
    }
    const items = (await p.context().storageState()).origins[0].localStorage;
    const saved = k => items.find(x=>x.name===k)?.value;
    assert.equal(saved(source),original);
    const progress=JSON.parse(saved(target));
    assert(progress.state.time>JSON.parse(original).state.time);
    assert.deepEqual(errors,[]);
    console.log("OK index, WebGL2, isolated save and reload", progress.state.time);
  } finally {await b.close()}
})();
