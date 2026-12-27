# 牌桌渲染对照

在仓库根目录使用原有 Web 构建环境，另装锁定的 PixiJS 依赖。

```sh
npm ci --prefix web/pixi --ignore-scripts
python3 web/build.py
python3 web/build.py --canvas
CHROMIUM_PATH=/usr/bin/chromium node playtest/table-suite.js --pixi
```

正式入口 dist/index.html 内嵌 PixiJS。--pixi 仍输出相同内容到 dist/pixi.html，--canvas 输出 dist/canvas.html。三者共用 [表现层](../ui/card-presentation.js)，WebGL 不可用时自动回退。用独立浏览器上下文分别导入 web/preview/late.save，避免共用同源存档。当前 Canvas 构建可用于排查后端差异，历史对照须保留原始单文件。

- 拖战场首张牌到仓库，按 Esc 取消。检查原位无副本，退回后没有残留网格。
- 点开宝箱怪，指针划过画像。确认闪光避开正文，展开词条后消失。对比两牌并切换基准。
- 检查手牌收放、战位互换、符文拆装。重点看提牌和落位时 Canvas 与网格之间是否跳变。

## 渲染和交接

CardKit.present 只读本帧位姿。原有 painter 生成像素字、画像、血条和折页纹理，PixiJS 通过一个 WebGL 上下文绘制牌面网格、闪光和粒子。牌面、形变结果写回原有节点，扫光只输出高光像素，沿原卡边界合成，不接收输入。飞行和落位沿用同一画布的 CSS 变换、遮挡、透明度和裁切，避免两个可见层竞争。纹理版本随重画和混合变化，平面缓存最多保留 80 项。

- 卡面先 paint 再 painted。复用纹理对象绘制新内容时必须更新版本，避免保留旧血条。
- 物理与折页更新完成后执行 after。闪光只能读取终态，不能调用详情 wake 或推进翻面弹簧。退出、翻面、展开和取符文都撤掉闪光。
- 符文和治疗共用 pixels。位置、节奏、颜色和结束条件由原有状态机与元素配置决定。WebGL 失效时切回相同矩形的 Canvas 绘制。

## 验收

```sh
export CHROMIUM_PATH=/usr/bin/chromium
export SHOTS=../review/pixi2
node playtest/pixi-review.js --record
node playtest/pixi-review.js --verify
python3 playtest/pixi-frames.py
node playtest/pixi-review.js
```

可用 ORIGINAL 指向之前保存的单文件原版。录制时对齐两个 iframe 的虚拟时钟后再导入存档。等两边仓库完成初始排布，暂停战斗后每 16 毫秒保存一张 PNG 和一条记录。时钟、运动状态、符文状态、焦点和折页进度、飞行画布边界必须逐帧相同。用 NumPy、Pillow、ffmpeg 和中文字体生成 frames.csv 与 compare.mp4。可用 CJK_FONT 指定字体。图像另查亮度、错层和落位重影。检查结果只覆盖脚本所走路径。

性能测试在无截图、真实时钟下交替跑三轮。perf 文件记录帧间隔、长任务和主线程耗时。帧间隔包含等待和交互，不能当作独立 GPU 耗时。调试时在牌桌 iframe 查看 cardGPU.stats 的提交次数、缓存次数与降级原因。cardGPU.count 统计尚未结束的飞行牌与闪光，不包含静态缓存。

### 2026-12-25 后期档复测

对照为本次修改前保留的默认构建。390 × 844 录制 412 帧，覆盖战位提牌、取消回位、详情开合、扫光、折页、符文出槽与装回。每帧的运动状态、符文状态、焦点、展开进度、飞行层数量和边界均与对照相同。像素存在差异，来源包括新增高光、纸张网格采样和编辑时只点亮当前宿主。逐帧结论仅适用于此路径，不外推到城务、所有牌型或不同刷新率。

