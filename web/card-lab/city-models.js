// Prototype only. Reads display names and art, never a game state or save API.
const cityLab=!!host&&parent.__CITY_LAB__===true;
function registerCity(register){
  const key=id=>"civic:"+id;
  const ink=["#ffd184","#87daba","#acbaff","#f49d76"];
  const menu=[
    ["guide","初入地城","练习",["布防",6,"把部下拖到下排空位","掌握"],["镶嵌",22,"把符文拖向卡牌底边","掌握"],["换层",43,"在战场上下滑动","掌握"]],
    ["goal","本周委托","进度",["守住 B1",6,"击退 10 人 · 已完成","领取"],["初次连锁",28,"触发燃烧 · 已完成","领取"],["新同伴",33,"收编一名冒险者","追踪"]],
    ["expand","B1 · 地下大厅","扩建",["部下位",33,"战位  3 → 4 · 120 金币","扩建"],["道具位",6,"道具  2 → 3 · 90 金币","扩建"],["开掘",45,"B2 · 开放第二层","开掘"]],
    ["rune","余烬之路","天赋",["引火",22,"攻击附加 1 层燃烧","点亮"],["炽热",28,"前置 · 引火","点亮"],["复燃",8,"前置 · 炽热","点亮"]],
    ["skills","主动技能","装配",["火雨",8,"全体敌人 · 6 点火伤","装入"],["寒潮",22,"全体敌人 · 冰痕 2 层","装入"],["回春",33,"我方血量最低者 · 回复 24","装入"]],
    ["team","B1 · 守备队","编队",["盾卫",33,"前排 · 生命 160","任命"],["弓手",21,"后排 · 攻击 22","任命"],["药师",19,"支援 · 每 3 秒治疗","任命"]],
    ["jail","地牢 · 两名俘虏","收编",["游侠",21,"精良 · 可收编为部下","收编"],["骑士长",33,"传说 · 可收编为层主","收编"]],
    ["chain","燃烧连锁","推演",["放油",6,"第 1 秒 · 附加 2 层油","触发"],["点燃",8,"第 2 秒 · 消耗油，施加燃烧","触发"],["爆燃",28,"第 3 秒 · 造成 36 点伤害","触发"]],
    ["report","B1 · 第 12 波","回放",["入侵",43,"00:02 · 三名冒险者入场","定位"],["交锋",28,"00:08 · 触发爆燃","定位"],["战果",38,"00:15 · 击退 3 人，金币 +45","定位"]],
    ["region","远征路线","目的地",...DATA.regions.map((r,i)=>[txt.areas[r.id],45+i,["草径","渡口","长街","营地","圣堂"][i]+" · 难度 "+(i+1)+" 星","前往","map:"+r.id])],
    ["hunt","稀有委托","追猎",["火狐",8,"新手村 · 消耗 1 张门票","追猎"],["雪狼",22,"边境镇 · 消耗 2 张门票","追猎"]],
    ["codex","反应图鉴","词条",["油",6,"被点燃时追加燃烧","标记"],["燃烧",8,"每秒造成持续伤害","标记"],["冰痕",22,"累积后冻结目标","标记"]],
    ["set","偏好预览","切换",["音效",19,"战场打击与收牌声","开启"],["动效",28,"减少抬起与回弹幅度","开启"],["掉落",38,"合并同类掉落提示","开启"]]
  ];
  const exclusive=new Set(["region","hunt","team","report"]);
  const crew=new Set();
  for(const [id,subtitle,section,...options] of menu){
    const ids=options.map((o,i)=>key(o[4]||id+"/"+i));
    const picked=new Set(),names=()=>[...picked].map(i=>options[i][0]).join(" · ");
    const steps=["rune","chain"].includes(id);
    const slots=[null,null];
    const slotModel={
      current:()=>slots.map(n=>ids[n]||null),
      accepts:(key,at)=>ids.includes(key)&&at>=0&&at<slots.length&&slots[at]!==ids.indexOf(key),
      put(k,at){
        const i=ids.indexOf(k),old=slots.indexOf(i);
        if(old>=0)slots[old]=null;
        slots[at]=i<0?null:i;
      },
      label:(at,k)=>k?"卸下"+options[ids.indexOf(k)][0]:"技能槽 "+(at+1)
    };
    const equipped=()=>slots.map((n,i)=>(i+1)+"  "+(n==null?"空":options[n][0])).join("    ");
    function summary(){
      if(id==="skills")return equipped();
      if(id==="expand")return ["部下 "+(3+Number(picked.has(0))),"道具 "+(2+Number(picked.has(1))),picked.has(2)?"B2":"B1"].join(" · ");
      if(id==="team")return (names()||"未任命")+" · 成员 "+(3+crew.size);
      if(id==="jail")return "在押 "+(2-crew.size)+" · 收编 "+crew.size;
      if(id==="chain")return ["待触发","油 ×2","燃烧 ×2","爆燃  −36"][picked.size];
      if(id==="rune")return "剩余天赋点  "+(3-picked.size);
      if(id==="report"&&picked.size)return options[[...picked][0]][2];
      if(id==="goal")return "已领取 "+[0,1].filter(i=>picked.has(i)).length+" / 2"+(picked.has(2)?" · 追踪中":"");
      return names()||({set:"全部关闭",guide:"尚未练习",region:"路线未定",hunt:"未追猎",codex:"未标记"}[id]||"");
    }
    const links=(keys,label)=>({keys,label});

    const label=systems.title(id);
    const change=i=>{
      if(picked.has(i)){
        if(steps){for(const n of picked)if(n>=i)picked.delete(n)}
        else picked.delete(i);
      }else{
        if(exclusive.has(id))picked.clear();
        picked.add(i);
      }
      if(id==="jail"){crew.clear();for(const n of picked)crew.add(n)}
    };
    const track={
      current:()=>exclusive.has(id)?[ids[[...picked][0]]||null]:ids.map((v,i)=>picked.has(i)?v:null),
      accepts:(k,index)=>{
        const i=ids.indexOf(k);
        return i>=0&&!picked.has(i)&&(exclusive.has(id)?index===0:i===index)&&(!steps||i===picked.size);
      },
      put(k,at){change(k?ids.indexOf(k):exclusive.has(id)?[...picked][0]:at)},
      label:at=>exclusive.has(id)?section:options[at][0],
      mark:at=>exclusive.has(id)?section:options[at][0]
    };
    const rack=id==="skills"?slotModel:track;
    const optionsFor=i=>{
      const [, , ,verb]=options[i],done=picked.has(i);
      if(id==="skills")return slots.map((v,j)=>({label:v===i?"卸下":"槽 "+(j+1),demo:()=>slotModel.put(v===i?null:ids[i],j)}));
      if(steps&&i>picked.size)return [{label:"前一步",jump:ids[picked.size]}];
      if(steps&&done&&i+1<ids.length)return [{label:"下一步",jump:ids[i+1]}];
      return [{label:done?(id==="set"?"关闭":"撤回"):verb,demo:()=>change(i)}];
    };
    register("civic","desk","城务",key(id),label,systems.art[id],()=>({
      lines:[],
      left:links(ids.slice(0,1),""),right:links(ids.slice(1),""),
      actions:[{label:"重置",disabled:!picked.size&&slots.every(v=>v===null),demo:()=>{picked.clear();slots.fill(null);if(id==="jail")crew.clear()}},
        {label:steps?"下一步":"查看",jump:ids[steps?picked.size%ids.length:0]}]
    }),{slots:rack,subtitle,summary,tag:()=>id==="skills"?slots.filter(v=>v!==null).length+" / 2":exclusive.has(id)?section:picked.size+" / "+ids.length,ink:ink[menu.findIndex(m=>m[0]===id)%4]});
    options.forEach(([name,art,line],i)=>{
      register("civic","desk","城务",ids[i],name,art,()=>({
        lines:[line,id==="report"?subtitle:summary()],actions:optionsFor(i),
        left:links([key(id)],label),right:links(ids.filter((_,j)=>i!==j),section)
      }),{visible:()=>false,hub:key(id),ink:ink[(i+1)%4],tag:()=>slots.includes(i)?"槽 "+(slots.indexOf(i)+1):picked.has(i)?"◆":section});
    });
  }
}
