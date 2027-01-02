// 美术版的自动检查：打包三份（测试、只有战斗、调试场），规则和流程对照，浏览器里随机打、点、拖。node tests/run.mjs [只跑名字…]
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path'
process.chdir(path.join(path.dirname(new URL(import.meta.url).pathname),'..'));const node=process.execPath,env=process.env
fs.mkdirSync('out/log',{recursive:true})
const b=(e,a)=>execFileSync(node,['build.mjs',...a],{stdio:'inherit',env:{...env,...e}})
b({},[]);b({DBG:'1'},['src/main.js','out/dbg.html']);b({DBG:'1'},['tests/bt.js','out/bt.html']);b({DBG:'1',DEV:'1'},['src/main.js','out/dev.html'])
execFileSync(node,['tools/core.mjs','../logic.js','out/core_pure.mjs'],{stdio:'inherit',env:{...env,PURE:'1'}})
const W=(html,js,e={},...wh)=>({a:['shot.mjs',html,'tests/'+js+'.js',...wh],e:{Q:'#manual',...e}})
// 每项写明跑完一定会打的一行（need），没打出来也算失败
const T={rules:{a:['tests/rules-diff.mjs'],need:/bad: 0/},flow:{a:['tests/flowdiff.mjs','','30'],need:/"bad":0/},
 soak:{...W('out/bt.html','soak12',{N:'4'}),need:/合计/},fuzz:{...W('out/bt.html','fuzz',{N:'2'}),need:/不对的 0/},input:{...W('out/bt.html','v12-input'),need:/出错 0/},
 ...Object.fromEntries([['aim',{}],['aimp',{DPR:'3'},'844','390'],['aimv',{DPR:'3'},'390','844']].flatMap(([n,e,...wh])=>['1','2'].map(k=>[n+k,{...W('out/bt.html','v13-aim',{...e,PART:k},...wh),need:/出错 0/}]))),
  ...Object.fromEntries([['log',{}],['logp',{DPR:'3'},'844','390'],['logv',{DPR:'3'},'390','844']].map(([n,e,...wh])=>[n,{...W('out/bt.html','v14-log',e,...wh),need:/出错 0/}])),
 full:{...W('out/dbg.html','full',{FAST:'1',MS:'30000'}),need:/"fights":[1-9]/},drag:{...W('out/dbg.html','df'),need:/"bad":\[\]/}}
const BAD=/^ERR|^错|"ERR|"mism":[1-9]|"bad":(\[[^\]]|[1-9])/m
const only=process.argv.slice(2),q=Object.entries(T).filter(([n])=>!only.length||only.includes(n));let bad=0
const one=async()=>{for(let x;x=q.shift();){const[n,t]=x,t0=Date.now();let o='';const code=await new Promise(r=>{const c=spawn(node,t.a,{env:{...env,...t.e}}),k=setTimeout(()=>c.kill('SIGKILL'),240e3);c.stdout.on('data',d=>o+=d);c.stderr.on('data',d=>o+=d);c.on('close',v=>{clearTimeout(k);r(v)})})
 fs.writeFileSync(`out/log/${n}.txt`,o);const ok=code===0&&t.need.test(o)&&!BAD.test(o);if(!ok)bad++;console.log(ok?'过':'没过',n,((Date.now()-t0)/1000).toFixed(0)+' 秒');if(!ok)console.log(o.slice(-1500))}}
await Promise.all(Array.from({length:Math.min(4,os.cpus().length)},one));console.log(bad?bad+' 项没过':'全部通过');process.exit(bad?1:0)
