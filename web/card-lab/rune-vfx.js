// 只读表现。按符文种类覆盖元素，实例编号不参与选择。见 docs/design/75-vfx.md。
function createRuneVfx({byId={},byEffect={}}={}){
  function compile(entries){
    return new Map(Object.entries(entries).map(([key,p])=>{
      const {inRate=1,outRate=1,fadeMs=600,paint=null,pose=null}=p;
      if(![inRate,outRate].every(n=>Number.isFinite(n)&&n>=.5&&n<=2)||
         !Number.isFinite(fadeMs)||fadeMs<25||fadeMs>600||
         (pose!==null&&typeof pose!=="function")||
         (paint!==null&&typeof paint!=="function"))throw new TypeError("runeVfx: "+key);
      return [key,Object.freeze({inRate,outRate,fadeMs,paint,pose})];
    }));
  }
  const ids=compile(byId),effects=compile(byEffect);
  function resolve(glyph){
    if(glyph?.kind!=="glyph")return null;
    return ids.get(glyph.id)??effects.get(glyph.effect)??null;
  }
  // 纹理缓存用 id、effect 和方向区分同色符文。回调只能拿到局部绘制参数。
  function cue(glyph,inward){
    const profile=resolve(glyph);
    return profile?{id:glyph.id,effect:glyph.effect,inward,profile}:null;
  }
  return Object.freeze({resolve,cue});
}


// 快速越过别的孔只抑制视觉吸附，松手仍按真实落点校验。
function runeTransit(d){
  let x=d.start,y=d.y,at=0,crossing=false;
  const start=performance.now();
  return (now,dt)=>{
    const speed=Math.hypot(d.x-x,d.pointerY-y)/dt;
    x=d.x;y=d.pointerY;
    if(!d.pull)crossing=y<runeFan.getBoundingClientRect().top-(crossing?0:12);
    at=d.snap?(at||now):0;
    return {snap:at&&speed>480&&now-at<100?null:d.snap,crossing,age:now-start};
  };
}

function elementPaint(kind){
 return ({g,tone,inward,progress:u})=>{
  const t=inward?1-u:u
  g.globalAlpha*=Math.min(1,(1-u)*2.2)
  if(CardKit.present.runePixels?.(g,kind,tone,inward,u))return
  const rects=[]
  const pixel=(x,y,w,h,col=tone)=>rects.push([Math.round(x),Math.round(y),w,h,col])
  const white='#fff6d8'
  if(kind==='ice'){
   const r=14+6*Math.floor(t*3)/3
   for(const s of [-1,1])for(const v of [-1,1]){
    pixel(s*r-1,v*r-1,3,3,white)
    pixel(s*(r-3)-1,v*r-1,3,2)
    pixel(s*r-1,v*(r-3)-1,2,3)
   }
  }else if(kind==='burn'){
   for(const s of [-1,1]){
    const h=Math.round(8*(1-u))+1
    pixel(s*(16+4*t)-1,6-21*u,h>4?3:2,h,'#ff773b')
    pixel(s*15-1,2-17*u,2,3,white)
    pixel(s*10,-12-9*u,2,4,'#ffc657')
   }
  }else if(kind==='poison'){
   for(const [i,ang] of [2.6,3.7,-.68,.69].entries()){
    const v=Math.max(0,(u-.06*i)/(1-.06*i)),r=18+4*(inward?1-v:v)
    const x=r*Math.cos(ang),b=r*Math.sin(ang)-2*v
    const q=Math.round(1+2*Math.sin(Math.PI*v))
    pixel(x-q,b-q+1,q*2+1,2*q-1);pixel(x-q+1,b-q,2*q-1,2*q+1)
    pixel(x-1,b-1,2,2,white)
   }
  }else{
   const j=[0,2,-2,0,1,0,0,0,0,0,0][Math.round(u*10)]||0
   for(const s of [-1,1]){
    const x=s*(16+4*t)
    pixel(x+j,-10,2,7,'#bd90ff');pixel(x-j,-2,2,5,white);pixel(x+j,6,2,4,'#bd90ff')
   }
  }
  CardKit.present.pixels(g,rects)
 }
}
const runeVfx=createRuneVfx({byEffect:{
  ice:{inRate:.74,outRate:.80,fadeMs:275,paint:elementPaint("ice")},
  burn:{inRate:1.33,outRate:1.34,fadeMs:200,paint:elementPaint("burn"),pose:(p,t)=>p.y-=6*t},
  poison:{inRate:.82,outRate:.88,fadeMs:325,paint:elementPaint("poison"),pose:(p,t)=>p.w+=4*t},
  fear:{inRate:1.12,outRate:1.15,fadeMs:250,paint:elementPaint("fear"),pose:(p,t,age)=>p.a+=.075*Math.sin(age/24)*t}
},byId:{}});
