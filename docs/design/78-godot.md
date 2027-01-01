# Godot 嵌入版构建与表现层

下文描述嵌入版。当前默认入口已改为 [Godot 整桌](80-native-table.md)，对照文件为 `dist/embedded.html`。

术语沿用部下、符文、战位、牌堆、提牌、让位、落定。先对照 [操作](47-card-flows.md)、[状态机](53-interaction.generated.md)、[矩阵](76-render-acceptance.md) 和 [表现层](77-presentation.md)。这一轮不改布局、不加机关反馈。

```mermaid
flowchart LR
  A[点击、拖动、滚动、返回] --> B[原状态机]
  B -->|浏览或预览| C[布局和目标姿态]
  B -->|交易许可| D[Rust 提交一次] --> C
  C -->|基线| E[JS 纸张]
  C -->|迁移| F[Godot 纸张]
  E --> G[原卡节点绘制]
  F --> G
  G -->|中断继承速度| C
  G -->|落定| B
```

一张实体在换位、展开与收起时沿用原来的运动实例。静止、提起、飞行、落位都只接收抓点、目标、材质和外力。冰痕调质量，拒绝只抖动闪红，取消不提交。城务与普通牌走相同接口。保留列表位置、焦点返回、非焦点退出。没有第二个存档或战斗时钟。

## 构建

使用 Godot 4.7.2 stable 和对应的官方导出模板。可在编辑器安装模板，也可将官方模板包中的 `templates/web_nothreads_release.zip` 路径写入环境变量 `GODOT_WEB_TEMPLATE`。构建器也识别 `godot/.godot/export_templates/web_nothreads_release.zip`。项目里保留引擎许可和第三方声明，导出时随 HTML 分发。

```sh
python3 web/build.py --godot
python3 web/build.py --pixi
export CHROMIUM_PATH=/usr/bin/chromium
node playtest/ui-godot.js
node playtest/table-suite.js --godot
```

- `dist/embedded.html` 是单文件。无参数和 `--godot` 走同一条构建路径。缺少匹配的编辑器或模板时失败，保留上次正式产物。CI 用本地组合动作校验编辑器和模板的摘要。
- `dist/godot/index.html` 用 HTTP 服务调试，不单独复制。单文件和多文件使用同一份 PCK。用浏览器打开，编辑器单独运行场景没有牌桌宿主。
- `dist/tactile.html` 仅供对照。提牌时沿变形网格下缘生成厚度，边缘亮度跟随抓取量。松手、打断与取消都沿用纸张的抓取速度，减弱动效时不生成额外厚度。无额外计时器、交互节点和结算。

## 接口与约束

1. Rust 与原交互状态机保持唯一的归属、意图和交易入口。原节点保留滚动、输入和命中框。判定表由同一份状态图编译，Godot 求解命中、布局与目标姿态。新场景使用 CardKit.present，禁止在页面直接操纵 Godot 实例。
2. Godot 的 main.gd 驱动表现帧。每帧换算宿主页和牌桌的时间原点，防止初始化时缓存到旧文档的时间。事件时刻与位置同为双精度，避免恰好落在子步边界的受击错过本拍。
3. paper.gd 按实例保存惯性和弯曲，独立处理材质、抓点、受力、尺寸和翻面。卡片的资料、材质目标、命中冲量由现有接口提供。实例随原纸张回收。逻辑身份与临时绘制句柄分离。
4. card-surface.js 集中管理版本、80 项缓存、遮挡、闪光清理和原位合成。surface.gd 在透明视口中绘制弯曲网格、扫光和矩形粒子。绘制指令、图窗、光池、头像淡出区和词条落点由原生模块提供。Canvas 仍负责像素字、渐变采样、图集取样和局部合成，DOM 按 Godot 的关键帧权重合成样式，保留滚动和可访问性。提牌跟桌面共用局部画布，按同一纵轴投影后翻回局部坐标。无 WebGL2 时启动前使用 JS 与 Canvas。超出 384×512 缓冲的牌面按同一网格分块，跨块只上传一次纹理。
5. 保留原版 PixiJS 对照。Godot 帧读回使用同步 force_draw，纹理更新要跨 WebAssembly 边界。运动测试的单牌平均值不包含 GPU 回写，不能当作整帧耗时。

## 重放

用不同目录保存旧版和新版，固定 16 毫秒一帧。移除命令末尾的 field 即检查全部六条路径。PROBE=1 只跑关键状态，不输出逐帧图像。报告检查状态、边界和实际后端，计算任一颜色通道差值大于 16 的像素占比。

```sh
ONLY=pixi BUILD=dist/pixi.html SHOTS=../review/before node playtest/renderer-matrix.js field
ONLY=godot SHOTS=../review/after node playtest/renderer-matrix.js field
python3 playtest/renderer-review.py ../review/after --pixi-baseline ../review/before --godot --scene field
```

### 整轮验收与复查

使用未修改过的原版单文件和新的输出目录。构建后运行以下命令。

```sh
python3 playtest/godot-acceptance.py ../review/original.html ../review/session --strict
```

