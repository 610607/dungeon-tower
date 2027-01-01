// 同一后期档、字库、图集和合成器。对照无损 RGBA，包括透明通道与屏幕外的卡面。
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
async function samples(browser,html,active){
  const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.text().includes("SCRIPT ERROR"))errors.push(m.text())});
  try{
    await p.route("http://localhost/**",r=>r.fulfill({body:html,contentType:"text/html"}));
    await p.goto("http://localhost/");
    const f=await (await p.waitForSelector("#card-table")).contentFrame();
    await f.waitForSelector("#grid>*");
    assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
    await f.waitForSelector("[data-role=visitor]");
    await f.evaluate(()=>document.fonts.ready.then(()=>true));
    const result=await f.evaluate(async ()=>{
      const records=[];
      function sample(tag,c,mode,state={},back=false){
        const cv=document.createElement("canvas");
        const ctx=cv.getContext("2d",{willReadFrequently:true});
        painter(cv)(c,mode,back,{pages:[],unfold:0,...state},{});
        const rgba=ctx.getImageData(0,0,cv.width,cv.height).data;
        records.push(crypto.subtle.digest("SHA-256",rgba).then(buf=>[tag,cv.width,cv.height,JSON.stringify(cv.seals),Array.from(new Uint8Array(buf)).join(".")]));
      }
      for(const key of ["mob:4366","boss:5","item:3163",Object.keys(catalog).find(k=>k.startsWith("glyph:"))]){
        const {card:c,pages}=displayCard(key);
        for(let i=0;i<7;i++)sample(key+" tab "+i,c,"tab",{grow:i/6});
        for(const back of [true,false]){
          for(const loose of [true,false])sample(key+" small "+back+loose,c,"small",{pages,loose,count:loose?2:1},back);
          sample(key+" open "+back,c,"open",{pages},back);
        }
        if(c.kind==="rune"){sample(key+" mini",c,"mini");continue}
        for(const count of [1,3])for(const unfold of [0,.15,.39,.4,.79,.94,1]){
          sample(key+" fold "+count+"/"+unfold,{...c,name:"长名字的法师和战士",condition:{ratio:.37,label:"受伤"},
            summary:["攻击时","令生命最低的冒险者 · 获得两层冰痕"]},"open",{pages,unfold,layout:{count}});
        }
        for(const unfold of [0,.23,.55,.56,1])
          sample(key+" read "+unfold,c,"open",{pages,reading:true,unfold,stats:{hp:"#8ff",atk:"#abc"}});
        sample(key+" solo",c,"station",{pages,baseOnly:true,height:220,battle:true});
        for(const formation of [true,false])for(const background of [true,false]){
          sample(key+" base "+formation+background,{...c,level:113},"station",
            {pages,baseOnly:true,height:196,battle:formation,formation,background});
        }
      }
      const hostCard=displayCard("mob:4366").card;
      const rune={glow:"#91c9ff",effects:["被击中时","生命最低的冒险者","施加 1 层冰痕"]};
      const lines=[{text:"被击中时，",open:true},{text:"对目标",open:false},{text:"火伤害 ×4。",open:true,rune}];
      const cases=[{}, {lit:3,ready:true}, {preview:3,rune}, {returnIndex:5,returnCard:rune},
        {fine:true,echo:{group:1,slot:2,color:"#b784fc",step:7}}, {diff:[3,5],inkStep:9},
        {layout:{terms:[null,{sign:-1,label:"缺失",changed:[true,false,true]}]},markStep:2}];
      for(const [i,opts] of cases.entries())for(const flow of [0,.1,.38,.39,.5,.61,.82,1]){
        sample("leaf "+i+"/"+flow,hostCard,"leaf",{flow,index:1,pages:[lines,lines],...opts});
      }
      const actual=displayCard(Object.keys(catalog).find(k=>k.startsWith("glyph:"))).card;
      const embedded=lines.map(l=>l.rune?{...l,rune:actual}:l);
      for(const reading of [false,true])for(const fine of [false,true]){
        for(const [i,opts] of [{},{preview:3,rune:actual},{lit:5,ready:true,diff:[3,5]},{source:3,preview:3,rune:actual}].entries())
          sample("inset "+reading+"/"+fine+"/"+i,hostCard,"leaf",
            {reading,fine,inspect:true,index:1,pages:[embedded,embedded],...opts});
      }
      for(const noFlip of [false,true])sample("read rune "+noFlip,actual,"open",{reading:true,noFlip,diff:[2]});
      for(const inward of [false,true]){
        const profile={fadeMs:400,paint({g,tone,inward,progress}){
          g.fillStyle=tone;g.globalAlpha*=progress;g.fillRect(-60,inward?-20:0,120,50);
        }};
        sample("cue "+inward,hostCard,"leaf",{index:1,pages:[lines,lines],
          echo:{group:1,slot:2,step:4,color:"#b784fc",cue:{profile,inward}}});
      }
      const person=encounters.face("person:"+document.querySelector("[data-role=visitor]").dataset.person).recipe.c;
      sample("visitor",person,"station",{baseOnly:true,height:195});
      const tool={kind:"reference",ink:"#eaca88",glow:"#eaca88",name:"整塔预设",badge:"未解锁",slotsView:[]};
      for(const action of [1,2,3])sample("action "+action,{...tool,action},"reference");
      const covers=[{scene:Object.keys(assets.scenes.tiles)[0]},{art:"treasury",itemAt:53}];
      for(const [i,cover] of covers.entries()){
        sample("folio "+i,{...tool,cover},"folio");
        sample("note "+i,{...tool,cover,note:"选用"},"reference");
        sample("preset "+i,{...tool,cover,slotsView:[[1,0,1,1],[0,1],[1]]},"reference");
      }
      return Promise.all(records);
    });
    assert.deepEqual(errors,[]);
    const stats=await f.evaluate(()=>({backend:cardGPU.stats.mode,plans:parent.TowerStage?.counts.plate||0}));
    if(active===null)assert(["pixi","godot"].includes(stats.backend),JSON.stringify(stats));
    else assert(stats.backend==="godot"&&!!stats.plans===active,JSON.stringify(stats));
    return {rows:result,backend:stats.backend};
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const html=fs.readFileSync(process.env.TABLE_HTML||"dist/embedded.html","utf8");
    const before=process.env.PLATE_BEFORE?fs.readFileSync(process.env.PLATE_BEFORE,"utf8"):
      html.replace("const plate=createPlatePainter(","const plate=false&&createPlatePainter(");
    assert.notEqual(before===html,true);
    const {rows:reference,backend}=await samples(browser,before,process.env.PLATE_BEFORE?null:false);
    const {rows:actual}=await samples(browser,html,true);
    assert.equal(reference.length,actual.length);
    const different=actual.flatMap(([tag,w,h,seals,digest],i)=>{
      const [label,x,y,slots,hash]=reference[i];
      return tag===label&&w===x&&h===y&&seals===slots&&digest===hash?[]:[tag];
    });
    if(process.env.PLATE_REPORT){
      const sha=text=>require("node:crypto").createHash("sha256").update(text).digest("hex");
      const samples=actual.map(([tag,width,height,seals,digest],i)=>({
        tag,width,height,seals:JSON.parse(seals??"null"),before:reference[i][4],after:digest
      }));
      fs.writeFileSync(process.env.PLATE_REPORT,JSON.stringify({
        build:sha(html),reference:sha(before),source:backend==="pixi"?"PixiJS":process.env.PLATE_BEFORE?"上版 Godot":"关闭原生模板",
        different,samples
      },null,2));
    }
    assert.deepEqual(different,[]);
    console.log("原生模板 RGBA 一致",actual.length);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
