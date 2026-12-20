  // ---------- 部件库（#139 第 3 步：Preact + htm） ----------
  // 页面以后从这里拿部件，不在页面里散写一套。规矩见 docs/ui-kit.md：
  // 部件只拼已有的类，不带自己的颜色；文字照旧走 t()，部件不带文字；外观和老的拼字符串函数逐个一致（kit-check 会比）。
  const { html, render: mount, h, useState, useEffect, useMemo, useRef } = htmPreact;

  const Icon = ({ k }) => html`<div class="art-icon " data-k=${k} data-px="32" style=${artStyle(k, 32)}></div>`;

  // 图集里的一张小图（老的 sprite()）
  const Sprite = ({ k, size }) => html`<span class="art-icon" aria-hidden="true" style=${artStyle(k, size, 3)}></span>`;

  // 细进度条（老的 meter()）：只在画的时候把比例限定在 0–100
  function Meter({ value, max }) {
    const fill = max > 0 ? Math.min(100, Math.max(0, 100 * value / max)) : 0;
    return html`<span class="xp-line" aria-hidden="true"><i style=${`width:${fill.toFixed(2)}%`}></i></span>`;
  }

  // 格子右上角的小标：↑ 更强、↓ 更弱、新、要用
  function CellMark({ mark }) {
    if (mark === "up") return html`<span class="c-tr up">↑</span>`;
    if (mark === "down") return html`<span class="c-tr down">↓</span>`;
    if (mark === "new") return html`<span class="c-tr nw">${t("new")}</span>`;
    if (mark === "use") return html`<span class="c-tr use">${t("cb_use")}</span>`;
    if (mark === "cut") return html`<span class="c-tr cut">${t("sc_mark")}</span>`;
    return null;
  }
  // 与详情按相同顺序逐孔投影，空孔留在原位置。
  function SocketDot({rune}) {
    return h("i",{class:"gem-hole"+(rune?" filled":""),style:rune?{"--gem":coinCol(rune)}:null});
  }
  function SockPips({o}) {
    const n=openN(o);
    if(!n || !o.lines?.length) return null;
    const sockets=o.lines.flatMap(line=>[2,0,1].filter(p=>p<n).map(p=>line[LPOS[p]]?.rune));
    return h("span",{class:"c-sk",role:"img","aria-label":t("hole_count",{used:sockets.filter(Boolean).length,total:sockets.length}),
      style:{"--rows":Math.min(6,sockets.length)}},sockets.map(rune=>h(SocketDot,{rune})));
  }
  // 开箱、镶嵌等上下文通过 props 传入，不改写序列化后的按钮 HTML。
  const rewardAttrs = index => index == null ? {} : {
    "data-gi": index, style: "animation-delay:" + Math.min(180, index * 24) + "ms"
  };
  // 同一张牌在库存、镶嵌候选、材料和接收者列表共用正面与角标。
  function Cell({kind,o,slot,sel,dim,mark,tag,sock,count,nodrag,extra,reward,socket,gi,star,points,jump}) {
    const face=CardFace.spec(kind,o,tag), glyph=kind==="glyph";
    const cls=["cell",extra,glyph?"gl":"c-"+kind,"r"+face.rank,sel&&"sel",dim&&"dim",face.dead&&"dead",o.junk&&"junk"].filter(Boolean).join(" ");
    const at=slot?{"data-slot":slot}:{"data-uid":glyph && reward!=null?undefined:o.uid,"data-k":kind};
    return html`<button class=${cls} aria-pressed=${slot||sel!=null?String(!!sel):undefined}
      ...${at} ...${rewardAttrs(reward)} data-drag=${nodrag||glyph?undefined:"1"}
      data-gi=${gi??reward} data-sock=${socket} data-gjump=${jump} data-mat=${points?o.uid:null}>
      <card-face aria-hidden="true" face=${JSON.stringify(face)}></card-face>
      <span class="c-lv">${face.level}</span><${CellMark} mark=${mark} />
      ${star&&html`<span class="c-star">★</span>`}
      ${tag&&html`<span class="c-bl">${tag}</span>`}
      ${sock&&!glyph&&kind!=="boss"?h(SockPips,{o}):null}
      ${o.lock?html`<span class="c-br c-lock">${t("lock_mark")}</span>`:o.junk?html`<span class="c-br c-junk">${t("junk_mark")}</span>`:count>1?html`<span class="c-br">×${count}</span>`:null}
      <span class="c-nm">${face.name}</span>
      ${points?html`<b class="rune-value">+${points}</b>`:null}
    </button>`;
  }
  // 与词条名称同源，特性单独写在底部，不截掉最后一个字。
  const RuneSign = ({ gl }) => html`<span class="g-rune" aria-hidden="true" style=${"--sign:var(--sign-" + gl.id + ",var(--icon-glyph))"}></span>`;
  const runeSigns = new Map();
  function runeSign(gl) {
    if (!runeSigns.has(gl.id)) runeSigns.set(gl.id, kitMarkup(RuneSign, { gl }));
    return runeSigns.get(gl.id);
  }
  // 符文格子
  const GlyphCell=({gl,...props})=>h(Cell,{...props,kind:"glyph",o:gl});
  // 按钮：tone 是已有的样式（gold 金色主按钮、main 大按钮、wide 整行、sm 小号），可以叠
  const Btn = ({ tone = "", children, ...at }) => html`<button class=${tone} ...${at}>${children}</button>`;
  // 档位键（老的 tierBtn()）：一排里选一个
  const Tier = ({ on, ready, children, ...at }) => html`<button class=${`${on ? "on" : ""}${ready ? " ready" : ""}`} ...${at}>${children}</button>`;
  // 开关键
  const Toggle = ({ on, small, children, ...at }) => html`<button class=${(small ? "sm " : "") + "tog" + (on ? " on" : "")}
    aria-pressed=${String(!!on)} ...${at}>${children}</button>`;
  function TagFilters({ available, value }) {
    if (available.size < 2 && !value) return null;
    // 切换类别后，保留已经选中的词条供玩家取消。
    const ids = TAG_ORDER.filter(id => available.has(id) || id === value);
    if (!ids.length) return null;
    return html`<div class="tag-f">${ids.map(id => html`<${Toggle} key=${id} small on=${id === value}
      data-tagf=${id}>${t((DMG_IDS.includes(id) ? "tag." : "cond.") + id)}</${Toggle}>`)}</div>`;
  }
  // 分页签：items = [{id, label, dot}]，attr 是点了带的 data 名（data-wtab 等）
  // 导航、种类和排序切换共用选项结构，data-* 仍由原页面事件委托处理。
  const Tabs = ({ cls = "wk-tabs", items, value, attr, small = false, ...events }) => html`
    <div class=${cls} ...${events}>${items.map(it => html`<button key=${it.id}
      aria-pressed=${String(value === it.id)} class=${(small ? "sm " : "") + (value === it.id ? "on" : "")} disabled=${it.disabled}
      ...${{ [attr]: it.id }}>${it.label}${it.dot ? html`<span class="bd dot"></span>` : null}</button>`)}</div>`;

  // 布置、仓库的格位数据来源不同，卡牌结构和放置标记只组装一次。
  function stockCell(k, o, count, selected, floor, props) {
    if (k === "glyph") return h(GlyphCell, { key:"g" + o.uid, gl:o, count, sel:selected });
    const tag = floor != null ? t("floor", { n:S().floors[floor].depth }) : "";
    return h(Cell, { key:k + o.uid, kind:k, o, tag, count, sel:selected, ...props });
  }

  // 稀有度牌
  const Chip = ({ rar, children }) => html`<span class=${`dc-chip${rar != null ? " rar" + rar : ""}`}>${children}</span>`;
  // 目标页的一行（老的 milestones 里的 add()）：图标、一句话、可选进度
  const Milestone = ({ icon, text, value, max, ...at }) => html`<div class=${`milestone${Object.keys(at).length ? " go" : ""}`} ...${at}><${Sprite} k=${icon} size=${32} /><span>${text}</span>${max ? html`<strong>${nf(value)} / ${nf(max)}</strong><${Meter} value=${value} max=${max} />` : null}</div>`;
  // 战报与地区共用一行读数，单位跟随数值，说明另起一行。
  function Readings({ items }) {
    return html`<div class="readings">${items.map(([label, value, note, warn]) => html`
      <div><small>${label}</small><b class=${warn ? "warn" : ""}>${value}</b>${note ? html`<small>${note}</small>` : null}</div>`)}</div>`;
  }
  // 带标题的一块
  const Section = ({ cls = "milestones", title, children }) => html`<section class=${cls}><h3>${title}</h3>${children}</section>`;
  // “还没有……”
  const Empty = ({ children }) => html`<div class="dk-none">${children}</div>`;
  // 还是拼字符串的那一小段（词条小卡、效果句）：包在一个元素里原样放进去，只在字符串变了时重写。
  // 词条小卡换成部件以后逐个去掉，新代码不用它。
  const Raw = ({ as = "span", markup, ...at }) => h(as, { ...at, dangerouslySetInnerHTML: { __html: markup } });


  function GlyphChoices({ fit, uid, slot, preferred }) {
    return fit.map(gl => h(GlyphCell, { key:gl.uid, gl, sel:preferred?gl.uid===preferred:null, socket:uid + ":" + gl.uid + ":" + slot }));
  }

  // 长列表只挂载可见行与上下缓冲。占位跨整行，沿用 CSS 列数、间距和卡高。
  // 字符串与离屏结构对照没有滚动容器，输出完整列表。
  const GridSnapshot = htmPreact.createContext(false);
  // 每种网格只记上一次首屏的尺寸。卡片、滚动位置和选择不跨页缓存。
  const gridSizes = new Map();
  function CardGrid({ cards, ...attrs }) {
    const snapshot = htmPreact.useContext(GridSnapshot);
    const root = useRef(null);
    const layout = attrs.id + ":" + attrs.class;
    const [range, setRange] = useState(() => {
      const last = gridSizes.get(layout);
      return last && last.width === innerWidth && last.height === innerHeight ? last.first : null;
    });
    const size = Array.isArray(cards) ? cards.length : 0;
    const windowed = !snapshot && size > 60 && typeof ResizeObserver !== "undefined";
    const selected = windowed ? cards.findIndex(c => c.props?.sel) : -1;
    const metrics = useRef(null);
    // 连续 Tab 时保留完整的浏览器焦点顺序，避免移动缓冲行时失焦。
    // 焦点离开列表后按当前滚动位置恢复分段显示。
    const [keyboard, setKeyboard] = useState(false);
    function onKeyDown(e) {
      if (e.key === "Tab" && !keyboard) setKeyboard(true);
    }
    function onBlur(e) {
      if (keyboard && e.relatedTarget && !root.current.contains(e.relatedTarget)) {
        update();
        setKeyboard(false);
      }
    }
    function update() {
      const m = metrics.current, el = root.current;
      if (!el || !windowed || !m) return;
      const start = Math.max(0, Math.floor(el.scrollTop / m.pitch) - 1);
      const end = Math.min(m.rows, Math.ceil((el.scrollTop + el.clientHeight) / m.pitch) + 1);
      setRange(prev => prev && prev.start === start && prev.end === end && prev.cols === m.cols ? prev : { start, end, cols:m.cols });
    }
    htmPreact.useLayoutEffect(() => {
      if (!windowed) { metrics.current = null; return; }
      const el = root.current;
      const measure = () => {
        if (!el.isConnected || !el.clientWidth) return;
        const style = getComputedStyle(el), cols = style.gridTemplateColumns.split(" ").length;
        const pitch = parseFloat(style.gridAutoRows) + parseFloat(style.rowGap);
        if (!(pitch > 0)) return;
        const first = { start:0, cols, end:Math.ceil(el.clientHeight / pitch) + 1 };
        gridSizes.set(layout, { width:innerWidth, height:innerHeight, first });
        metrics.current = { cols, pitch, rows:Math.ceil(size / cols) };
        update();
      };
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      // 首次测量、列表改变与外部定位要立刻校正。重开已有尺寸的网格时由观察器复核。
      if (!range || metrics.current || selected > 0) measure();
      return () => observer.disconnect();
    }, [windowed, size, layout]);
    htmPreact.useLayoutEffect(() => {
      const m = metrics.current;
      if (selected < 0 || !m || attrs.id !== "wk-grid") return;
      const el = root.current, top = Math.floor(selected / m.cols) * m.pitch;
      if (top < el.scrollTop || top + m.pitch > el.scrollTop + el.clientHeight) {
        el.scrollTop = top;
        update();
      }
    }, [selected, windowed, attrs.id]);
    let body = cards;
    if (windowed && !keyboard) {
      const cols = range?.cols || Math.max(1, Math.floor((WIDE() ? innerWidth / 2 : innerWidth) / 73));
      const rows = Math.ceil(size / cols), start = Math.min(rows - 1, range?.start || 0);
      const end = Math.min(rows, Math.max(start + 1, range?.end || 6));
      const spacer = n => n > 0 ? h("div", { "aria-hidden":"true", style:{ gridColumn:"1 / -1", gridRow:"span " + n } }) : null;
      body = [spacer(start), ...cards.slice(start * cols, end * cols), spacer(rows - end)];
    }
    return h("div", { ...attrs, ref:root, ...(windowed && { onScroll:keyboard ? undefined : update, onKeyDown, onBlurCapture:onBlur }) }, body);
  }
  const CardMini=({gl})=>html`<card-face mini="1" aria-hidden="true" face=${JSON.stringify(CardFace.spec("glyph",gl))}></card-face>`;
