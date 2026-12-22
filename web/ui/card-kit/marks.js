const unlockOrder=["effect","target","when"];
const groupGap=36,markGap=9;
function rimX(group,count,slot){
  return (group-(count-1)/2)*groupGap+(slot-1)*markGap;
}
// 从框内向外切一像素的台阶，保留包边最外层暗线。
function ticks(g,page,ink,selected=-1,ready=false,pulse=null){
  const light=mixColor(ink,"#fff6d8",.55),dark="#100e20";
  const stripe=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  for(const [i,line] of page.entries()){
    const x=(i-1)*markGap-3,gem=line.rune?.glow;
    const color=gem||ink;
    const lit=selected===i;
    if(!line.open){
      stripe(x,-4,7,2,mixColor(ink,"#281b31",.64));
      stripe(x+1,-3,5,1,ink);
    }else if(gem){
      const shade=mixColor(gem,dark,.55),glint=mixColor(gem,"#ffffff",.58);
      g.save();
      g.shadowColor=gem;g.shadowBlur=5;
      stripe(x,-7,7,5,shade);
      stripe(x+1,-7,5,4,gem);
      g.restore();
      stripe(x+1,-8,5,1,shade);
      stripe(x+2,-8,3,1,glint);
      stripe(x,-6,1,2,gem);
      stripe(x+1,-7,2,2,glint);
      stripe(x+2,-7,1,1,"#ffffff");
      stripe(x+5,-6,1,2,shade);
      stripe(x+4,-4,1,1,shade);
      stripe(x+2,-3,3,1,glint);
    }else{
      stripe(x,-5,7,3,ink);
      stripe(x+1,-6,5,1,light);
      stripe(x,-3,7,1,light);
      stripe(x+1,-5,5,2,dark);
    }
    const wave=pulse?clamp(1-Math.abs(pulse.step-Math.abs(i-pulse.slot)*3-5)/5,0,1):0;
    if(line.open&&(ready||lit||wave)){
      g.save();
      const shine=wave?pulse.color:color;
      g.globalAlpha=lit?.9:Math.max(wave,ready?.7:0);
      g.shadowColor=shine;g.shadowBlur=lit||wave?8:4;
      stripe(x,-6,7,1,shine);
      stripe(x+2,-8,3,1,shine);
      stripe(x+1,-7,5,1,light);
      if(wave){
        stripe(x+2,-7-Math.round(4*wave),3,1,"#fff7cf");
        stripe(x,-5,7,3,mixColor(shine,"#ffffff",wave));
      }
      g.restore();
    }
    if(lit&&line.open){
      stripe(x,-7,7,5,"#fff7cf");
      stripe(x+1,-10,5,1,light);stripe(x+2,-9,3,1,light);stripe(x+3,-8,1,1,light);
    }
  }
}
function paintRim(g,c,state,width,height,geo){
  if(!c.slots)return;
  const full=width===144?1:2;
  const cap=geo?.cover??height;
  for(const [i,page] of state.pages.entries()){
    const leaf=geo?.leaves[i];
    const home=rimX(i,state.pages.length,1)*full;
    const lower=leaf?leaf.y+geo.lh/2:cap;
    const t=clamp((lower-cap)/90,0,1),f=t*t*(3-2*t);
    const scale=full+(1-full)*f;
    const x=home*(1-f),a=(leaf?.a||0)*f;
    g.save();
    g.translate(Math.round(width/2+x),Math.round(Math.max(cap,lower)+x*Math.sin(a)));
    g.rotate(a);g.scale(scale,scale);
    ticks(g,page,c.ink,state.peek==null?-1:state.peek-3*i,state.ready,state.pulse?.group===i?state.pulse:null);
    g.restore();
  }
}
