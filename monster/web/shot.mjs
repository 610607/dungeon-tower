import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright')
import fs from 'node:fs'
const [,,html,script,w='1280',h='720']=process.argv
fs.mkdirSync('out/shots',{recursive:true})
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:+w,height:+h},hasTouch:true,deviceScaleFactor:+(process.env.DPR||1)})
p.on('console',m=>{const t=m.text();if(!/GPU stall|swiftshader/i.test(t))console.log('>',t.slice(0,900))});p.on('pageerror',e=>console.log('ERR',e.message))
await p.goto('file://'+fs.realpathSync(html)+(process.env.Q||''));await p.waitForFunction('window.ready',null,{timeout:60000})
const shot=f=>p.screenshot({path:f});const ev=(f,...a)=>p.evaluate(f,...a)
await (new (Object.getPrototypeOf(async()=>{}).constructor)('p','ev','shot','fs',fs.readFileSync(script,'utf8')))(p,ev,shot,fs)
await b.close()
