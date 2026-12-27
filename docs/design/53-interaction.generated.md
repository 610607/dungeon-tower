# 牌桌运行图

由 `node playtest/interaction-diagrams.js` 从 [运行规则](../../web/card-lab/interaction-graph.js) 生成。修改规则后重新生成，测试会检查差异。

## 返回顺序

弹窗与菜单先处理返回。随后从左至右查找首个活动层，每次只退出一层。

```mermaid
flowchart LR
  drag --> socket --> face --> fold --> detail --> loot --> spread --> shelfTools --> rail --> seat --> work --> plans --> selection --> battle --> favorites --> branch --> collection
```

## 点按

按顺序取首个命中条件。

```mermaid
flowchart TD
  q0{socket} -->|命中| a_normal[normal]
  q0 -->|继续| q1
  q1{temporary} -->|命中| a_open[open]
  q1 -->|继续| q2
  q2{member} -->|命中| a_open[open]
  q2 -->|继续| q3
  q3{outside} -->|命中| a_normal[normal]
  q3 -->|继续| q4
  q4{shortcut} -->|命中| a_toggle[toggle]
  q4 -->|继续| q5
  q5{idle} -->|命中| a_normal[normal]
  q5 -->|继续| q6
  q6{corner} -->|命中| a_toggle[toggle]
  q6 -->|继续| q7
  q7{pile} -->|命中| a_open[open]
  q7 -->|继续| q8
  q8{otherwise} -->|命中| a_toggle[toggle]
```

## 落位

按顺序取首个命中条件。

```mermaid
flowchart TD
  q0{rejected} -->|命中| a_resume[resume]
  q0 -->|继续| q1
  q1{review} -->|命中| a_ask[ask]
  q1 -->|继续| q2
  q2{processed} -->|命中| a_complete[complete]
  q2 -->|继续| q3
  q3{single} -->|命中| a_remove[remove]
  q3 -->|继续| q4
  q4{otherwise} -->|命中| a_clear[clear]
```

需复核的选牌落点包括 allocate、consume。

## 来源与容器优先级

| 来源 | 检查顺序 |
|---|---|
| folio | leafSocket → collection |
| socket | socket |
| field | work → formation → collection |
| hand | work → socket → shelf → formation → unselect → return → collection |
| inventory | work → socket → shelf → formation → unselect → collection |

| 容器 | 可接收动作 | 扩展来源 |
|---|---|---|
| leafSocket | insert | 基础路由 |
| unselect | subtract、empty | 基础路由 |
| socket | socket、release | 基础路由 |
| formation | deploy、withdraw、swap | 基础路由 |
| collection | compose、pair、inside、place | 基础路由 |
| work | appendPlan、extractPlan、reorder、visit、applyPlan、snapshot、consume、allocate | 基础路由 |
| shelf | bookmark | 基础路由 |
| return | remove | 基础路由 |
| favorites | favorite、unfavorite | inventory、hand、field |
| selection | collect | inventory、hand |

进入复核的动作包括 applyPlan、snapshot、consume、allocate。

## 手势与接收决策

同一行条件全部满足才命中，按顺序取第一项。感叹号表示取反，星号表示默认结果。

### resumePile

| 条件 | 动作 |
|---|---|
| `formation` | skip |
| `!fromRow` | skip |
| `!revealed` | reopen |
| `placed` | reopen |
| `*` | skip |

### railTap

| 条件 | 动作 |
|---|---|
| `!active` | pass |
| `sort manual` | split |
| `pile` | spread |
| `sort pinned` | pick |
| `work` | switch |
| `ref` | leave |
| `receipt` | pass |
| `*` | pick |

### encounter

| 条件 | 动作 |
|---|---|
| `live marked` | unmark |
| `live !open` | inspect |
| `live !allowed` | closed |
| `live full` | full |
| `live` | mark |
| `!priced` | release |
| `!unlocked` | locked |
| `!enough` | poor |
| `duplicate leader` | soul |
| `leader` | boss |
| `*` | mob |

