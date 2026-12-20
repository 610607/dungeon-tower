// 牌桌单独编的状态图（web/vendor/engine-machine.rs）要和 core 依赖的那版引擎里的 kernel/machine.rs 逐字相同。
// 引擎升了版本：改 core/Cargo.toml 的 rev，再把引擎里的文件拷过来（node playtest/engine-vendor.js --write）。
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1'], { cwd: path.join(root, 'core'), maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'inherit'] }));
const engine = meta.packages.find(p => p.name === 'engine' && /610607\/engine/.test(p.source || ''));
if (!engine) { console.error('core 的依赖里没找到引擎'); process.exit(1); }
const theirs = path.join(path.dirname(engine.manifest_path), 'src/kernel/machine.rs');
const ours = path.join(root, 'web/vendor/engine-machine.rs');
if (process.argv.includes('--write')) { fs.copyFileSync(theirs, ours); console.log(`已拷贝引擎 ${engine.version} 的状态图`); return; }
if (fs.readFileSync(theirs, 'utf8') !== fs.readFileSync(ours, 'utf8')) {
  console.error(`web/vendor/engine-machine.rs 和引擎 ${engine.version}（${engine.source.split('#')[1].slice(0, 7)}）的 kernel/machine.rs 不一样：node playtest/engine-vendor.js --write`);
  process.exit(1);
}
console.log(`状态图和引擎 ${engine.version} 一致`);
