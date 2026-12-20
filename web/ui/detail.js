  // 三种入口共用一张展开牌。入口只传可用操作、对比对象和关闭方式。
  function DetailStats({unit,before}) {
    const mx=G.mobMax(unit);
    const delta=before && G.compare("mob",before.uid,unit.uid);
    const values=[
      ["hp",nf(mx.hp),delta?.hp,nf],
      ["stat_attack",nf(mx.atk),delta?.atk,nf],
      ["stat_interval",t("stat_seconds",{n:rt(mx.aspd)}),delta && rt(delta.aspd),x=>x]
    ];
    return html`<div class="read-stats">${values.map(([id,value,d,fmt])=>html`
      <span><small>${t(id)}</small><b>${value}</b>
        ${delta && d!==0 ? html`<em class=${(id==="stat_interval"?-d:d)>0?"up":"dn"}>${sgn(d,fmt)}</em>`:null}
      </span>`)}</div>`;
  }
  function DetailLine({o,line,index,mark,editable}) {
    const open=openN(o);
    const slots=[2,0,1].map(p=>{
      const k=index*3+p,slot=line[LPOS[p]]||{},eff=slotEff(slot),r=slot.rune;
      const enabled=p<open, select=enabled && editable;
      const active=select && affSel===k && gpick;
      const lit=flash?.uid===o.uid && flash.ai===k && performance.now()<flash.until;
      const label=t("line.pos_"+LPOS[p]);
      const attrs={
        class:"lc lc-"+LPOS[p]+(enabled?" open":" shut")+(r?" rn":"")+(eff.rare?" rare":"")+(active?" on":"")+(lit?" flash":""),
        "data-socket":enabled?o.uid+":"+k:null,"data-aff":select?k:null,
        "aria-expanded":select?String(active):null
      };
      const text=h(Raw,{class:"socket-text",markup:posText(p,eff,o,true)});
      const dot=enabled?h(SocketDot,{rune:r}):null;
      if(!r) return h(select?"button":"span",attrs,dot,h("small",null,label),text);
      const title=html`<span class="socket-title">${dot}<small>${label}</small><${CardMini} gl=${r} />
        <b>${affixFace(r)}</b><${Raw} markup=${rarityText(r.t)} /></span>`;
      return html`<div class="socket-row">${h(select?"button":"span",attrs,title,text)}
        <span class="socket-acts">
          ${r.t<G.tierMax()?html`<button data-refine=${r.uid+":"+o.uid+":"+k}>${t("refine")}</button>`:null}
          <button class="sm pull" data-pull=${o.uid+":"+k}>${t("gl_pull")}</button>
        </span></div>`;
    });
    return html`<section class="inscription"><span class="verse-number">${["Ⅰ","Ⅱ","Ⅲ","Ⅳ"][index]||index+1}
      ${mark?html`<b class=${mark==="+"||mark==="▲"?"up":"dn"}>${mark}</b>`:null}</span>${slots}</section>`;
  }
  function DetailCard({kind,o,mode="edit",comparison,base,rows,tail,tray,actions}) {
    const glyph=kind==="glyph", boss=kind==="boss", gear=!boss&&!glyph;
    const rank=glyph?runeRank(o.t):rarOf(kind,o), pl=!glyph&&G.placeOf(kind,o.uid);
    const accent=RAR_COL[rank]||RAR_COL[5];
    const name=glyph?t("affix_name."+o.id):nameOf(kind,o);
    const art=glyph?null:personFace(portraitOf(kind,o),96);
    const meta=[glyph?t("tab_glyph"):boss?t("lv",{n:o.lv}):ilvl(o)];
    if(!glyph) meta.push(pl?t("where_on",{n:S().floors[pl.fi].depth}):t("where_bag"));
    const mood=kind==="mob" && o.persona?t("v_dormant",{p:t("persona."+o.persona)}):"";
    const expand=mode==="edit" && ui.tab==="bag" && PHONE();
    const close=mode==="sheet"?{"data-do":"detail"}:{"data-desel":"1"};
    const traits=kind==="mob"?affNames(G.MOBS[o.id].traits):"";
    return html`<article class=${"wk-card relic "+mode+(mode!=="edit"?" dcard":"")} style=${{"--rarity":accent}} data-instance=${o.uid}>
      <header class="relic-top">
        ${glyph?html`<span class="relic-bust"><${CardMini} gl=${o} /></span>`:h(Raw,{class:"relic-bust",markup:art})}
        <div class="relic-name"><div>${comparison?.label?html`<span class="role-label">${comparison.label}</span>`:null}
          ${!boss&&html`<strong>${glyph?runeRarity(o.t):LOC.rar[rank]}</strong>`} ${meta.join(" · ")}</div>
          <b>${name}</b>
          ${mood?html`<small>${mood}</small>`:null}
        </div>
        <div class="relic-tools">
          ${mode!=="compare"&&h("button",{class:"sm x","aria-label":t("card_close"),...close},"✕")}
          ${expand&&html`<button class="sm" data-expandcard="1" aria-expanded=${String(wkExpanded)}>${t(wkExpanded?"card_less":"card_more")}</button>`}
          ${mode!=="compare" && !glyph && kind!=="item" && h(Raw,{markup:dressButton(kind,kind==="mob"?G.ownMob(o):o)})}
        </div>
      </header>
      ${kind==="mob" && !tray && h(DetailStats,{unit:o,before:comparison?.before})}
      <div class="wk-rows">
        ${glyph && h(RuneBody,{gl:o})}
        ${!tray && kind!=="mob" && base && h(Raw,{as:"div",class:"relic-effect",markup:base})}
        ${!tray && rows && h(Raw,{as:"div",class:"relic-skill",markup:rows})}
        ${!tray && traits && h(Raw,{as:"div",class:"relic-traits",markup:traits})}
        ${gear && html`<div class="dc-sock">
          ${o.lines?.length?o.lines.map((line,index)=>h(DetailLine,{o,line,index,mark:comparison?.marks[index],editable:mode!=="compare"})):t("ln_none")}
          ${o.lines?.length && !openN(o)?html`<small>${t("ln_closed")}</small>`:null}
        </div>`}
        ${!tray && tail && h(Raw,{as:"div",class:"relic-tail",markup:tail})}
      </div>
      ${tray}
      ${actions&&h(Raw,{as:"footer",class:"wk-btns",markup:actions})}
    </article>`;
  }
