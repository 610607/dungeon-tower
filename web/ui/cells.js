  // 开箱和镶嵌仍用字符串容器，内容交给同一套部件。只序列化无状态部件。
  function kitMarkup(component, props) {
    const host = document.createElement("div");
    mount(h(GridSnapshot.Provider, { value:true }, h(component, props)), host);
    return host.innerHTML;
  }
  const cellHtml = (kind, o, op) => kitMarkup(Cell, { kind, o, ...op });
  const glyphCell = (gl, op) => kitMarkup(GlyphCell, { gl, ...op });
  const COIN = { hurt: "#4db4ff", fear: "#a77bf5", burn: "#ff5a36", oil: "#d99a3a", laden: "#fff07a", poison: "#57d06a", ice: "#8fe3ff", blade: "#4db4ff", dark: "#a77bf5", fire: "#ff5a36", gold: "#fff07a" };
  function coinCol(a) { return (a && COIN[a.id]) || "#c79bff"; }
  const glyphs = () => S().glyphs || [];
  const findGlyph = u => glyphs().find(x => x.uid === u) || null;
  const slotLab = a => { const f = (G.AFFIX[a.id] || {}).fam || "state"; return `<span class="sk sk-${f === "event" ? "mod" : "do"}">${t("fam_" + f)}</span>`; };
  // 符文组合已去掉（06b）：留着空函数给旧调用
  const wordIfAdd = () => null;
