#!/usr/bin/env node
// 长局机器人 + 成长拆分（issue 95）：按 playtest/policy.js 的打法跑若干小时（局内秒 / 1800），打完五区自己升档。
// 每 20 分钟记一行：站得住的危险度（need）和各样成长来源的倍数（几何平均），给 growth.py 画图。
//   node docs/design/tools/growth_probe.js <小时> <种子> [输出]   默认写 docs/design/data/growth/seed-<种子>.csv
const fs=require("fs"),path=require("path"),R=path.resolve(__dirname,"../../..");
const DATA=JSON.parse(fs.readFileSync(R+"/content/tower.json","utf8"));
const {createGame}=require(R+"/playtest/core.js");
const HOURS=+process.argv[2]||60,SEED=+process.argv[3]||7;
const OUT=process.argv[4]||(fs.mkdirSync(path.resolve(__dirname,"../data/growth"),{recursive:true}),path.resolve(__dirname,`../data/growth/seed-${SEED}.csv`));
const g=createGame(DATA,null,{seed:SEED});const act=require(R+"/playtest/policy.js")(g,DATA);
const B=DATA.balance,regs=DATA.regions;
const tierHp=B.tier_hp||[1,1800,3200000];
const tierCurve=B.tier_curve||[1,1,1];
// 和核心 step_mult 同一个式子：档的起点 ×（区倍数 × 步内插）^ 档内指数
function need(tier,ri,h){const v=j=>regs[j].scale;const ratio=ri+1<regs.length?v(ri+1)/v(ri):v(ri)/v(ri-1);return Math.pow(v(ri)/v(0)*Math.pow(ratio,h/(B.region_steps||10)),tierCurve[tier])*v(0)*tierHp[tier];}
const rm=B.item_rarity_mult;
const head="hours,tier,region,star,need,maxneed,gold,talent_lv,floors,n_items,ilvl_avg,ilvl_x,rar_x,enh_x,trap_x,atk_x,hp_x,boss_lv,boss_x,mob_ilvl_x,mob_rar_x,power".split(",");
fs.writeFileSync(OUT,head.join(",")+"\n");let maxneed=0;
const N=HOURS*1800*10;
for(let t=0;t<N;t++){g.step(0.1);g.drainFx();
 if(t%150===0){act();const s=g.state;if(!s.raid&&(s.tierMax||0)>(s.tier||0)&&(s.cleared||[]).length>=regs.length)g.setTier((s.tier||0)+1);}
 if(t%6000===5999){const s=g.state;const ri=regs.findIndex(r=>r.id===s.region),tier=s.tier||0,h=g.heatOf(s.region);
  const nd=need(tier,ri,h);maxneed=Math.max(maxneed,nd);
  const it=[];for(const f of s.floors)for(const u of f.items){const o=s.items.find(x=>x.uid===u);if(o)it.push(o);}
  const gm=a=>a.length?Math.exp(a.reduce((p,x)=>p+Math.log(x),0)/a.length):1;
  const il=it.map(o=>o.ilvl||0);
  const mb=[];for(const f of s.floors)for(const u of f.mobs){const o=s.mobs.find(x=>x.uid===u);if(o)mb.push(o);}
  const bs=s.floors.map(f=>s.bosses.find(b=>b.uid===f.boss)).filter(Boolean);
  let pw=0;s.floors.forEach((f,i)=>pw+=g.floorPower(i));
  const linesx=gm(it.map(o=>g.power("item",o.uid)/g.itemSc(o.uid)));
  fs.appendFileSync(OUT,[+(s.time/1800).toFixed(2),tier,ri,h,nd.toPrecision(4),maxneed.toPrecision(4),Math.round(s.totalMagic),
   Object.values(s.runes||{}).reduce((a,b)=>a+b,0),s.floors.length,it.length,
   (il.reduce((a,b)=>a+b,0)/Math.max(1,il.length)).toFixed(1),gm(il.map(x=>Math.pow(B.ilvl_mult,x-1))).toPrecision(4),
   gm(it.map(o=>rm[o.rar])).toFixed(3),gm(it.map(o=>1+B.item_enh_step*o.enh)).toFixed(3),
   g.pw(),(g.statSum?1+g.statSum("legion_atk"):0),(g.statSum?1+g.statSum("legion_hp"):0),
   (bs.reduce((a,b)=>a+b.lv,0)/Math.max(1,bs.length)).toFixed(1),gm(bs.map(b=>1+(b.lv-1)*(B.boss_lv_step-1))).toFixed(3),
   gm(mb.map(o=>Math.pow(B.ilvl_mult,(o.ilvl||1)-1))).toPrecision(4),gm(mb.map(o=>rm[o.rar])).toFixed(3),pw.toPrecision(4)].join(",")+"\n");}
}
