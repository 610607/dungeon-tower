// 手牌的高低：状态机 dock（raised 抬起、low 名签、away 收起），每次事实变了按决策表 dock 走一次。桌面和手机一样。
// 牌桌压低时保留弧形牌头，战场快捷引用和旧布局用名签；抬起时长成整张，排成弧形。手指第一下点手牌只抬起，再点才打开。
// 收起时手牌一点高都不占；拖着牌时浮出来盖在仓库上，仓库不重排，松手以后才让位。
const handRest=(()=>{
  const bench=$("#bench"),machine=desk.dock,main=document.querySelector("main"),goal={raise:"raised",lower:"low",hide:"away"};
  let near=false,timer=0,bare=null,peeked=false;
  main.classList.add("handRest");
  dock.dataset.hint=L.handHint;
  function over(e){
    const h=Math.max(bench.getBoundingClientRect().height,dock.offsetHeight*(machine.state==="raised"?1:.35));
    if(e.clientY<innerHeight-h)return false;
    if(drag?.held)return true;
    const cards=[...dock.querySelectorAll(":scope > .tile")];
    if(!cards.length)return false;
    return e.clientX>cards[0].getBoundingClientRect().left-24&&e.clientX<cards.at(-1).getBoundingClientRect().right+24;
  }
  function update(){
    const base=spread.snapshot()?.base,empty=!hand.entries.length;
    const act=decideInput("dock",{near,empty,carrying:!!drag?.held,picking:multi.active||(!empty&&tableRail.active()),opened:!!base&&bench.contains(base),
      menu:menu.active&&!!bench.querySelector(".actSource"),focus:!!dock.querySelector(":focus-visible")});
    if(goal[act]!==machine.state)machine.send(act);
    const {state}=machine;
    if(bare!==empty){
      // 占不占地方变了，牌本身的位置不变，不要滑一下。
      bare=empty;bench.classList.add("still");bench.classList.toggle("bare",empty);
      CardKit.present.frame(()=>CardKit.present.frame(()=>bench.classList.remove("still")));
    }
    if(bench.dataset.rest!==state){
      bench.dataset.rest=state;requestArc();
      // 牌面跟着状态换：名签长成整张，或者收回名签。
      for(const n of dock.children)n.motion?.pose({});
    }
  }
  function soon(value){
    if(value){clearTimeout(timer);timer=0;if(!near){near=true;update()}return}
    if(near&&!timer)timer=setTimeout(()=>{timer=0;near=false;update()},interactionGraph.timing.settle);
  }
  addEventListener("pointermove",e=>{if(e.pointerType==="mouse"||drag?.held)soon(over(e))},{capture:true,passive:true});
  // 手指没有悬停：点到手牌就抬着，点别处或者拖完一张再压低。
  addEventListener("pointerdown",e=>{
    peeked=false;
    if(e.pointerType==="mouse")return;
    const inside=bench.contains(e.target),card=e.target.closest?.("#dock>.tile");
    // 整张都看得见就不用先抬。
    peeked=inside&&machine.state==="low"&&!!card&&card.getBoundingClientRect().bottom>innerHeight+8;
    soon(inside);
  },{capture:true,passive:true});
  for(const type of ["pointerup","pointercancel"])addEventListener(type,e=>{if(e.pointerType!=="mouse"&&drag?.held)soon(false)},{capture:true,passive:true});
  document.documentElement.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")soon(false)});
  document.addEventListener("focusin",update);document.addEventListener("focusout",()=>queueMicrotask(update));
  new MutationObserver(update).observe($("#multi"),{attributes:true,attributeFilter:["hidden"]});
  // 拿起、放下（carrying）和手牌重画都会到这里。
  new MutationObserver(update).observe(dock,{attributes:true,attributeFilter:["class"],childList:true});
  CardKit.present.frame(update);
  return {update,get peeked(){return peeked}};
})();
