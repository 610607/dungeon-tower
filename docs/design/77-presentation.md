# 统一表现层与原生布局

沿用[操作流程](47-card-flows.md)、[状态机](53-interaction.generated.md)、[视觉反馈](75-vfx.md)和[逐帧验收](76-render-acceptance.md)。正式版和样机从同一个 CardKit.present 入口取得布局、视觉时钟和绘制后端。

## 每次输入的交接

```mermaid
flowchart TD
  A[命中原实体] --> B{状态机许可}
  B -->|拒绝| C[原牌抖动闪红]
  B -->|浏览或预览| D[读当前几何与候选位置]
  B -->|释放且有效| E[交易机提交一次]
  E --> D
  D --> F[layout 同步更新目标框和原节点]
  F --> G[共享队列推进位置、速度与折页]
  G --> H[写回姿态与堆叠顺序]
  H --> I[采样闪光和粒子]
  H --> J{到达}
  J -->|否| G
  J -->|是| K[释放临时节点并通知落定]
  G -->|换焦或反向| L[撤销旧回调并继承位置速度]
  L --> D
```

浏览、悬停和让位不改变归属。布局写入按原顺序同步执行，避免读到上一帧命中框。表现层只能报告到达或中断。规则、扣料、领取、换上与存档写入保留在业务侧。

## 迁移清单

|区域|原来分散的表现|公共入口与验收条件|
|---|---|---|
|手牌和牌堆|弧度、插入标记、牌层深度、折返|layout.hand、marker、stack。滚动后按可见中心重算，首牌在前，收拢中可重抓|
|战场和仓库|原位框、滚动留白、超出提示、拖动代理|origin、inset、badge、stack.flight。交接时保留唯一实体，落位清空飞行尺寸|
|详情和双牌|焦点高度、战位锚点、词条列宽、基准标记|layout.detail 计算可用区域，present.detail 续接轨迹。较长一列决定两列宽度，换基准不换左右位置|
|符文|孔位预览、挤出旧符文、扇面收展、吸收透明度|socket、aside、fold、stack.flight。拖动和卸下共用槽框，元素重量仍取自原配置|
|动作栏和状态牌|避让、滑入滑出、浮动工具、状态提示|menu、slide、tools、status。先撤命中再退场，关闭后不抢焦|
|城务|遮罩、树节点和连线、悬赏编队、战报背面、试穿|court、tree、bounty、caption、actor。reader 共用 home 和 focus，返回只退一层|
|关联牌和工坊|展开和回收、工具栏、奖励与手牌复位|layout.deck、reserve、rewards、hold。打断时撤回旧完成回调|
|开箱|扇形位置、翻牌、收回|layout.loot、rewards.deal。revealing → shown 时清除牌背与临时粒子，stowing 只负责归位|

## 渲染边界

- [布局](../../web/ui/card-layout.js)负责动态几何、层级、颜色和原节点的样式写入。[关联牌](../../web/ui/card-deck.js)按实例保留弹簧。姿态与规则共用实体编号。
- [共享样式](../../web/ui/card-motion.css)定义 24 组时值、缓动与动画引用，主桌 5 组关键帧。[城务](../../web/ui/card-court-motion.css)在 Shadow DOM 内定义另 2 组。选择器保留原位置、优先级和减弱动效媒体条件。浏览器继续合成 CSS 过渡与伪元素。
- DOM 保留容器、文案、按钮、滚动、原生焦点、无障碍语义和命中。静态网格、排版、媒体查询和状态选择器仍由各页 CSS 表达。原始 UI 的输入停留、搜索防抖、通知文本时限、战斗采样和断言不推进卡牌动画。
- PixiJS 和 Canvas 继续共用卡面与物理参数，后端切换不复制实体。独立旧版 classic.html、六人试玩入口、旧系统回退页不在本轮改造范围。

## 调试与强制检查

1. 先读 desk 对应机器，再查看 CardKit.present.inspect() 中的主动反馈。原生过渡用 CardKit.present.inspectCSS(document.documentElement)，城务传入 Shadow DOM 内的 main。弹簧读取对应主体的位置与速度。
2. 新动作从状态机已接受的事件进入。连续姿态用 frame 或 next，可取消的停留用 hold 和 cancel。同通道反馈替换时，旧回调只释放自己的资源。帧后高光用 after。
3. 页面不得直接写 style、创建动画、定义关键帧或绕过接口调用 GPU。新增原生过渡用共享时值，保留减弱、退出和反转路径。测试见 playtest/card-lab.test.js。
4. 使用 playtest/layout-styles.js 对照构建后的桌面和城务样式。逐帧检查以 PNG 和状态记录为准，录屏只用于回看。
