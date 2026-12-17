# 整塔预设的接口

规则见 [整塔预设](design/34-presets.md)。实现在 `core/src/preset.rs`，用例 `core/tests/preset.rs`。界面在 `web/ui/reports.js` 的 `showPresets`，入口在楼层栏（`web/ui/hud.js`）。

## 命令

| 调用 | 做什么 | 返回 |
|---|---|---|
| `G.presetSave(i)` | 把当前整塔存进第 `i` 份（0 到 2），覆盖 | `{ok}` |
| `G.presetName(i, name)` | 改名，最多 12 个字；空名用默认的 | `{ok}` |
| `G.presetPlan(i)` | 对照，只看不改 | 见下 |
| `G.presetSwitch(i)` | 切换。塔里没人马上换，返回对照；有人就进入等待，返回 `{ok, i, wait: true}` | 见下 |
| `G.presetCancel()` | 撤销等待 | `{ok}` |

没存过的那一份不能切，返回 `{ok: false, why: "empty"}`；已经在等，返回 `why: "wait"`。

等待期间这些命令返回 `{ok: false, err: "preset_wait"}`：`install`、`uninstall`、`deployAll`、`autoFill`、`socketGlyph`、`unsocketGlyph`、`specApply`、`specSwap`、`buyBossTal`、`resetBossTal`、`startRaid`、`presetSave`。自动镶嵌和自动讨伐也停着。

## 对照

```js
{
  ok: true, i: 1,
  wait: true,                 // 现在切要不要等来客走完
  moves: [{ kind: "mob", uid: 12, from: { fi: 0, si: 1 }, to: null }],   // null 是仓库
  missing: [{ kind: "item", fi: 0, si: 2, uid: 31 }],                    // 实例不在了，这格留空
  runes: 4,                   // 要取下、镶上的符文一共几次
  runesMissing: [{ uid: 12, k: 3, id: "fire", t: 2 }],                   // 数量不够或孔没开，这个孔留空
  specs: [{ uid: 5, ok: true }],   // 专精要换的层主；ok 为假是点数不够或前置断了，保持在用的
}
```

`kind` 是 `boss`、`mob`、`item`。`k` 是句号 × 3 + 位置号，和 `socketGlyph` 一样。

## 查询

`G.presets()`：

```js
{ wait: null,      // 在等着换上的那一份的序号，没在等是 null
  here: 7,         // 塔里还有几名来客
  list: [{ i: 0, name: null, saved: true, at: 0, floors: 1 }, …] }   // at 是存的时刻（游戏秒）
```

## 效果消息

`{type: "preset", how, i}`，`how` 是 `wait`（开始等）、`switch`（换上了，带 `missing` 一共缺几样）、`cancel`（撤销）。

离线推进期间换上的，回归页的 `state.offline.preset` 是那一份的序号。

## 等待时间

`node playtest/preset-wait.js`。
