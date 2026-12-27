# tower

多层地城挂机游戏。魔王守塔，拦下来犯的冒险者，养层主和部下。

```sh
npm ci --prefix web/pixi --ignore-scripts  # 首次构建或锁文件更新时安装
python3 web/build.py        # 正式牌桌 dist/index.html，内嵌 PixiJS，可直接打开
python3 web/build.py --canvas  # 另存 Canvas 对照版 dist/canvas.html
node playtest/bot.js 10 7   # 机器人跑 10 分钟，种子 7
```

正式入口 `dist/index.html` 默认打开[牌桌](docs/design/74-table-rail.md)。战场在上，仓库居中，工坊和手牌在下。新档的五张牌已上阵，收起战场即可在仓库查看。加 `?legacyTable` 可对照旧布局。

干活的规矩见 [AGENTS.md](AGENTS.md)，设计稿在 [docs/](docs/)，已定的决定在 [docs/decisions.md](docs/decisions.md)。
