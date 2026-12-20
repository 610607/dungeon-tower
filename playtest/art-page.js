// 美术浏览器检查共用：打包试玩页、开浏览器。页面用 dist/index.html（常规）和 dist/company.html（六人试玩页）。
// 浏览器：环境变量 CHROME 指定，不设用 Playwright 自带的 Chromium。截图写到第一个参数给的目录（默认系统临时目录），不进仓库。
const path = require('node:path'), os = require('node:os'), fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function build() {
  for (const args of [['--classic'], ['--company']]) {
    const r = spawnSync('python3', [path.join(root, 'web/build.py'), ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
    if (r.status !== 0) throw new Error('python3 web/build.py ' + args.join(' ') + ' 失败');
  }
}
async function browser() {
  const { chromium } = require('playwright');
  return chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : { args: ['--no-sandbox'] });
}
const page = name => path.join(root, 'dist', name);
const shots = () => { const d = process.argv[2] || path.join(os.tmpdir(), 'tower-art'); fs.mkdirSync(d, { recursive: true }); return d; };
module.exports = { build, browser, page, shots };
