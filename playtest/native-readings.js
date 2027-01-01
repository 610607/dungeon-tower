// Compare the entire JS-to-Godot combat packet, including data not exposed in frame probes.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const save=fs.readFileSync("web/preview/late.save","utf8");

async function sample(browser,file){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
    await page.route("http://localhost/**",r=>r.fulfill({path:file,contentType:"text/html"}));
    await page.addInitScript(raw=>{
      window.__nativeReview=(game,host,hand)=>{
        if(!game.loadSave(raw,0))throw Error("late.save");
        hand([]);
        host.snapshot();
        const count=game.state.floors.length;
        const samples=[];
        // Capture before Godot schedules its first frame, independent of wall clock.
        for(let i=0;i<120;i++){
          const floor=i<60?0:i%count;
          if(i===60)host.snapshot();
          samples.push([floor,host.tick(.2,floor)]);
        }
        window.readings=samples;
      };
    },save);
    await page.goto("http://localhost/");
    await page.waitForFunction(()=>window.readings?.length===120,null,{timeout:60000});
    return await page.evaluate(()=>readings);
  }finally{await page.close()}
}

(async()=>{
  assert(process.env.REFERENCE_TABLE,"REFERENCE_TABLE must identify the archived native build");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
  try{
    const before=await sample(browser,process.env.REFERENCE_TABLE);
    const after=await sample(browser,process.env.NATIVE||"dist/index.html");
    let events=0,meters=0,guests=0;
    const floors=new Set();
    for(const [i,[floor,row]] of before.entries()){
      floors.add(floor);
      assert.equal(after[i][0],floor);
      const a=JSON.parse(row),b=JSON.parse(after[i][1]);
      assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),"packet keys "+i);
      for(const k in a)assert.deepEqual(b[k],a[k],"step "+i+" floor "+floor+" "+k);
      // Order also matters for icons and the front of the visitor pile.
      assert.deepEqual(Object.keys(a.meters),Object.keys(b.meters),"meter order "+i);
      events+=a.events.length;
      meters+=Object.keys(a.meters).length;
      guests+=a.visitors.length;
    }
    assert(events&&meters&&guests&&floors.size>1);
    console.log(JSON.stringify({steps:after.length,floors:floors.size,events,meters,guests}));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
