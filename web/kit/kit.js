  // ---------- 部件库（#139 第 3 步：Preact + htm） ----------
  // 页面以后从这里拿部件，不在页面里散写一套。规矩见 docs/ui-kit.md：
  // 部件只拼已有的类，不带自己的颜色；文字照旧走 t()，部件不带文字；外观和老的拼字符串函数逐个一致（kit-check 会比）。
  const { html, render: mount, h, useState, useEffect, useMemo, useRef } = htmPreact;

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
  // 符文孔的小点（老的 sockPips()）
  function SockPips({ o }) {
    const nS = G.socketsOf(o); if (!nS) return null;
    const used = G.usedSockets(o), free = used < nS && glyphs().length > 0;
    if (nS > 4) return html`<span class=${`c-sk txt${free ? " free" : ""}`}>${used}/${nS}</span>`;
    const on = (o.lines || []).flatMap(ln => ["do", "cond", "when"].map(p => ln[p] && ln[p].rune)).filter(Boolean);
    return html`<span class="c-sk">${Array.from({ length: nS }, (_, i) => i < used ? html`<i class="on" style=${`--c:${coinCol(on[i])}`}></i>` : html`<i class=${free ? "free" : ""}></i>`)}</span>`;
  }
  // 一件东西的格子（老的 cellHtml()）：kind = item / mob / boss
  // extra：紧跟在 cell 后面的类名（合成台的产出格 cb-out）
  function Cell({ kind, o, slot, sel, dim, mark, tag, sock, count, nodrag, extra }) {
    const cls = `cell ${extra ? extra + " " : ""}c-${kind} r${rarOf(kind, o)}${sel ? " sel" : ""}${dim ? " dim" : ""}${o.revive > 0 ? " dead" : ""}`;
    const lv = kind === "boss" ? o.lv : (o.ilvl || 1);
    const at = slot ? { "data-slot": slot } : { "data-uid": o.uid, "data-k": kind };
    return html`<button class=${cls} aria-pressed=${slot || sel != null ? String(!!sel) : undefined} ...${at} data-drag=${nodrag ? undefined : "1"}>
      <div class="art-icon c-art" style=${artStyle(artOf(kind, o, !!slot), 48)}></div><span class="c-lv">${lv}</span><${CellMark} mark=${mark} />${tag ? html`<span class="c-bl">${tag}</span>` : null}${sock && kind !== "boss" ? html`<${SockPips} o=${o} />` : null}${o.lock ? html`<span class="c-br">${t("lock_mark")}</span>` : count > 1 ? html`<span class="c-br">×${count}</span>` : null}<span class="c-nm">${nameOf(kind, o)}</span>
    </button>`;
  }
  // 符文格子（老的 glyphCell()）
  const GlyphCell = ({ gl, sel, gi, star, count }) => html`<button class=${`cell gl t${gl.t || 1}${sel ? " sel" : ""}`} data-uid=${gl.uid} data-k="glyph" data-gi=${gi != null ? gi : undefined}>
    <span class="g-rune">${t("affix_name." + gl.id).slice(-1)}</span><span class="c-lv">${tierLab(gl.t)}</span>${star ? html`<span class="c-star">★</span>` : null}${count > 1 ? html`<span class="c-br">×${count}</span>` : null}<span class="c-nm">${affixFace(gl)}</span>
  </button>`;

  // 按钮：tone 是已有的样式（gold 金色主按钮、main 大按钮、wide 整行、sm 小号），可以叠
  const Btn = ({ tone = "", children, ...at }) => html`<button class=${tone} ...${at}>${children}</button>`;
  // 档位键（老的 tierBtn()）：一排里选一个
  const Tier = ({ on, ready, children, ...at }) => html`<button class=${`${on ? "on" : ""}${ready ? " ready" : ""}`} ...${at}>${children}</button>`;
  // 开关键
  const Toggle = ({ on, children, ...at }) => html`<button class=${`tog ${on ? "on" : ""}`} ...${at}>${children}</button>`;
  // 分页签：items = [{id, label, dot}]，attr 是点了带的 data 名（data-wtab 等）
  const Tabs = ({ cls = "wk-tabs", items, value, attr }) => html`<div class=${cls}>${items.map(it => html`<button class=${value === it.id ? "on" : ""} ...${{ [attr]: it.id }}>${it.label}${it.dot ? html`<span class="bd dot"></span>` : null}</button>`)}</div>`;
  // 稀有度牌
  const Chip = ({ rar, children }) => html`<span class=${`dc-chip${rar != null ? " rar" + rar : ""}`}>${children}</span>`;
  // 目标页的一行（老的 milestones 里的 add()）：图标、一句话、可选进度
  const Milestone = ({ icon, text, value, max, ...at }) => html`<div class=${`milestone${Object.keys(at).length ? " go" : ""}`} ...${at}><${Sprite} k=${icon} size=${32} /><span>${text}</span>${max ? html`<strong>${nf(value)} / ${nf(max)}</strong><${Meter} value=${value} max=${max} />` : null}</div>`;
  // 带标题的一块
  const Section = ({ cls = "milestones", title, children }) => html`<section class=${cls}><h3>${title}</h3>${children}</section>`;
  // “还没有……”
  const Empty = ({ children }) => html`<div class="dk-none">${children}</div>`;
  // 还是拼字符串的那一小段（词条小卡、效果句）：包在一个元素里原样放进去，只在字符串变了时重写。
  // 词条小卡换成部件以后逐个去掉，新代码不用它。
  const Raw = ({ as = "span", markup, ...at }) => h(as, { ...at, dangerouslySetInnerHTML: { __html: markup } });
