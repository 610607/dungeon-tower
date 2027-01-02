// 敌方装备等级的名字：第 10 波精英
await p.waitForTimeout(800);await ev(()=>{const r=KK&&api.G;r.newRun();r.pickMon(0);const x=r.run;x.wave=10;x.offer=[KK.genTeam(10,Math.random,{hero:2})];api.U.enter()});await p.waitForTimeout(1200);await shot('out/shots/q0.png')
await ev(()=>{const r=api.G;const s=r.fight(0);api.B.battle(s,()=>{})});await p.waitForTimeout(4500);await shot('out/shots/q1.png')
