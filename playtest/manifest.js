// 美术成品包核对：web/ 下从美术仓库取来的文件和包里的清单 web/company48/manifest.sha256 对得上，
// 层主名单（web/leaders.json）和 content/tower.json 一致。
//   node playtest/manifest.js            只看本地
//   node playtest/manifest.js --remote   再去 GitHub 核对：清单和 art.lock 那个提交的包一模一样（自动检查跑这个）
// 包从美术仓库 610607/art-tools 取（node playtest/art.js fetch <提交号>），web/ 下这些文件不手改。
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { unpack, listed, LOCK, MANIFEST, root } = require('./art.js');
const TEXT = /\.(js|cjs|css|json)$/;
// 文本按 LF 算，Windows 上签出成 CRLF 也一样
const read = file => {
  const data = fs.readFileSync(file);
  return TEXT.test(file) ? Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n')) : data;
};
const sha = file => crypto.createHash('sha256').update(read(file)).digest('hex');
const problems = [];
if (!fs.existsSync(LOCK) || !/^[0-9a-f]{40}\n?$/.test(fs.readFileSync(LOCK, 'utf8'))) problems.push('art.lock 应是美术仓库的一个完整提交号');
const lines = fs.readFileSync(path.join(root, MANIFEST), 'utf8').trim().split('\n');
for (const line of lines) {
  const m = line.match(/^([0-9a-f]{64})  (.+)$/);
  if (!m) { problems.push(`清单这一行读不懂：${line}`); continue; }
  const [, want, file] = m, at = path.join(root, 'web', file);
  if (!fs.existsSync(at)) problems.push(`缺 web/${file}`);
  else if (sha(at) !== want) problems.push(`web/${file} 和清单不一致`);
}
const leadersFile = path.join(root, 'web/leaders.json');
if (fs.existsSync(leadersFile)) {
  const want = require(path.join(root, 'content/tower.json')).bosses.map(b => b.from).filter(Boolean);
  const have = JSON.parse(fs.readFileSync(leadersFile, 'utf8')).leaders;
  if (JSON.stringify(want) !== JSON.stringify(have))
    problems.push(`美术包里的层主名单过期了：包里 ${JSON.stringify(have)}，content/tower.json 是 ${JSON.stringify(want)}。` +
      '跑 node playtest/art.js leaders，把结果交给美术仓库（tower/defenders/party/leaders.json）出新包再取');
}
if (problems.length) {
  console.error('美术成品包对不上：\n  ' + problems.join('\n  '));
  console.error('web/ 下的美术文件不手改：在美术仓库出包（npm run release）、提交，再 node playtest/art.js fetch <提交号>。');
  process.exit(1);
}
console.log(`美术成品包核对通过：${lines.length} 个文件，层主名单没过期。`);
if (process.argv.includes('--remote')) {
  const commit = fs.readFileSync(LOCK, 'utf8').trim();
  const [dist, , tmp] = unpack(commit);
  const same = fs.readFileSync(path.join(dist, 'manifest.sha256')).equals(fs.readFileSync(path.join(root, MANIFEST)));
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!same) { console.error(`web/ 里的包和美术仓库 ${commit.slice(0, 7)} 的不一样：重新 node playtest/art.js fetch ${commit.slice(0, 7)}`); process.exit(1); }
  console.log(`和美术仓库 ${commit.slice(0, 7)} 的成品包一致（${listed(path.join(root, MANIFEST)).length} 个文件）。`);
}
