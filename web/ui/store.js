  // 界面状态（#139 第 2 步）：在哪页、看哪层、选中了什么，都收在 ui 这一个对象里。
  // 局面（G.state）归核心；这里只放“界面怎么看局面”。以后 Preact 组件从这里读、往这里写。
  // 字段固定：写错名字在开发版直接报错，不会悄悄多出一个全局变量。
  const ui = (() => {
    const st = {
      tab: "here",        // 右栏页签
      activeFi: 0,        // 看哪一层
      slotSel: null,      // 层主页选中的槽 {kind, fi, si}
      // 同时只能选中一个牌库实例。比较槽独立保留，预览和手选不可互相冒充。
      selection: null,
      get sel() { return this.selection?.scope==="store" ? this.selection.card : null; },
      set sel(card) {
        if(card) this.selection={scope:"store",card};
        else if(this.sel) this.selection=null;
      },
      get pick() { return this.selection?.scope==="reserve" ? this.selection.card : null; },
      set pick(card) {
        if(card) this.selection={scope:"reserve",card};
        else if(this.pick) this.selection=null;
      },
      dkKind: "mob",      // 层主页仓库的分类
      dkDetail: false,    // 手机上详情抽屉开没开
      wkTab: "store",     // 合成页的分页（仓库、合成、分解）
      peek: null,         // 合成、分解页点开看的那件
      bagKind: "all",     // 合成页仓库的分类
      tagF: null,         // 仓库按词条筛（null = 不筛）
      filter: "all",      // 页面筛选
      teamSel: null,      // 图鉴选中的
      teamView: "unit",   // 图鉴看单位还是形态
      treeZoom: 1,        // 天赋树的缩放（天赋页、层主天赋弹窗共用）
      runeSel: null,      // 天赋页选中的节点
      btUid: null,        // 层主专精看的哪个层主
      btSel: null,        // 层主专精选中的节点
      loot: [],           // 最近掉落（界面自己记，不进存档）{at, src, kind, uid}
      dragOver: null,     // 桌面拖动时悬停的格位 {kind, fi, si}
      paused: false,
      speed: 1,
    };
    if (!devBuild) return st;
    return new Proxy(st, {
      set(t, k, v) { if (!(k in t)) throw new Error("ui." + String(k) + " 不是界面状态"); t[k] = v; return true; },
      get(t, k) { if (typeof k === "string" && !(k in t) && k !== "toJSON" && k !== "then") throw new Error("ui." + k + " 不是界面状态"); return t[k]; },
    });
  })();