### source

| 条件 | 动作 |
|---|---|
| `folio` | folio |
| `pull` | socket |
| `field` | field |
| `path` | hand |
| `*` | inventory |

### background

| 条件 | 动作 |
|---|---|
| `cancelled` | pass |
| `detail` | dismiss |
| `loot` | collect |
| `pile` | back |
| `*` | pass |

### packTap

| 条件 | 动作 |
|---|---|
| `all packs` | all |
| `revealing packs` | next |
| `revealing` | settle |
| `auto !shown` | review |
| `shown packs` | next |
| `packs` | open |
| `shown` | collect |
| `loot` | review |
| `*` | empty |

### exchange

| 条件 | 动作 |
|---|---|
| `pair kind placed stored` | deploy |
| `*` | none |

### letGo

| 条件 | 动作 |
|---|---|
| `self near` | tap |
| `chest self` | tap |
| `chest shelf` | tap |
| `*` | pass |

### anchor

| 条件 | 动作 |
|---|---|
| `pair body !grab` | anchor |
| `*` | pass |

### unselect

| 条件 | 动作 |
|---|---|
| `background single` | subtract |
| `background batch` | empty |
| `*` | pass |

### hold

| 条件 | 动作 |
|---|---|
| `folio` | none |
| `!touch` | none |
| `rim !rows` | scrub |
| `!full !rail` | arm |
| `*` | none |

### context

| 条件 | 动作 |
|---|---|
| `folio` | none |
| `touch !batch !extract !temporary !rim` | menu |
| `touch pull` | menu |
| `*` | none |

### material

| 条件 | 动作 |
|---|---|
| `!supported` | blocked |
| `locked` | blocked |
| `protected` | blocked |
| `!stored` | blocked |
| `*` | eligible |

### hover

| 条件 | 动作 |
|---|---|
| `gauge` | status |
| `rim` | socket |
| `row` | preview |
| `temporary` | ignore |
| `pile` | warm |
| `*` | preview |

### dwell

| 条件 | 动作 |
|---|---|
| `!pile` | none |
| `own` | none |
| `rested` | reveal |
| `*` | wait |

### fieldTap

| 条件 | 动作 |
|---|---|
| `gauge touch` | status |
| `*` | open |

### unread

| 条件 | 动作 |
|---|---|
| `detail` | see |
| `spread` | see |
| `placed` | see |
| `*` | keep |

### floorSwipe

| 条件 | 动作 |
|---|---|
| `short` | ignore |
| `vertical` | floor |
| `*` | stage |

### layoutGesture

| 条件 | 动作 |
|---|---|
| `held` | ignore |
| `small` | pending |
| `apart` | grid |
| `*` | stacks |

### workTap

| 条件 | 动作 |
|---|---|
| `reference` | pass |
| `field` | pass |
| `single fits` | deploy |
| `working` | process |
| `*` | pass |

### gesture

| 条件 | 动作 |
|---|---|
| `folio touch strip horizontal` | strip |
| `folio` | lift |
| `armed` | lift |
| `rim !pull !full` | rim |
| `rail !pull` | rail |
| `title !pull` | lift |
| `full !pull !horizontal bottom pages !back` | fold |
| `full !pull horizontal body !back` | cycle |
| `pull` | lift |
| `full` | lift |
| `field` | lift |
| `temporary` | lift |
| `row touch horizontal !pile track` | track |
| `row touch pannable` | row |
| `touch !indexed !horizontal verticalScroll` | shelf |
| `touch indexed horizontal horizontalScroll` | dock |
| `*` | lift |

### pairTap

| 条件 | 动作 |
|---|---|
| `!pages` | anchor |
| `expanded title` | collapse |
| `expanded bottom` | collapse |
| `expanded` | read |
| `portrait !base` | anchor |
| `*` | expand |

### detail

| 条件 | 动作 |
|---|---|
| `full back` | flip |
| `full corner` | flip |
| `full bottom !grab expanded` | collapse |
| `full bottom !grab` | expand |
| `*` | normal |

