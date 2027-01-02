import {build} from 'esbuild';import fs from 'node:fs'
import path from 'node:path';import {execFileSync} from 'node:child_process'
// 用法：node build.mjs [入口=src/main.js] [输出=out/main.html]。先生成 src/core.js、src/run.js（从 ../logic.js、../run.js）和 src/battle.js（从 asm/），这三个文件不提交、不手改
process.chdir(path.dirname(new URL(import.meta.url).pathname))
execFileSync(process.execPath,['tools/core.mjs','../logic.js'],{stdio:'inherit'})
fs.writeFileSync('src/battle.js',['p1','p2','p3a','p3b','p3c','p3d','p4','p5a','p5b','p5c','p5d','p6'].map(f=>fs.readFileSync(`asm/${f}.js`,'utf8')).join(''))
const [,,entry='src/main.js',out='out/main.html']=process.argv;fs.mkdirSync(path.dirname(out),{recursive:true})
const b64=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64')
const icons=Object.fromEntries(fs.readdirSync('assets').filter(f=>f.startsWith('i_')).map(f=>[f.slice(2,-4),b64('assets/'+f)]))
for(const f of fs.readdirSync('assets').filter(f=>f.startsWith('o_')))icons[f.slice(0,-4)]=b64('assets/'+f);for(const k of Object.keys(icons))if(icons['o_'+k])delete icons[k]
const glyphs=fs.readFileSync('assets/glyphs.json','utf8')
const parts=fs.existsSync('assets/parts.json')?fs.readFileSync('assets/parts.json','utf8'):'{}';const PU=Object.fromEntries(Object.keys(JSON.parse(parts)).map(k=>[k,'data:image/webp;base64,'+fs.readFileSync(`assets/a_${k}.webp`).toString('base64')]))
const r=await build({entryPoints:[entry],bundle:true,format:'esm',minify:!process.env.DBG,write:false,define:{DEV:process.env.DEV?'true':'false',BG:JSON.stringify(b64('assets/bg.png')),ICONS:JSON.stringify(icons),PARTS:parts,PARTU:JSON.stringify(PU)}})
const js=r.outputFiles[0].text.replace(/<\/script/g,'<\\/script')
fs.writeFileSync(out,`<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>魔物培育美术样板</title><meta name="claude:search" content="魔物培育的美术样板：能从选魔物打到结算的一整局。12 种魔物、14 种冒险者、器官、牌和刻印全部画完，含商店、培育室、战利品、招募、规则图鉴。Playable pixel-art run: pick a monster, build organs in the shop and tending room, fight adventurers with tag reactions, full preview."><style>html,body{margin:0;height:100%;background:#0a0a1c;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}canvas{display:block;image-rendering:pixelated}</style></head><body><canvas></canvas><script>const GLYPHS=${glyphs}</script><script type="module">${js}</script></body></html>`)
// 正式包里不许有调试场
if(!process.env.DEV&&/调试场|\\u8C03\\u8BD5\\u573A/i.test(js)){console.error('正式包里混进了调试场');process.exit(1)}
console.log(out,(js.length/1e6).toFixed(2)+'MB')
