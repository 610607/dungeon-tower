# Godot 整桌迁移交接

2027-01-01 暂停于 ui/godot-table。接手先读本页、[操作规矩](39-ui-patterns.md)、[流程](47-card-flows.md)、[状态机](53-interaction.generated.md)、[反馈](75-vfx.md)和[验收矩阵](76-render-acceptance.md)。当前只做表现迁移，保留 Rust 规则、存档和数值。视觉改版放到一致性验收之后。

## 从哪里继续

默认构建已经是 Godot 原生整桌，布局、文字、输入、滚动和最终合成都在 Godot 内。浏览器负责加载、持久化和规则投影。保留 dist/embedded.html 用于单牌回写对照。PixiJS 参考提交为 b425301876ef413e1f2a6888f19da5c5e0c6441d。先冻结这次提交的构建作为下一次的上版，避免构建覆盖对照文件。

目前的缺口主要是原生页与定稿页的细节差异。城务总览、悬赏、战报、天赋树已有专用布局。其他页面已有部分交互和原生绘制，多数仍走 table.gd 的 town 通用排列。不要按页面是否能打开判断迁移完成。

## 建议分工和合并顺序

|顺序|负责人和范围|改动位置与交付检查|
|---|---|---|
|1|验收负责人先冻结基线|用独立输出目录完成下方全量命令。补录远征、目标、名册、牢房、专精、衣橱和演武的原版操作，固定输入、后期档、时间步、浏览器和视口。缺少原版轨迹的项单列。|
|2|交互负责人统一输入|核对 web/card-lab/interaction-graph.js 与 godot/card/input.gd、godot/table/flow.gd。图中有 39 张判定表，web/native_build.py 当前直接导出 pairTap、exchange、runeDrop。其余逐项标记已有等价实现、需迁移或仅旧版使用。先补牌外关闭、按住取消、滚动与拖动争抢、输入中断的测试，再替换分支。|
|3A|城务负责人处理远征与目标|对照 web/card-lab/court 下的 route.js、ledger.js。拆出原生布局，复用 city.gd、folio.gd、tile.gd。检查锁定、消耗确认、战报跳转目标后保留楼层、正反面和卷轴。|
|3B|角色负责人处理名册、牢房、层主专精|对照 roster.js、spec.js。复用 talents.gd 的依赖排布和读牌入口，保留专精草稿、换回确认。验证释放、学习降服后返回、连点仅提交一次。|
|3C|装扮负责人处理衣橱与六人演武|对照 stage.js 和 godot/table/stage.gd，核对试穿、取消、穿上、切动作、离页清理和重新打开。确认同一角色只绘制一次。|
|4|集成负责人收尾|逐项检查扩建、技能、阵容、图鉴、反应、指南和设置。按矩阵回查牌堆前后次序、双牌词条、基准切换、符文重量和插槽遮挡。检查战场读条、字体基线、阴影及插画底部过渡，优先修复跨场景共用的绘制差异。|
|5|性能与验收负责人|合并后从新目录重录，输出逐帧差异、轨迹 CSV、可复核录像、无录屏的交替性能样本。对照主线程、WebGL、纹理上传、P95、P99 和超过 50 毫秒的比例。单独核对浏览器读回与画布回写为零。|

3A 至 3C 可分支并行。各自新增页面模块和场景测试，公共文件 table.gd、city.gd、flow.gd、court_words.gd、core/src/court.rs 和 playtest/native-table.js 由一人合并。每页改动前画新旧流程，标明点击、滑动、返回和选择保留。共用一个实体，浏览 → 提牌 → 详情 → 归位，翻面途中先排队，牌外点击只退一层。拒绝只抖动和闪红，不加遮罩或文字。禁止将画面读回 JS 再合成。

## 复测

在仓库根目录配置 Godot 4.7.2、同版 Web 模板、项目依赖和 Chromium。详见 [构建](78-godot.md)、[整桌](80-native-table.md)、[城务](81-native-city.md)。以下路径适用于当前共享工作区，其他环境需先复制对照构建。完整验收需要四份不同的构建。若从本次提交原样重跑，使用 native64 作为上版。开发新版本则使用冻结的 native65。

```sh
export CHROMIUM_PATH=/usr/bin/chromium
python3 web/build.py
cmp dist/index.html dist/native.html
godot --headless --path godot -s ../playtest/native-layout.gd
run=$(mktemp -d)
NATIVE=dist/index.html OUT="$run/city" SCENES=court,talentBook,reportBook,roster,prison node playtest/native-table.js --record
python3 playtest/native-acceptance.py "$run/all" \
  --pixi ../review/godot-record/baseline.html \
  --previous ../review/native64/index.html --bundle "$run/review.zip"
python3 playtest/native-acceptance.py "$run/all" --audit --strict
```

全量脚本会新建目录。不要覆盖已有录制或把中断的目录当作完整结果。性能采样时停掉其他录制。原版缺失值、状态差、轨迹超限、RGB 差异分别报告。逐像素严格验收未通过时保留失败结果，不降低门槛。

## 暂停点与证据

- 默认构建和原生构建逐字节相同。原生布局、33 项投影及存档等测试、状态注册、入口与存档隔离检查通过。[天赋树记录](116-talents.md)含局部差异和实测。
- 本轮主矩阵完成手牌、牌堆、战场、仓库、城务、双牌、悬赏共 1,209 帧。按要求停止后续录制，日志中的浏览器关闭来自主动中止。开箱、符文拆装与互换、本轮全量审计和性能对照仍需重跑。上版完整结果只供定位，不能代替本轮。
- 共享工作区 ../review/native65/ 保留 index.html、court-return.mp4、talent-play.mp4、detail.csv、fresh/ 和部分 record/。上版完整记录在 ../review/native64/。外部录像与构建没有提交到 Git。换工作区时需另外转交，或从对应提交重建。