- 录制八个牌桌场景、符文出入槽、互换与撤销。额外在三倍设备像素比下检查双牌的 CSS 尺寸截图和原始设备像素截图。后者不能由前者放大得到。
- 录制协议 `sync-field-v1` 使用浏览器默认合成。长段快进拆成至多 16 ms 的子步，每拍等待宿主和牌桌都推进。在停表的同一时刻调用原有布阵流程，刷新读数后再运行 960 ms。首拍从完整的 16 ms 开始，避免异步资源回调在帧内重建卡牌时先走 3 ms 的最小步长。两版都从真实布阵状态自然停稳，动作录制期间不重置坐标。实战使用真实时钟。
- 状态、时钟、后端和边界始终检查。`--strict` 要求每个通道一致。`--max-pixels N` 另设明显差异上限，任一通道相差超过 16 计一个像素。设备原图用九倍面积换算。未指定像素门槛时仍记录差异。
- 对照有差异时仍然完成性能测量并生成报告，最后返回失败。解压 `godot-review.zip`，打开「打开验收总览.html」。包内含正式单文件、三段逐帧报告、三倍像素对照图、原始统计和输入摘要。原版、原始帧和后期档留在本机目录。
- 已有整轮输出时用 `python3 playtest/renderer-bundle.py ../review/session` 重新打包。两次 Godot 构建之间的逐帧检查可以用 `python3 playtest/renderer-delta.py 旧目录/table 新目录/table --strict`，符文和互换目录另加 `--runes`。打包时会自动附上已有的 `delta.csv`。

### 单独复查卡面模板

在仓库根目录运行 `godot --headless --path godot -s ../playtest/native-layout.gd`，再运行 `node playtest/ui-godot-plates.js`。后者以关闭新模板的独立页面作对照。指定 `PLATE_BEFORE=旧版单文件路径` 可改为对照迁移前的 Godot 构建。两页都读取后期档，逐组比较画面尺寸、含透明通道的原始像素摘要与符文落点。该测试已加入牌桌套件和整轮验收。

固定时钟在空白页建立。只有浏览器在初始化过程中已经越过起点时才重新建立页面，最多重建两次。进入牌桌后失败要保留记录，不重试动作。正式录制核对原生模板、图像取样、状态策略和动画调用，符文另核对词条与落位。各场景报告会留存明显差异最多一帧的无损对照图，离线总览同时列出单独采样的同步开销。

### 启动与慢帧诊断

- 单文件中 Godot 只启动一次。内嵌资源由专用加载器从压缩字节直接解压为流，交给运行时。无需跟踪本地下载进度，也无需克隆一份响应留给下一次初始化。多文件版继续使用官方预加载和进度回调。只在模板摘要与两处接口同时匹配时替换。
- 在包含 `inputs.json`、`before.html` 和 `godot.html` 的验收目录上运行 `node playtest/renderer-start.js 目录 [上版单文件]`。该脚本只允许本机访问指定的构建字节，每次重建浏览器上下文，交替正序和逆序。整轮验收默认测原版和正式版。可选上版只作诊断。响应结束、牌桌挂载与检测到仓库均相对导航起点，和流式实例化有重叠。浏览器进程会复用，不能把所有轮次叫作冷启动。
- `PROFILE_CPU=1 ROUNDS=1 BEFORE=原版 TABLE_HTML=正式版 SHOTS=另测目录 node playtest/pixi-review.js --godot` 单独记录 V8 采样。浏览器的单调时钟与牌桌时钟通过往返时间最短的一次测量换算，保留时间误差估计。按记录到的相邻帧间隔统计采样位置，输出 `sample0.cpuprofile` 与 `slow0.json`。采样数量不能直接当作毫秒，浏览器原生代码与 GPU 等待也不一定有 JavaScript 调用栈。该探针对结果有扰动，不合并到实战帧率里。
- 复核总览按差异掩码摘要列出反复出现的像素位置。只比较坐标集合，不能据此认定颜色也相同。所有变化仍保留在帧统计里。

### 空间有限时保存独立复录

常规验收继续保留完整 PNG。单跑 `renderer-matrix.js` 或 `pixi-review.js --record` 时，可设 `FRAME_BASE` 为前次包含独立 PNG 的同类录制目录，`SHOTS` 必须使用新目录。该模式需要 Node 的 `pngjs`。原始截图仍由浏览器逐帧捕获。相同编号和尺寸时保存 RGBA 逐字节异或差分、原帧相对路径及新截图 RGBA 的 SHA-256 摘要，尺寸不符或缺少基底时保存完整 PNG。差分和基底应一起保留。

`record_frame.py` 在每次比较前重建整幅 RGBA，尺寸或摘要不符即终止。额外的差分来源不参与判定，仍可用 `--pixi-baseline` 指向原版独立录制。全屏比较继续使用 RGB，离屏卡面比较使用 RGBA。无损差分只影响本地素材的占用，离线验收包无需依赖这些文件才能播放。

使用 `python3 playtest/renderer-bundle.py 本轮目录 --previous 上轮目录` 可在总览加入两轮相对原版的逐场景对照。脚本先比对原版、后期档摘要以及每帧的场景、动作、帧号和时钟，防止把不同用例的统计放在同一表中。
