  function SettingsPage() {
    const st=S(), level=G.runeLv("auto_open"), cap=G.autoScrapCap();
    const current=Math.min(st.autoScrapRar??cap,cap);
    function toggle(on,attrs) {
      return h("button",{...attrs,class:on?"tog on":"tog","aria-pressed":String(!!on)},t(on?"set_on":"set_off"));
    }
    const need=id=>h("span",{class:"small"},t("set_need",{name:t("rune."+id)}));
    const row=(id,label,...content)=>h("div",{key:id,class:"set-row"},h("b",null,t(label)),...content);
    const note=text=>h("span",{class:"small"},text);
    return html`<div class="set-grid">
      <section class="box-card">
        <div class="lsec-h">${t("set_auto_h")}</div>
        ${row("open","auto_open_btn",level>0?note(t(level>=2?"auto_open_lv2":"auto_open_lv1")):null,
          level>0?toggle(st.autoOpenOn,{"data-toggle":"open"}):need("auto_open"))}
        ${row("scrap","auto_scrap_btn",cap>=0?html`<div class="seg">${Array.from({length:cap+1},(_,r)=>
          html`<button key=${r} class=${r===current?"sm on":"sm"} data-scraprar=${r}>${t("set_upto",{r:LOC.rar[r]})}</button>`)}</div>`:null,
          cap>=0?toggle(st.autoScrapOn,{"data-toggle":"scrap"}):need("auto_scrap"))}
        ${G.AUTO_FEATS.map(id=>row(id,"rune."+id,G.unlocked(id)?note(t("rune_desc."+id)):null,
          G.unlocked(id)?toggle(G.autoOn(id),{"data-feat":id}):need(id)))}
        ${row("motion","set_rm",RM_SYS?note(t("set_rm_sys")):toggle(rmUser,{"data-rmtog":"1"}))}
        ${row("quick","set_quick",toggle(!quickOff,{"data-quicktog":"1"}))}
      </section>
      <section class="box-card">
        <div class="lsec-h">${t("set_save_h")}</div>
        <textarea id="save-box" spellcheck="false" placeholder=${t("save_ph")}></textarea>
        <div class="row-btns">
          <button data-exp="1">${t("save_export")}</button>
          <button data-imp="1">${t("save_import")}</button>
          <button data-logexp="1">${t("log_export")}</button>
          ${lateSave && DEV ? html`<button data-late="1">${t("save_late")}</button>`:null}
          <button class="sm" data-reset="1" style="margin-left:auto">${t("reset")}</button>
        </div>
      </section>
    </div>`;
  }