### runeDrop

| 条件 | 动作 |
|---|---|
| `invalid` | cancel |
| `pull release` | remove |
| `pull occupied` | swap |
| `pull` | move |
| `occupied` | replace |
| `*` | insert |

### runeGesture

| 条件 | 动作 |
|---|---|
| `touch horizontal` | scroll |
| `*` | lift |

### socketTap

| 条件 | 动作 |
|---|---|
| `!hit !glyph` | normal |
| `hit !open` | blocked |
| `same` | clear |
| `complement` | attach |
| `*` | select |

### leafSocket

| 条件 | 动作 |
|---|---|
| `compatible` | insert |
| `*` | blocked |

### release

| 条件 | 动作 |
|---|---|
| `store` | release |
| `field !card` | release |
| `*` | pass |

### socket

| 条件 | 动作 |
|---|---|
| `!attach` | pass |
| `pile` | blocked |
| `!open` | blocked |
| `same` | blocked |
| `*` | socket |

### formation

| 条件 | 动作 |
|---|---|
| `slot fits` | deploy |
| `slot` | blocked |
| `!field` | pass |
| `bag` | withdraw |
| `!shelf` | pass |
| `same` | withdraw |
| `peer compatible` | swap |
| `peer` | blocked |
| `*` | withdraw |

### dock

| 条件 | 动作 |
|---|---|
| `picking` | raise |
| `empty carrying` | lower |
| `empty` | hide |
| `near` | raise |
| `opened` | raise |
| `menu` | raise |
| `focus` | raise |
| `*` | lower |

### form

| 条件 | 动作 |
|---|---|
| `lifted` | full |
| `hand low` | tab |
| `*` | full |

### offer

| 条件 | 动作 |
|---|---|
| `!waiting` | none |
| `busy` | wait |
| `asked !again` | none |
| `*` | ask |

### collection

| 条件 | 动作 |
|---|---|
| `rim` | blocked |
| `chest !dock` | pass |
| `member nested` | inside |
| `member !batch !path !same` | compose |
| `gap nested` | inside |
| `gap !batch !path` | compose |
| `other !batch !path !same` | compose |
| `!dock` | pass |
| `center selected` | blocked |
| `center single` | pair |
| `center pile` | inside |
| `*` | place |

### work

| 条件 | 动作 |
|---|---|
| `peer other` | reorder |
| `peer` | blocked |
| `parent back` | extractPlan |
| `excluded` | pass |
| `plan usable` | appendPlan |
| `plan` | blocked |
| `ref create live` | snapshot |
| `create usable` | allocate |
| `ref battle !create saved` | applyPlan |
| `ref battle !create floor` | visit |
| `ref battle !create` | blocked |
| `ref path shelf` | pass |
| `ref target` | blocked |
| `!target` | pass |
| `operation` | check |
| `*` | blocked |

### favorites

| 条件 | 动作 |
|---|---|
| `batch` | blocked |
| `!inside !origin` | pass |
| `!inside rim` | blocked |
| `!inside` | unfavorite |
| `duplicate` | blocked |
| `*` | favorite |

### selection

| 条件 | 动作 |
|---|---|
| `available !batch !extract eligible !selected` | collect |
| `*` | pass |

### shelf

| 条件 | 动作 |
|---|---|
| `manual entity !duplicate` | bookmark |
| `*` | blocked |

### return

| 条件 | 动作 |
|---|---|
| `!path` | pass |
| `!title !shelf` | pass |
| `rim` | blocked |
| `*` | remove |

## 卡牌能力与手势参数

| 类型 | 能力 |
|---|---|
| visitor | inspect、mark |
| captive | inspect、release、recruit |
| boss | lead |
| mob | host、fight、lock、junk、merge、scrap |
| item | host、equip、lock、junk、merge、scrap |
| glyph | attach、lock、scrap |

