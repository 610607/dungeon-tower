# 魔物培育

新的主线原型：魔王培育魔物，和冒险者小队回合制对战。魔物、器官、标签三层，标签在同一个容器里相遇就反应；抽牌以后，一回合内没有随机。和 tower 的代码互不引用。

试玩页：https://claude.ai/artifact/KZ2Pn5awJbXeWNTq12G7K8

```sh
node monster/build.js       # 打成 dist/monster.html，浏览器直接打开
node monster/check.js 600   # 逻辑检查：随机阵容、三种打法，每一步查层数、上限、倒下、僵局；后面可以再写种子
node monster/smoke.js       # 冒烟，要 Playwright：手机和桌面宽度各开局、打完一场
node monster/cli.js         # 文字版，写着用法，给模型试玩用
```

- `demo/`：对外试玩版的成品（新美术，单个网页），合并到 `main` 后由 `.github/workflows/pages.yml` 发布到 https://610607.github.io/dungeon-tower/ 。不在这里手改：源码在项目文件夹 `art-restyle/`，用 `monster-demo/pack.mjs` 打包后整份换掉。玩家存档键 `ml-art-run`、`ml-art-meta` 不改名。
- `logic.js`：规则和数据，**只有这一份**。页面、文字版、检查脚本都读它，改规则只改这里。
- `ui.js`、`style.css`、`template.html`：页面。
- 每次改规则先过 `check.js`。它的胜率只用来比较打法，阵容是随机的，不是真实胜率。

现在还是原型：文字和数字直接写在 `logic.js` 里。机制定了以后规则搬进 Rust 的游戏层（设计者 2027-01-01），文字到时放进 `locales/`。

2027-01-02 以前的版本、试玩报告、示意图在项目文件夹 `monster-lab/`。
