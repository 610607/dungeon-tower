// 整塔预设的等待时间（docs/design/34-presets.md）：有人在场时点切换，要等多久才换上
// node playtest/preset-wait.js [次数]
const fs = require("fs"), path = require("path");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/tower.json"), "utf8"));
const { createGame } = require("./core.js");
const N = +process.argv[2] || 40;

function sample(name, g) {
  g.presetSave(1);
  const waits = [], here = [];
  for (let k = 0; k < N; k++) {
    // 隔一阵点一次，落在来客流的不同位置
    for (let i = 0; i < 170 + k * 7; i++) g.step(0.1);
    g.drainFx();
    const t0 = g.state.time;
    here.push(g.presets().here);
    const r = g.presetSwitch(1);
    if (!r.ok) throw new Error(JSON.stringify(r));
    let n = 0;
    while (g.presets().wait != null && n++ < 60000) g.step(0.1);
    if (g.presets().wait != null) throw new Error("一直没换上");
    waits.push(g.state.time - t0);
    g.drainFx();
  }
  waits.sort((a, b) => a - b);
  const q = p => waits[Math.min(waits.length - 1, Math.floor(p * waits.length))].toFixed(0);
  const avg = (waits.reduce((a, b) => a + b, 0) / waits.length).toFixed(0);
  console.log(`${name}：${g.state.floors.length} 层，点切换时在场 ${Math.min(...here)}–${Math.max(...here)} 人；等待 中位 ${q(0.5)} 秒，平均 ${avg} 秒，九成以内 ${q(0.9)} 秒，最长 ${q(1)} 秒`);
}

sample("开局", createGame(DATA, null, { seed: 7 }));
const late = createGame(DATA, null, { seed: 1 });
late.loadSave(fs.readFileSync(path.join(__dirname, "../web/preview/late.save"), "utf8"), 0);
sample("后期存档", late);