| 手势参数 | 值 |
|---|---|
| arm | 195 |
| menu | 500 |
| scrub | 190 |
| aim | 155 |
| reveal | 520 |
| settle | 240 |
| slop | 7 |
| cardSlop | 6 |
| runeSlop | 6 |
| pull | 16 |
| cycle | 38 |
| floorSwipe | 28 |
| pinch | 32 |

## 同步转移

同一行所有事件一起提交，任意一步非法则全部撤销。

- compareProjection　browse.compare → pile.project
- inspectProjection　browse.pin → pile.project
- inspectPile　browse.pin → pile.borrow
- leaveInspection　browse.clear → pile.release
- liftSelection　input.lift → selection.lift
- askReview　trade.ask → selection.ask
- cancelReview　trade.cancel → trade.ack → selection.resume

## 状态和画面

每个状态看得到什么。转换是原子的：状态变了，画面在同一帧里跟着变。`views.js` 在每次转换后的下一帧核对，对不上就报错。感叹号表示没有。

| 状态机 | 状态 | 画面 |
|---|---|---|
| shelfTools | closed | !toolsPanel |
| shelfTools | open | toolsPanel |
| rail | idle | !railPanel !sorting !receipt |
| rail | sort | railPanel sorting storePage |
| rail | merge | railPanel !sorting storePage |
| rail | scrap | railPanel !sorting storePage |
| rail | result | railPanel receipt storePage |
| browse | idle | !detail |
| browse | peek | !detail |
| browse | single | detail !pair |
| browse | pair | detail pair |
| pile | closed | !row |
| pile | warm | !row |
| pile | open | row |
| pile | borrowed | row |
| pile | projected | row |
| loot | idle | !tray !held |
| loot | revealing | tray |
| loot | shown | tray |
| loot | stowing | !tray !held |
| dock | raised | handRaised |
| dock | low | handLow |
| dock | away | handAway |
| leaf | hidden | !leaf |
| leaf | shown | leaf |
| unread | none | !freshMark |
| unread | some | freshLeft |
| page | store | storePage |
| page | plans | plansPage |
| page | city | cityPage |
| trade | confirm | asking |
| carry | idle | !lifted |
| carry | plain | lifted |
| carry | open | lifted |
| carry | projected | lifted |
| carry | borrowed | lifted |

过场状态只在一次提交里经过，不会停到下一帧：trade（writing、failed、result）、input（ending）、layout（measuring）。

## browse

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_peek: peek
  s_idle --> s_single: pin
  s_peek --> s_idle: leave
  s_peek --> s_single: pin
  s_single --> s_pair: compare
  s_single --> s_idle: clear
  s_pair --> s_pair: anchor
  s_pair --> s_pair: replace
  s_pair --> s_single: drop
  s_pair --> s_idle: clear
```

## tableFlight

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_landing: commit
  s_idle --> s_returning: cancel
  s_landing --> s_idle: settle
  s_landing --> s_idle: interrupt
  s_returning --> s_idle: settle
  s_returning --> s_idle: interrupt
```

## pileMotion

```mermaid
stateDiagram-v2
  [*] --> s_closed
  s_closed --> s_opening: open
  s_opening --> s_open: arrive
  s_opening --> s_closing: close
  s_open --> s_closing: close
  s_closing --> s_closed: settle
```

## runeMotion

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_held: lift
  s_idle --> s_landing: commit
  s_held --> s_preview: aim
  s_held --> s_landing: commit
  s_held --> s_returning: cancel
  s_preview --> s_held: leave
  s_preview --> s_landing: commit
  s_preview --> s_returning: cancel
  s_landing --> s_held: lift
  s_landing --> s_landing: commit
  s_landing --> s_idle: settle
  s_returning --> s_held: lift
  s_returning --> s_landing: commit
  s_returning --> s_idle: settle
```

## face

```mermaid
stateDiagram-v2
  [*] --> s_front
  s_front --> s_back: flip
  s_back --> s_front: flip
