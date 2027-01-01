# tower

多层地城挂机游戏。魔王守塔，拦下来犯的冒险者，养层主和部下。

```sh
npm ci --prefix web/pixi --ignore-scripts  # 首次构建或锁文件更新时安装
python3 -m pip install fonttools brotli  # 整桌版像素字体
python3 web/build.py           # Godot 整桌 dist/index.html 和嵌入对照版 dist/embedded.html
python3 web/build.py --native  # 只打整桌版 dist/native.html
python3 web/build.py --godot   # 与无参数构建相同
python3 web/build.py --pixi    # 另存 PixiJS 对照版 dist/pixi.html
python3 web/build.py --canvas  # 另存 Canvas 对照版 dist/canvas.html
node playtest/bot.js 10 7   # 机器人跑 10 分钟，种子 7
```

[Godot 构建与验收](docs/design/78-godot.md)需要同版本的单线程 Web 导出模板。无参数构建和 `--godot` 均固定生成 Godot 版。缺少工具时停止构建，保留上一次正式产物。

正式入口 `dist/index.html` 默认打开[牌桌](docs/design/74-table-rail.md)。战场在上，仓库居中，工坊和手牌在下。新档的五张牌已上阵，收起战场即可在仓库查看。[整桌版](docs/design/80-native-table.md)与 `dist/native.html` 内容相同。原版可打开 `dist/embedded.html`，旧布局用 `dist/embedded.html?legacyTable`。首次运行读取同源旧档，之后进度分别保存。

[整桌验收](docs/design/90-rune-return.md#整桌验收入口)包括后期档逐帧复核、双牌运动轨迹和独立性能测量。

干活的规矩见 [AGENTS.md](AGENTS.md)，设计稿在 [docs/](docs/)，已定的决定在 [docs/decisions.md](docs/decisions.md)。
