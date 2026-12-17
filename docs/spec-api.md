# 专精重配的接口

层主专精的草稿、应用、换回（#235，规则在 `core/src/spec.rs`，设计在 `docs/design/23-lord-spec.md`）。界面只调这些，不自己算前置和点数。

每位层主有三份加点：在用的、草稿、上一套。改草稿不影响战斗，应用才生效。都进存档。

## 查

```js
const v = G.specDraft(boss);
// { uid, total, left, dirty, undo, prev, nodes: [...] }
```

| 字段 | 意思 |
| --- | --- |
| `total`、`left` | 一共几点、草稿里还剩几点 |
| `dirty` | 草稿和在用的不一样（该亮“应用”） |
| `undo` | 能撤销几步 |
| `prev` | 有上一套（能换回） |

`nodes` 每个节点：

| 字段 | 意思 |
| --- | --- |
| `id`、`max`、`cost` | 节点、最多几级、一级几点 |
| `lv`、`cur` | 草稿里几级、在用的几级 |
| `req` | 前置，全都要：`[{id, lv}]` |
| `any` | 这几个点亮过任意一个就行 |
| `why` | 现在不能加的原因：`max` 满了、`req` 缺前置、`points` 点不够；能加就没有 |
| `drops` | 退一级会跟着退掉的节点；这个节点没点就没有 |

`G.specSubPreview(boss, id)`：退一级会怎样，不改草稿。返回和 `specSub` 一样。

死神的新节点在 `DATA.bosses` 里死神那条的 `spec`（`id`、`cost`、`any`、`say`），名字和说明在 `locales/zh.json` 的 `btal`、`btal_desc`。点亮的节点的句子已经并进 `G.bossSays(boss)`。

## 改

| 调用 | 做什么 | 返回 |
| --- | --- | --- |
| `G.specAdd(uid, id)` | 草稿加一级 | `{ok, id, lv}`，不行是 `{ok: false, why}` |
| `G.specSub(uid, id)` | 草稿退一级，断开的一起退 | `{ok, id, refund, dropped: [{id, lv}]}` |
| `G.specClear(uid)` | 草稿全退（只这一位层主） | `{ok}` |
| `G.specUndo(uid)` | 草稿退回上一步 | `{ok}` |
| `G.specCancel(uid)` | 丢掉草稿 | `{ok}` |
| `G.specApply(uid)` | 草稿整套生效，在用的变成上一套 | `{ok}` |
| `G.specSwap(uid)` | 在用的和上一套对调 | `{ok}` |
| `G.specPick(uid, id, pick)` | 要选一个的节点（幻术师的留手）选哪个标签。马上生效，不花点，不进草稿 | `{ok}` |

`specDraft` 的每个节点多两项：`picks`（能选的标签，没有选项的节点是空）、`pick`（现在选的，没选过是空，规则按第一个算）。

应用和换回不花钱、没有冷却，不重置技能冷却、免死、首次免耗，不发登场事件。生命上限变了保留生命比例。草稿和在用的一样时应用什么都不变。成功时发一条效果消息 `{type: "spec", uid, how: "apply" | "swap"}`。

老的 `G.buyBossTal`、`G.resetBossTal` 还在，点一下立刻生效，同时丢掉草稿。界面换成草稿以后可以删。
