  // 关注、收押与驻守均以原来客编号认人。布置前只持有候选，不提前写格位。
  let pickDetails = false;
  let inmateId = null, lastRecruit = null, placing = null, stationed = null;
  function openJail(vid) {
    jailOpen = true;
    ui.teamView = "unit";
    inmateId = vid || null;
    lastRecruit = null;
    goTab("team");
  }
  function musterState() {
    if (ui.tab==="team" && ui.teamView==="unit" && jailOpen && G.captureOpen()) {
      const m=lastRecruit && G.findMob(lastRecruit);
      if (m && !G.placeOf("mob",m.uid)) return {mode:"ready",unit:m};
      const list=S().jail||[];
      return {mode:"jail",unit:list.find(e=>(e.visitorId||e.id)===inmateId)||list[0]};
    }
    if (ui.tab!=="here") return null;
    if (placing && ui.pick?.kind==="mob" && ui.pick.uid===placing) return {mode:"pick",unit:G.findMob(placing)};
    if (stationed && ui.slotSel?.kind==="mob" && slotOcc("mob",ui.activeFi,ui.slotSel.si)===stationed)
      return {mode:"post",unit:G.findMob(stationed)};
    return null;
  }
  function leaveMuster(mode) {
    if (mode==="pick") {
      placing=null; clearCandidate(); ui.slotSel=null;
      jailOpen=true; ui.teamView="unit"; goTab("team");
    } else if (mode==="post") {
      stationed=null; dirty=true;
    } else {
      jailOpen=false; lastRecruit=null; dirty=true;
    }
  }
  const guestArt = e => dolls.badge(dolls.member(e,e.kind,"captive",S().seed)) || guyKey(e.kind);
  const personFace = (key,size) => `<span class="art-icon" style="display:inline-block;${artStyle(key,size,2)}"></span>`;
  function personCard(o,mode,look,hint="") {
    const wild=mode==="wild", prisoner=mode==="jail", own=!wild&&!prisoner;
    const kind=own?o.id:o.kind, rar=o.rar||0, name=advName(o)||t("kind."+kind);
    const art=wild ? dolls.badge(look)||guyKey(kind) : own?portraitOf("mob",o):guestArt(o);
    const mx=wild?o:own?G.mobMax(o):G.recruitStats(o.id);
    const role=wild?visitorRole(o):mode==="post"?t("floor",{n:S().floors[ui.activeFi].depth}):t("v_garrison");
    const mood=o.persona?t("persona."+o.persona):"";
    const caption=wild?visitorBehavior(o):t("pc_rest");
    const stats=wild ? `<div class="pc-vitals">${bpBar(t("hp"),o.hp,o.hpMax,"#e85042")}${bpBar(t("sp"),o.sp,o.spMax,"#8fc7e8")}</div>
      <div class="pc-extra">${t("watch_pile",{n:nf(Math.round(o.pile||0)),d:Math.round(Math.min(1,(o.door||0)/(B.door_need||10))*100)})}${hint}</div>` :
      mx ? `<div class="pc-stats">${[["hp",nf(mx.hp)],["pc_atk",nf(mx.atk)],["pc_interval",t("pc_sec",{s:rt(mx.aspd)})]].map(([k,v])=>`<span>${t(k)} <b>${v}</b></span>`).join("")}</div>`:"";
    const title=`<header class="pc-head"><div class="pc-face" style="--rim:var(--rim${rar})">${personFace(art,48)}</div><div class="pc-id">
      <strong>${name}</strong><div><b style="color:${RAR_COL[rar]}">${LOC.rar[rar]}</b>　${t("kind."+kind)}　${mx?role:t("jail_ransom_only")}</div>
      </div>${wild?`<button class="sm" data-close="1" aria-label="${t("back")}">✕</button>`:mode==="pick"&&!WIDE()?`<button class="sm" data-pickdetails="1">${t(pickDetails?"pc_positions":"pc_details")}</button>`:""}</header>`;
    const shown=own?o:{...o,atk:mx?.atk};
    const covered=own && o.lines?.some(line=>POS.some(pos=>line[pos]?.rune));
    const lines=(o.lines||[]).map((line,i)=>slotRow(shown,line,i,wild&&i===o.lastLine?t("v_recent"):"")).join("");
    const base=covered ? o.lines.map((line,i)=>{
      const plain={...line};
      for(const pos of POS) plain[pos]={...line[pos],rune:null};
      return slotRow(shown,plain,i);
    }).join("") : "";
    return `${title}<div class="pc-copy">${stats}
      ${mood?`<div class="pc-mood"><b>${mood}</b>　${caption}</div>`:""}
      <h3>${t("pc_skill")}</h3><div>${kindAbility(G.KINDS[kind],mx?.atk||o.atk||0,rar,true)}</div>
      ${lines?`<h3>${t(covered?"pc_rune":"v_base")}</h3>${slotHead()}${lines}`:""}
      ${covered?`<details class="pc-base"><summary>${t("v_base")}</summary>${slotHead()}${base}</details>`:""}${o.legacy?`<small>${t("v_legacy")}</small>`:""}</div>`;
  }

  function MusterList({mode,unit}) {
    const st=S(), list=st.jail||[];
    if(mode==="jail" || mode==="ready") return html`<div class="pc-list">
      ${list.length>1||mode==="ready"?html`<div class="pc-faces">${list.map(e=>html`<button class="sm" data-inmate=${e.visitorId||e.id} aria-pressed=${String(e===unit)}><${Raw} markup=${personFace(guestArt(e),32)} />${advName(e)||t("kind."+e.kind)}</button>`)}</div>`:null}
      ${st.missed?html`<small>${t("v_miss",{n:st.missed})}</small>`:null}
    </div>`;
    return null;
  }
  function DutyRoster({mode,unit}) {
    const fi=ui.activeFi,fl=S().floors[fi],pick=mode==="pick", mx=pick?G.mobMax(unit):null;
    const delta=n=>html`<span class=${n>0?"pc-up":n<0?"pc-down":"dim"}>(${n>0?"+":""}${Number.isInteger(n)?(n<0?"−":"")+nf(Math.abs(n)):n})</span>`;
    return html`<div class="pc-roster"><h3>${t("floor",{n:fl.depth})}　${t(pick?"pc_compare":"pc_defenders")}</h3>
      <div class="pc-row pc-label"><span>${t("tab_mob")}</span><span>${t("hp")}</span><span>${t("pc_atk")}</span><span>${t("pc_interval")}</span></div>
      ${fl.mobs.map((uid,i)=>{
        const m=uid&&G.findMob(uid),a=m&&G.mobMax(m);
        return html`<button class=${"pc-row"+(uid&&unit?.uid===uid?" current":"")} data-position=${i} disabled=${!pick}>
          <span>${m?html`<${Raw} markup=${personFace(portraitOf("mob",m),WIDE()?40:32)} />${nameOf("mob",m)}`:t("pc_empty")}</span>
          ${a?html`<span>${nf(a.hp)} ${pick?delta(mx.hp-a.hp):null}</span><span>${nf(a.atk)} ${pick?delta(mx.atk-a.atk):null}</span><span>${rt(a.aspd)} ${pick?delta(r2(rt(mx.aspd)-rt(a.aspd))):null}</span>`:null}
        </button>`;
      })}
      ${pick?html`<small>${t("pc_delta",{name:advName(unit)})}</small>`:null}
    </div>`;
  }
  function MusterPage() {
    const state=musterState(), {mode,unit:e}=state;
    const jail=mode==="jail", pick=mode==="pick", ready=mode==="ready";
    const filter=S().jailFilter||0;
    const cost=jail&&e?G.recruitCost(e):null, hero=jail&&G.recruitOpen()&&e?.leader&&G.heroOf(e.kind);
    const dup=hero&&S().bosses.some(b=>b.id===hero.id);
    const learn=cost!=null&&!G.recruitOpen();
    const short=!learn&&cost!=null&&S().magic<cost;
    const note=short?t("pc_short",{n:nf(cost-S().magic)}):hero?t(dup?"jail_leader_dup":"jail_leader"):pick?t("v_inherit"):ready?t("v_safe"):null;
    return html`<div class=${pick&&!WIDE()&&!pickDetails?"pc-page compact-pick":"pc-page"}>
      <div class="pc-top"><b>${jail?t("jail_h",{n:S().jail.length,m:G.jailCap()}):t("pc_"+mode)}</b>
        ${jail?html`<label class="pc-filter">${t("v_filter")}<select data-jfilter="1">
          ${[0,7,6,1,2,3,4,5].map(i=>html`<option value=${i} selected=${i===filter}>${i===0?t("v_all"):i===7?t("v_reserve"):i===6?t("v_only"):t("v_min",{r:LOC.rar[i]})}</option>`)}
        </select></label>`:null}
        <button class="sm" data-exitperson=${mode}>${t(pick?"dress_cancel":mode==="post"?"pc_done":"tab_team")}</button></div>
      <${MusterList} ...${state} />
      ${e?html`<${Raw} as="article" class="pc-card" markup=${personCard(e,mode)} />
        ${pick&&!WIDE()&&!pickDetails?html`<${DutyRoster} ...${state} />`:null}
        <footer class="pc-foot">
        ${note?html`<small>${note}</small>`:null}
        <div class="pc-buttons">
          ${jail?html`
          ${cost==null?null:learn?html`<button class="gold" data-goto="rune" data-need="recruit">${t("learn_recruit")}</button>`:html`<button class="gold" data-recruit=${e.id} disabled=${short}>${t("jail_recruit",{c:nf(cost)})}</button>`}
          ${hero?html`<button data-convert=${e.id} disabled=${short}>${armed("convert:"+e.id)?t("v_confirm",{n:nf(cost)}):t(dup?"v_stone":"v_convert")}</button>`:null}
          <button data-release=${e.id}>${armed("release:"+e.id)?t("v_sure"):t("jail_release",{g:nf(G.ransomOf(e))})}</button>`:
          ready?html`<button class="gold" data-deploy=${e.uid}>${t("v_deploy")}</button>`:
          pick?html`<strong>${t("pc_target",{name:advName(e)})}</strong>`:
          html`<button class="gold" data-exitperson="post" data-inspect="1">${t("pc_view")}</button><button data-morejail="1">${t("v_jail")}</button>`}
        </div></footer>`:html`<p>${t("jail_empty")}</p><small>${t("jail_tip")}</small>`}
    </div>`;
  }