```

## fold

```mermaid
stateDiagram-v2
  [*] --> s_closed
  s_closed --> s_open: open
  s_open --> s_closed: close
```

## pile

```mermaid
stateDiagram-v2
  [*] --> s_closed
  s_closed --> s_warm: hover
  s_closed --> s_open: open
  s_closed --> s_projected: project
  s_warm --> s_closed: close
  s_warm --> s_open: open
  s_warm --> s_projected: project
  s_open --> s_closed: close
  s_open --> s_borrowed: borrow
  s_open --> s_projected: project
  s_borrowed --> s_open: release
  s_borrowed --> s_closed: close
  s_projected --> s_closed: release
  s_projected --> s_closed: close
```

## carry

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_plain: take
  s_idle --> s_open: open
  s_idle --> s_projected: projected
  s_idle --> s_borrowed: borrowed
  s_plain --> s_idle: cancel
  s_plain --> s_idle: commit
  s_open --> s_idle: cancel
  s_open --> s_idle: commit
  s_projected --> s_idle: cancel
  s_projected --> s_idle: commit
  s_borrowed --> s_idle: cancel
  s_borrowed --> s_idle: commit
```

## choice

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_selected: select
  s_selected --> s_selected: select
  s_selected --> s_idle: clear
  s_selected --> s_parked: park
  s_parked --> s_selected: restore
  s_parked --> s_idle: clear
```

## input

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_pressed: press
  s_pressed --> s_armed: arm
  s_pressed --> s_held: lift
  s_pressed --> s_pan: pan
  s_pressed --> s_ending: end
  s_armed --> s_held: lift
  s_armed --> s_ending: end
  s_held --> s_ending: end
  s_pan --> s_ending: end
  s_ending --> s_idle: release
```

## target

```mermaid
stateDiagram-v2
  [*] --> s_none
  s_none --> s_blocked: reject
  s_none --> s_ready: accept
  s_none --> s_confirm: confirm
  s_blocked --> s_none: leave
  s_ready --> s_none: leave
  s_confirm --> s_none: leave
```

## trade

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_writing: submit
  s_idle --> s_confirm: ask
  s_confirm --> s_writing: submit
  s_confirm --> s_result: cancel
  s_writing --> s_result: finish
  s_writing --> s_failed: fail
  s_failed --> s_idle: ack
  s_result --> s_idle: ack
```

## deck

```mermaid
stateDiagram-v2
  [*] --> s_closed
  s_closed --> s_opening: open
  s_opening --> s_open: arrive
  s_opening --> s_closing: close
  s_carrying --> s_open: release
  s_open --> s_carrying: lift
  s_open --> s_open: choose
  s_open --> s_confirm: ask
  s_open --> s_closing: close
  s_confirm --> s_open: resolve
  s_closing --> s_closed: arrive
```

## surface

```mermaid
stateDiagram-v2
  [*] --> s_table
  s_table --> s_system: open
  s_system --> s_table: back
```

## battle

```mermaid
stateDiagram-v2
  [*] --> s_paused
  s_paused --> s_running: start
  s_running --> s_paused: stop
```

## loot

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_revealing: open
  s_revealing --> s_shown: land
  s_shown --> s_stowing: collect
  s_stowing --> s_idle: settle
```

## leaf

```mermaid
stateDiagram-v2
  [*] --> s_hidden
  s_hidden --> s_shown: show
  s_shown --> s_shown: show
  s_shown --> s_hidden: hide
```

## unread

```mermaid
stateDiagram-v2
  [*] --> s_none
  s_none --> s_some: arrive
  s_some --> s_some: arrive
  s_some --> s_some: see
  s_some --> s_none: clear
```

## offer

```mermaid
stateDiagram-v2
  [*] --> s_none
  s_none --> s_waiting: roll
  s_waiting --> s_waiting: roll
  s_waiting --> s_none: settle
```

## captive

