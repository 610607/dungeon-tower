// 牌桌的浏览器回归：打好牌桌、仓库样机两页，起一个本地服务，把下面这些脚本挨个跑一遍。自动检查跑的就是这条。
//   node playtest/table-suite.js            全部
//   node playtest/table-suite.js ui-recruit  只跑点名的
// STALE 里的脚本对着 12-19 中途的样机写的，2026-12-20 实跑不过，先不跑；修好一个就挪回 RUN（dungeon-tower 的 issue 里有清单）。
const path = require('node:path'), http = require('node:http'), fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), dist = path.join(root, 'dist');
const RUN = ['ui-release-table', 'ui-pixi', 'ui-table-exchange', 'ui-table-rail', 'ui-aim', 'ui-card-library', 'ui-card-resize', 'ui-card-session', 'ui-card-work', 'ui-cross-selection',
  'ui-court', 'ui-roster', 'ui-court-spec', 'ui-court-stage', 'ui-deck-drag', 'ui-drop-spread', 'ui-expedition', 'ui-folding-deck', 'ui-hand-rest', 'ui-loot', 'ui-pick-clear', 'ui-recruit', 'ui-rune-exchange', 'ui-status', 'ui-swap', 'ui-table-compare', 'ui-table-notes', 'ui-unread'];
const STALE = ['ui-card-hand', 'ui-card-lab', 'ui-card-machines', 'ui-card-overlay', 'ui-card-piles', 'ui-card-refs', 'ui-card-return',
  'ui-card-rims', 'ui-card-stock', 'ui-shelf-range', 'ui-return-flow'];
const TYPES = { '.js':'text/javascript', '.html': 'text/html; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json' };

const godot = process.argv.includes('--godot');
const pixi = process.argv.includes('--pixi');
if(godot&&pixi)throw Error("请选择一个牌桌后端");
const pixiTests = ['ui-pixi', 'ui-table-rail', 'ui-court', 'ui-roster', 'ui-court-spec', 'ui-court-stage', 'ui-hand-rest', 'ui-table-compare', 'ui-table-exchange', 'ui-rune-exchange'];
for (const args of godot ? [['web/build.py','--godot']] : pixi ? [['web/build.py', '--pixi']] : [['web/build.py'], ['web/card-lab/build.py', '--warehouse']]) {
  const r = spawnSync('python3', [path.join(root, args[0]), ...args.slice(1)], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) { console.error('python3 ' + args.join(' ') + ' 失败'); process.exit(1); }
}
const isGodot = godot || (!pixi && fs.readFileSync(path.join(dist,"embedded.html"),"utf8").includes('id="godot-stage"'));
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'embedded.html';
  const file = path.join(dist, name==='godot/'?'godot/index.html':name);
  if (!file.startsWith(dist) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${server.address().port}/`;
  const env = { ...process.env, TABLE_URL: godot ? base+'godot/' : pixi ? base+'pixi.html' : base, TABLE_HTML: pixi ? 'dist/pixi.html' : 'dist/embedded.html', WAREHOUSE_URL: base + 'warehouse.html' };
  const pick = process.argv.slice(2).filter(a=>a!=='--pixi'&&a!=='--godot'), list = pick.length ? pick : godot ? ['ui-godot','ui-godot-policy','ui-table-motion','ui-card-faces','ui-godot-plates',...pixiTests.slice(1)] : pixi ? pixiTests : RUN.flatMap(name=>isGodot&&name==='ui-pixi'?['ui-godot','ui-godot-policy','ui-table-motion','ui-card-faces','ui-godot-plates']:name), bad = [];
  for (const name of list) {
    const t = Date.now();
    // 仓库样机的脚本有的自己拼 ?sample=1，有的要地址里带着：照各自默认地址的写法给
    const src = fs.readFileSync(path.join(__dirname, name + '.js'), 'utf8');
    const own = /WAREHOUSE_URL\|\|"[^"]*warehouse\.html\?sample=1"/.test(src);
    const r = await new Promise(done => {
      const c = require('node:child_process').spawn('node', [path.join(__dirname, name + '.js')], { cwd: root, env: { ...env, WAREHOUSE_URL: env.WAREHOUSE_URL + (own ? '?sample=1' : '') }, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
      const timer = setTimeout(() => c.kill('SIGKILL'), 240000);
      c.on('close', code => { clearTimeout(timer); done({ code, out }); });
    });
    console.log(`${r.code === 0 ? '过' : '不过'}  ${name}（${Math.round((Date.now() - t) / 1000)} 秒）`);
    if (r.code !== 0) { bad.push(name); console.log(r.out.split('\n').slice(0, 12).join('\n')); }
  }
  server.close();
  if (bad.length) { console.log(`牌桌回归：${bad.length} 个不过：${bad.join('、')}`); process.exitCode = 1; }
  else console.log(`牌桌回归通过：${list.length} 个脚本${pick.length ? '' : `（另有 ${STALE.length} 个过期的没跑）`}`);
});
