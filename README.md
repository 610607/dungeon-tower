# 魔物培育和 tower

主线是魔物培育，在 `monster/`，见 [monster/README.md](monster/README.md)。

tower 已冻结：多层地城挂机游戏。魔王守塔，拦下来犯的冒险者，养层主和部下。

```sh
python3 web/build.py        # 打成 dist/index.html，浏览器直接打开
node playtest/bot.js 10 7   # 机器人跑 10 分钟，种子 7
```

干活的规矩见 [AGENTS.md](AGENTS.md)，设计稿在 [docs/](docs/)，已定的决定在 [docs/decisions.md](docs/decisions.md)。
