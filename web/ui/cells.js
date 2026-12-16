  function cellHtml(kind, o, op) {
    const attrs = op.slot ? `data-slot="${op.slot}"` : `data-uid="${o.uid}" data-k="${kind}"`;
    const cls = `cell c-${kind} r${rarOf(kind, o)}${op.sel ? " sel" : ""}${op.dim ? " dim" : ""}${o.revive > 0 ? " dead" : ""}`;
    const tr = op.mark === "up" ? `<span class="c-tr up">↑</span>` : op.mark === "down" ? `<span class="c-tr down">↓</span>` : op.mark === "new" ? `<span class="c-tr nw">${t("new")}</span>` : op.mark === "use" ? `<span class="c-tr use">${t("cb_use")}</span>` : op.mark === "cut" ? `<span class="c-tr cut">${t("sc_mark")}</span>` : "";
    const lv = kind === "boss" ? o.lv : (o.ilvl || 1);
    return `<button class="${cls}" ${op.slot || op.sel != null ? `aria-pressed="${!!op.sel}"` : ""} ${attrs} ${op.nodrag ? "" : 'data-drag="1"'}><div class="art-icon c-art" style="${artStyle(artOf(kind, o, !!op.slot), 48)}"></div><span class="c-lv">${lv}</span>${tr}${op.tag ? `<span class="c-bl">${op.tag}</span>` : ""}${op.sock && kind !== "boss" ? sockPips(o) : ""}${o.lock ? `<span class="c-br">${t("lock_mark")}</span>` : op.count > 1 ? `<span class="c-br">×${op.count}</span>` : ""}<span class="c-nm">${nameOf(kind, o)}</span></button>`;
  }
  // 词条句上开着的位置：实心=盖着符文，空心=空位（默认值）。位置多时写成 镶/开
  function sockPips(o) {
    const nS = G.socketsOf(o); if (!nS) return "";
    const used = G.usedSockets(o), free = used < nS && glyphs().length > 0;
    if (nS > 4) return `<span class="c-sk txt${free ? " free" : ""}">${used}/${nS}</span>`;
    const on = (o.lines || []).flatMap(ln => ["do", "cond", "when"].map(p => ln[p] && ln[p].rune)).filter(Boolean);
    return `<span class="c-sk">${Array.from({ length: nS }, (_, i) => i < used ? `<i class="on" style="--c:${coinCol(on[i])}"></i>` : `<i class="${free ? "free" : ""}"></i>`).join("")}</span>`;
  }
  // 符文币的颜色：按标签
  const COIN = { hurt: "#4db4ff", fear: "#a77bf5", burn: "#ff5a36", oil: "#d99a3a", laden: "#fff07a", poison: "#57d06a", ice: "#8fe3ff", blade: "#4db4ff", dark: "#a77bf5", fire: "#ff5a36", gold: "#fff07a" };
  function coinCol(a) { return (a && COIN[a.id]) || "#c79bff"; }
  const glyphs = () => S().glyphs || [];
  const findGlyph = u => glyphs().find(x => x.uid === u) || null;
  const slotLab = a => { const f = (G.AFFIX[a.id] || {}).fam || "state"; return `<span class="sk sk-${f === "event" ? "mod" : "do"}">${t("fam_" + f)}</span>`; };
  function glyphCell(gl, op) {
    op = op || {};
    return `<button class="cell gl t${gl.t || 1}${op.sel ? " sel" : ""}" data-uid="${gl.uid}" data-k="glyph" ${op.gi != null ? `data-gi="${op.gi}"` : ""}><span class="g-rune">${t("affix_name." + gl.id).slice(-1)}</span><span class="c-lv">${tierLab(gl.t)}</span>${op.star ? `<span class="c-star">★</span>` : ""}${op.count > 1 ? `<span class="c-br">×${op.count}</span>` : ""}<span class="c-nm">${affixFace(gl)}</span></button>`;
  }
  // 符文组合已去掉（06b）：留着空函数给旧调用
  const wordIfAdd = () => null;
