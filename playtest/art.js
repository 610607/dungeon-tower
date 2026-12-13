// 美术成品包：美术仓库 610607/art-tools 出 tower/dist/，这里按提交号取进 web/（目录一样），提交号记在 art.lock。
//   node playtest/art.js fetch <提交号>        从 GitHub 取那个提交的成品包，拷进 web/，写 art.lock
//   ART_TOOLS=<美术仓库> node playtest/art.js fetch --local
//                                            从本机签出的美术仓库取（它的当前提交；没提交的改动不认）
//   node playtest/art.js leaders              打印层主名单，给美术仓库的 tower/defenders/party/leaders.json
// 核对取回来的包：node playtest/manifest.js（自动检查跑）。
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const REPO = 'https://github.com/610607/art-tools';
const LOCK = path.join(root, 'art.lock');
const MANIFEST = 'web/company48/manifest.sha256';   // 包里的 manifest.sha256，路径相对 web/
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

// 把美术仓库某个提交的成品包解到一个临时目录，返回 [目录, 完整提交号]。
// 包在 tower/dist（2026-12-13 美术仓库改名以后），更早的提交在 court48/dist。
const DISTS = ['tower/dist', 'court48/dist'];
function unpack(ref, local) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tower-art-'));
  let repo = local, commit;
  if (local) {
    commit = git(['rev-parse', ref || 'HEAD'], local);
  } else {
    repo = path.join(tmp, 'repo');
    git(['init', '-q', '--bare', repo]);
    git(['fetch', '-q', '--depth', '1', REPO, ref], repo);
    commit = git(['rev-parse', 'FETCH_HEAD'], repo);
  }
  const out = path.join(tmp, 'out');
  fs.mkdirSync(out);
  const dist = DISTS.find(d => git(['ls-tree', '--name-only', commit, d], repo));
  if (!dist) throw new Error(`美术仓库 ${commit.slice(0, 7)} 里没有成品包（${DISTS.join('、')}）`);
  const tar = execFileSync('git', ['archive', commit, dist], { cwd: repo, maxBuffer: 1 << 28 });
  execFileSync('tar', ['x', '-C', out], { input: tar });
  return [path.join(out, dist), commit, tmp];
}
const listed = file => fs.readFileSync(file, 'utf8').trim().split('\n').map(l => l.match(/^([0-9a-f]{64})  (.+)$/)[2]);
module.exports = { unpack, listed, LOCK, MANIFEST, root };

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'fetch') {
    const local = rest.includes('--local') ? process.env.ART_TOOLS : null;
    const ref = rest.find(a => !a.startsWith('--'));
    if (rest.includes('--local') && !local) { console.error('--local 要设 ART_TOOLS=<美术仓库签出的目录>'); process.exit(1); }
    if (!local && !ref) { console.error('用法：node playtest/art.js fetch <提交号> | --local'); process.exit(1); }
    const [dist, commit, tmp] = unpack(ref, local);
    const files = listed(path.join(dist, 'manifest.sha256'));
    // 旧包里有、新包里没有的删掉
    const old = fs.existsSync(path.join(root, MANIFEST)) ? listed(path.join(root, MANIFEST)) : [];
    for (const f of old) if (!files.includes(f)) fs.rmSync(path.join(root, 'web', f), { force: true });
    for (const f of [...files, 'manifest.sha256']) {
      const to = f === 'manifest.sha256' ? path.join(root, MANIFEST) : path.join(root, 'web', f);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(path.join(dist, f), to);
    }
    fs.writeFileSync(LOCK, commit + '\n');
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`取了美术仓库 ${commit.slice(0, 7)} 的成品包：${files.length} 个文件进 web/，art.lock 已更新。`);
    console.log('接着跑 node playtest/manifest.js，再打包试玩。');
  } else if (cmd === 'leaders') {
    const data = require(path.join(root, 'content/tower.json'));
    const commit = git(['rev-parse', '--short', 'HEAD'], root);
    console.log(JSON.stringify({ tower: commit, leaders: data.bosses.map(b => b.from).filter(Boolean) }));
    console.log('把 leaders 和 tower 两项写进美术仓库的 tower/defenders/party/leaders.json，在那边 npm run release 后提交。');
  } else {
    console.error('用法：node playtest/art.js fetch <提交号> | fetch --local | leaders');
    process.exit(1);
  }
}
