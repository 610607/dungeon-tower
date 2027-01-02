// 打对外试玩包：node tools/pack.mjs [网页=out/main.html] [输出目录=out/demo]。只加标题、图标、加载画面、报错提示和署名，不改游戏本身。
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process'
const here=path.dirname(new URL(import.meta.url).pathname),[,,src=path.join(here,'../out/main.html'),out=path.join(here,'../out/demo')]=process.argv
const TITLE='魔物培育',DESC='培育魔物，组合器官和卡牌，迎战冒险者小队的回合制卡牌游戏。试玩版。'
let h=fs.readFileSync(src,'utf8');const swap=(a,b)=>{const n=h.split(a).length-1;if(n!==1)throw Error('应当正好一处，实际 '+n+'：'+String(a).slice(0,40));h=h.replace(a,()=>b)}
const icon='data:image/png;base64,'+fs.readFileSync(path.join(here,'../assets/i_p_slime.png')).toString('base64')
const meta=h.match(/<title>[^<]*<\/title><meta name="claude:search"[^>]*>/);if(!meta)throw Error('找不到标题')
swap(meta[0],`<title>${TITLE}</title><meta name="claude:search" content="${DESC}Turn-based monster-raising card game demo in pixel art: build organs and cards, trigger tag reactions, fight adventurer parties."><meta name="description" content="${DESC}"><meta property="og:title" content="${TITLE}"><meta property="og:description" content="${DESC}"><link rel="icon" href="${icon}"><style>#ld{position:fixed;inset:0;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;background:#0a0a1c;color:#e8d3a8;font:16px/1.6 system-ui,sans-serif;text-align:center;padding:24px;z-index:9}#ld b{font-size:30px;letter-spacing:.1em}</style>`)
swap('<body><canvas></canvas>',`<body><canvas></canvas><div id="ld"><b>${TITLE}</b><span>加载中…</span></div><script>(()=>{const d=document.getElementById('ld'),s=d.querySelector('span');let bad=0;const fail=()=>{if(window.ready||bad)return;bad=1;s.textContent='无法启动。请用新版 Chrome、Edge、Safari 或 Firefox 打开，并开启硬件加速。'};addEventListener('error',fail);addEventListener('unhandledrejection',fail);const t=setInterval(()=>{if(window.ready){clearInterval(t);d.remove()}},50)})()</script>`)
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'index.html'),h)
const mit=fs.readFileSync(path.join(here,'three-LICENSE.txt'),'utf8'),ofl=fs.readFileSync(path.join(here,'../assets/glyphs-LICENSE-OFL.txt'),'utf8')
fs.writeFileSync(path.join(out,'CREDITS.txt'),`${TITLE} 试玩版\n\n图像由生成式 AI 出图，再经人工流程处理。\n\n第三方内容\n- three.js（MIT）\n- Fusion Pixel Font 缝合像素字体（SIL OFL 1.1）\n\n======== three.js ========\n${mit}\n\n======== Fusion Pixel Font ========\n${ofl}\n`)
const zip=path.join(out,'monster-demo-web.zip');fs.rmSync(zip,{force:true});execFileSync('zip',['-jq',zip,path.join(out,'index.html'),path.join(out,'CREDITS.txt')])
console.log(zip,(fs.statSync(zip).size/1e6).toFixed(2)+' MB')
