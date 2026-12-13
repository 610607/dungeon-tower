// 发布清单核对：web/ 下美术仓库发布过来的文件和 web/company48/manifest.sha256 对得上。
//   node playtest/manifest.js
// 美术源在 610607/art-tools（签出到 art-draft/ 下用）。那边 `npm run release` 拷运行文件、重写清单；
// 这里只查发布件没被手改、没漏提交。art-draft/ 在的话，再跑一遍那边的核对（源改了有没有发布）。
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const MANIFEST = 'web/company48/manifest.sha256';
const TEXT = /\.(js|cjs|css|json)$/;
// 文本按 LF 算，Windows 上签出成 CRLF 也一样
const read = file => {
  const data = fs.readFileSync(path.join(root, file));
  return TEXT.test(file) ? Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n')) : data;
};
const sha = file => crypto.createHash('sha256').update(read(file)).digest('hex');
const problems = [];
const lines = fs.readFileSync(path.join(root, MANIFEST), 'utf8').trim().split('\n');
for (const line of lines) {
  const m = line.match(/^([0-9a-f]{64})  (.+)$/);
  if (!m) { problems.push(`清单这一行读不懂：${line}`); continue; }
  const [, want, file] = m;
  if (!fs.existsSync(path.join(root, file))) problems.push(`缺 ${file}`);
  else if (sha(file) !== want) problems.push(`${file} 和清单不一致`);
}
if (problems.length) {
  console.error('发布清单对不上：\n  ' + problems.join('\n  '));
  console.error('web/company48 和 web/*.png 不手改：在美术仓库的 court48 跑 npm run release 后一起提交。');
  process.exit(1);
}
console.log(`发布清单核对通过：${lines.length} 个文件。`);
const release = path.join(root, 'art-draft/court48/aurora/battle/release.cjs');
if (fs.existsSync(release)) process.exit(spawnSync(process.execPath, [release], { stdio: 'inherit' }).status ?? 1);
