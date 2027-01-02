// 打包：node monster/build.js [输出文件]，把 logic.js、ui.js、style.css 拼进 template.html，默认出 dist/monster.html，浏览器直接打开。
const fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = path.resolve(process.argv[2] || path.join(__dirname, '../dist/monster.html'));
const html = read('template.html').replace(/\{\{(style|logic|ui)\}\}/g, (_, k) => read({ style: 'style.css', logic: 'logic.js', ui: 'ui.js' }[k]));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(out, html.length + ' 字');