在 Chromium 的 SwiftShader 环境下，后期档开启战斗，交替三轮。下表取每个指标的中位数。

|版本|平均帧率|帧间隔 P95|慢帧占比（超过 50.5 ms）|主线程忙碌 ms/s|
|---|---:|---:|---:|---:|
|Canvas|41.1|50.0 ms|3.3%|615|
|PixiJS|31.5|66.7 ms|6.3%|809|

调整前 PixiJS 的平均帧率中位数为 23.8。第 256 帧提起符文时牌面提交从 108 次减为 3 次，第 286 帧拆下时从 136 次减为 33 次。原版三轮平均帧率范围为 31.2 到 45.1，试验版为 31.3 到 33.2。此轮为独立入口阶段的历史数据，分项开销见下方慢帧复测。

### 六条操作路径

参见[逐帧验收矩阵与复录命令](../../docs/design/76-render-acceptance.md)。先核对原始 PNG 和每帧状态，通过后再单独测真实时钟。录制工具用同一输入分别驱动迁移前的 Canvas 单文件和当前 PixiJS 单文件，不能把两个地址都指向当前构建。

- CardKit.paperStrips 统一弯曲剖面、斜率和 0.4 像素的接缝。WebGL 相邻纸片保留独立边界。
- CardKit.present.folio 接收城务的展开量与交接比例。天赋、远征随展开混合，悬赏和战报只在接近侧面时交接。静止端点按页面对象和绘制版本复用。
- 高品质正面悬停才有闪光。浏览状态离开 single 时撤下光层，双牌比对不接受悬停闪光。
- 平牌首帧保存副本。只有尺寸与版本相同才复用，变形后重算顶点，不能复用前一帧血条、翻面文字和词条。

### 慢帧复测

把本轮调整前的 PixiJS 单文件保存成 before.html，迁移前的 Canvas 单文件保存成 original.html。两次测试分开运行，关闭录屏和其他压力测试。第一组只定位开销，第二组不注入计时器。

```sh
export BEFORE=../review/slow/before.html ORIGINAL=../review/slow/original.html
PROFILE=1 ROUNDS=2 SHOTS=../review/slow/cost node playtest/pixi-review.js
python3 playtest/renderer-costs.py ../review/slow/cost
SHOTS=../review/slow/perf node playtest/pixi-review.js
python3 playtest/renderer-perf.py ../review/slow/perf
```

采样代码只在 Playwright 的牌桌 iframe 中运行，不打入发布包。trace.csv 每行是两次动画帧回调之间的调用汇总，记录区间起点的浏览、输入、符文与运动状态。costs.csv 区分所有帧和超过 50.5 ms 的帧。回调间隔与实际画面提交可能相差一拍，分析峰值时要看相邻帧。

|阶段|边界|
|---|---|
|上传|WebGL 的 texImage2D 和 texSubImage2D，含纹理存储分配调用|
|绘制提交|PixiJS WebGLRenderer.render 扣除其内部的上传调用|
|回写|Canvas 2D 从共享 WebGL 画布 drawImage，含可能发生的同步等待|

这些数值是主线程同步调用的墙钟时间。没有插入 gl.finish 或 readPixels。异步 GPU 耗时不能从这三列直接推断。原始卡面绘制、DOM 布局、CPU 端画布复制等计入整体帧间隔，不计入上述三列。主测试另记录导航到仓库可见的时间，包含加载、字体和图片解码，不能单独代表着色器预热成本。

同一张牌的内容已在目标画布完成时，保留版本号并跳过往返。等尺寸直接复制，平直且双轴均不放大的纸片按原版最近邻采样。缩略牌使用 copy 同时清除透明边距。弯曲、放大、闪光和粒子仍经 WebGL。共享画布按 64 像素扩容，贴回时只读取实际区域。首个粒子批次和纸片着色器在隐藏缓冲区初始化，不推进状态机或生成可见效果。