```mermaid
stateDiagram-v2
  [*] --> s_free
  s_free --> s_marked: mark
  s_free --> s_held: seize
  s_marked --> s_free: unmark
  s_marked --> s_free: lose
  s_marked --> s_held: seize
  s_held --> s_free: leave
```

## page

```mermaid
stateDiagram-v2
  [*] --> s_store
  s_store --> s_plans: plans
  s_store --> s_city: city
  s_plans --> s_store: store
  s_plans --> s_city: city
  s_city --> s_store: store
  s_city --> s_plans: plans
```

## position

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_awaiting: choose
  s_awaiting --> s_awaiting: choose
  s_awaiting --> s_idle: clear
```

## focus

```mermaid
stateDiagram-v2
  [*] --> s_out
  s_out --> s_in: enter
  s_in --> s_out: leave
```

## layout

```mermaid
stateDiagram-v2
  [*] --> s_stable
  s_stable --> s_dirty: invalidate
  s_stable --> s_hidden: hide
  s_dirty --> s_measuring: measure
  s_dirty --> s_hidden: hide
  s_measuring --> s_stable: publish
  s_measuring --> s_hidden: hide
  s_measuring --> s_dirty: invalidate
  s_hidden --> s_dirty: show
```

## gauges

```mermaid
stateDiagram-v2
  [*] --> s_hidden
  s_hidden --> s_frozen: show
  s_frozen --> s_live: resume
  s_frozen --> s_hidden: hide
  s_live --> s_frozen: freeze
  s_live --> s_hidden: hide
```

## motion

```mermaid
stateDiagram-v2
  [*] --> s_rest
  s_rest --> s_moving: wake
  s_moving --> s_rest: settle
```

## shelfTools

```mermaid
stateDiagram-v2
  [*] --> s_closed
  s_closed --> s_open: open
  s_open --> s_closed: close
```

## rail

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_idle: idle
  s_idle --> s_merge: merge
  s_idle --> s_scrap: scrap
  s_idle --> s_sort: sort
  s_merge --> s_idle: idle
  s_merge --> s_merge: merge
  s_merge --> s_scrap: scrap
  s_merge --> s_sort: sort
  s_merge --> s_result: made
  s_scrap --> s_idle: idle
  s_scrap --> s_merge: merge
  s_scrap --> s_scrap: scrap
  s_scrap --> s_sort: sort
  s_sort --> s_idle: idle
  s_sort --> s_merge: merge
  s_sort --> s_scrap: scrap
  s_sort --> s_sort: sort
  s_result --> s_idle: idle
  s_result --> s_merge: merge
  s_result --> s_scrap: scrap
  s_result --> s_sort: sort
```

## dock

```mermaid
stateDiagram-v2
  [*] --> s_raised
  s_raised --> s_low: lower
  s_raised --> s_away: hide
  s_low --> s_raised: raise
  s_low --> s_away: hide
  s_away --> s_raised: raise
  s_away --> s_low: lower
```

## actions

```mermaid
stateDiagram-v2
  [*] --> s_closed
  s_closed --> s_pressed: hold
  s_closed --> s_open: open
  s_pressed --> s_open: release
  s_pressed --> s_closed: close
  s_open --> s_more: more
  s_open --> s_closed: close
  s_open --> s_closed: run
  s_open --> s_choosing: choose
  s_more --> s_open: back
  s_more --> s_choosing: choose
  s_more --> s_closed: close
  s_more --> s_closed: run
  s_choosing --> s_open: back
  s_choosing --> s_closed: close
  s_choosing --> s_closed: run
```

## selection

```mermaid
stateDiagram-v2
  [*] --> s_idle
  s_idle --> s_picking: select
  s_picking --> s_picking: edit
  s_picking --> s_carrying: lift
  s_picking --> s_idle: clear
  s_carrying --> s_picking: resume
  s_carrying --> s_reviewing: ask
  s_carrying --> s_picking: edit
  s_carrying --> s_idle: clear
  s_reviewing --> s_picking: resume
  s_reviewing --> s_picking: edit
  s_reviewing --> s_idle: clear
```
