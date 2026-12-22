# 美术成品包怎么进游戏

美术在 `610607/art-tools` 出图，只往游戏给一样东西：成品包 `tower/dist/`（2026-12-13 以前的提交在 `court48/dist/`，取包两种都认）。tower 按提交号取它，不签出美术仓库，美术那边也不读写这里。

## 包里有什么

31 个文件，进 `web/` 后的位置：

- `web/party48.png`、`wardrobe48.png`、`faces48.png`、`treasury.png`、`hall.png`、`battle.png`：图。
- `web/beasts.png`、`beasts.json`：整只的兽形层主（鼠王、炎魔），一个姿势一格（待机、出手、受击、倒地）。
- `web/scenes.png`、`scenes.json`：牌桌的地区牌、营地牌图窗，每张 296×150，key 是 `map:<地区>`、`camp:<营地>`。加了地区或营地，先去美术仓库 `barista/` 补图。
- `web/party48.js`、`web/party-layer.js`：纸娃娃渲染器（归美术）。
- `web/company48/`：骨架、动作、战斗适配、舞台、名录、槽位表这些运行脚本和数据，加 `catalog.json`、`bust-parts.png`、`library.json.gz`。
- `web/leaders.json`：美术用的层主名单。
- `web/company48/manifest.sha256`：上面每个文件的校验值。

这些文件不在这里手改，要改去美术仓库改。

## 换一版美术

```sh
node playtest/art.js fetch <美术仓库的提交号>   # 取包进 web/，删掉新包里没有的旧文件，改 art.lock
node playtest/manifest.js --remote             # 核对：web/ 和清单一致、层主名单没过期、和美术仓库那个提交一致
python3 web/build.py
node playtest/art-party.js && node playtest/art-battle.js   # 进游戏点一遍
```

然后开合并请求，写明换到哪个提交、图变了什么。本机签着美术仓库时可以 `ART_TOOLS=<路径> node playtest/art.js fetch --local`，取它当前的 `court48/dist/`（只用来试，合并前换成真的提交号）。

`art.lock` 记着现在用哪个提交。自动检查跑 `node playtest/manifest.js --remote`。

## 层主名单

美术要知道哪些角色是层主。名单由这里导出：`node playtest/art.js leaders`，输出提交进美术仓库的 `tower/defenders/party/leaders.json`。这里改了 `content/tower.json` 的层主而名单没跟上，`manifest.js` 会报错：先去美术仓库更新名单、出新包，再回来取。

## 浏览器检查

- `node playtest/art-party.js [截图目录]`：常规开局里来客的头像和衣装、俘虏、收编、换装、上阵、层主、导出导入。390 和 1280 两个宽度。
- `node playtest/art-battle.js [截图目录]`：六人试玩页 `dist/company.html` 里的换人、加位、第二个俘虏、分开穿戴、追踪。
- 两个都先跑 `web/build.py`（常规和 `--company` 各一次）。浏览器用 Playwright 的 Chromium，或环境变量 `CHROME` 指定。截图默认写到系统临时目录，不进仓库。

六人试玩页的开局在 `web/preview/`（`preview.json` 是名册，`start.js` 是开局），`python3 web/build.py --company` 打成 `dist/company.html`，美术也用它看效果。

## 守方怎么画（12-14，美术包 68580c6）

- 守方人形走纸娃娃（`web/ui/wardrobe.js` 的 `defenderLook`）：骷髅兵（两种形态）、死神、巫妖、幻术师、魅魔、美杜莎（`manticore`）、吸血鬼（小怪 `bat` 的人形那一档）。死神默认拿幽月镰。换装只在守方之间换：美术那边冒险者和守方的部件互穿会报错。
- 收编来的勇者层主（`from` 的，比如 `hero_knight`）还是本人的样子，不换成美术画的圣骑士。
- 鼠王、炎魔用 `beasts.png`：`web/court.py` 切成 `boss.<id>`、`.attack`、`.hurt`、`.down`，战斗里按出手、受击、倒地换格，翻过来朝左。
- 别的小怪的人形档还用旧的第一卷图（`wardrobe48.png`）。
- 宝箱六档开关（`chest.<档>`、`chest.<档>.open`）、霜石道具图、12-12 那批天赋图标取宝库图集 144–167（`layout.json` 的 `extra`）。霜石的传说化身那格还借着。
