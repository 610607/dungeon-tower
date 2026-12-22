// 牌桌脚本里要直接点、拖手牌的用这个：手牌固定摊开，占着自己的高，量坐标时不会一会儿高一会儿低。
// 手牌高低本身（空着收起、露半截、碰到弹出）由 ui-hand-rest.js 照真实操作走。
module.exports = frame => frame.addStyleTag({ content: `main.handRest #bench{--base:var(--hand-full)!important;--show:var(--hand-full)!important}
  main.handRest #bench>*{transition:none!important}` });
