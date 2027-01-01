// 引用顺序保持不变。每行从右往左发牌，接下来的牌藏在前一张下面。
function spreadGeometry({width,height,cx,cy,cardWidth,count,single,left,right,inset,selected=[]}){
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const pad=12,room=Math.max(1,width-2*pad);
  const rail=!single&&inset>0;
  const cols=rail||single||count<=5?count:Math.ceil(count/2);
  const rows=Math.ceil(count/cols);
  // 候选区预先为两张比较牌留足宽度，切换时只挪位置，不改变牌的尺寸。
  const reserved=Math.min(2,cols-1);
  const fit=room/(1+reserved*1.05+(cols-1-reserved)*.52);
  const fullHeight=Math.max(1,(height-inset-2*pad-6)*112/152);
  // 两行放不下时缩小到都露全，不把第二行切掉半截；再矮才滚动。
  const both=(height-inset-2*pad)/(1+(rows-1)*1.06)*112/152;
  const w=rail?Math.min(fullHeight,clamp(fit,58,122)):single?cardWidth:Math.min(clamp(cardWidth*.91,88,138),rows>1?Math.max(60,both):Infinity);
  const h=w*152/112,stride=h*1.06;
  const edge=n=>single&&n?Math.min(room*.21,w*(.95+.64*(n-1))):0;
  const budget=room-edge(left)-edge(right);
  const pitch=clamp((budget-w)/Math.max(1,cols-1),w*.55,w*.94);
  const tall=h+(rows-1)*stride;
  const open=new Set(selected),cards=[];
  let content=0;
  for(let line=0;line<rows;line++){
    const first=line*cols,length=Math.min(cols,count-first);
    // 选中牌右边要留出整张牌和边框，未选中的牌平摊剩余空间。
    let gaps=0;
    for(let j=1;j<length;j++)if(open.has(first+j))gaps++;
    const wide=w*1.05;
    const ordinary=length-1-gaps;
    const step=gaps?clamp((budget-w-wide*gaps)/Math.max(1,ordinary),w*.52,pitch):pitch;
    const span=w+step*ordinary+wide*gaps;
    content=Math.max(content,span);
    let x=w;
    for(let j=0;j<length;j++){
      const i=first+j,u=length===1?0:1-2*j/(length-1);
      if(j)x+=open.has(i)?wide:step;
      cards.push({right:x,y:line*stride,dy:(u*u-.5)*w*.06,a:u*.047});
    }
  }
  const span=Math.min(content,budget);
  const x=clamp(rail?(width-span)/2:cx+w/2-span,pad+edge(left),width-pad-edge(right)-span);
  const start=Math.min(inset,Math.max(0,height-h-pad*2))+pad;
  const visible=Math.min(tall,Math.max(1,height-start-pad));
  const y=clamp(cy-visible/2,start,height-pad-visible);
  const rect=rail?{x:0,y:0,w:width,h:height}:{x:x-pad,y:y-pad,w:span+pad*2,h:visible+pad*2};
  const top=rail?inset+pad+2+Math.max(0,(fullHeight-w)*76/112):pad;
  for(const c of cards){c.x=(rail?x:pad)+content-c.right;c.y+=top}
  // 只按静态排布判断是否需要平移，倾斜、阴影和弹簧位移不计入内容尺寸。
  const overflow=Math.max(0,content-span);
  const panX=overflow>.5,panY=!rail&&tall-visible>.5;
  return {rect,w,h,cards,pitch,stride,rail,overflow,panX,panY};
}

// 牌桌按顶牌在左的顺序摊开。长堆换行，保留垂直滚动。
function tableSpreadGeometry(width,height,cx,cy,count,hand,baseTop){
  if(count>0&&typeof CardPhysics!=="undefined"&&CardPhysics.stage){
    const out=CardPhysics.stage.solve(0,"spread",[width,height,cx,cy,count,+!!hand,baseTop,innerHeight]);
    const [x,y,rw,rh,w,h,pitch,stride,panY]=out;
    const cards=Array.from({length:count},(_,i)=>({x:out[9+3*i],y:out[10+3*i],a:out[11+3*i],dy:0}));
    return {rect:{x,y,w:rw,h:rh},w,h,cards,pitch,stride,rail:false,overflow:0,panX:false,panY:!!panY};
  }
  const low=hand?Math.max(100,baseTop-18):height-12,high=hand?36:0;
  const w=Math.min(110,width*.233,innerHeight*.21,Math.max(45,(low-high)/1.48)),h=w*152/112;
  const step=Math.min(w*.97,(width-w-38)/Math.max(1,count-1));
  const long=step<w*.5,cols=long?Math.max(2,Math.floor((width-12)/(w+9))):count;
  const pitch=long?w+9:step,stride=h+9,span=w+pitch*(cols-1);
  const x=Math.max(4,Math.min(width-span-4,(long?width/2:cx)-span/2));
  const y=long?Math.max(high,low-innerHeight*.48):Math.max(high,Math.min(low-w*1.4,hand?low-w*1.42:cy-w*.68));
  const cards=Array.from({length:count},(_,i)=>{
    const t=(i-(count-1)/2)/Math.max(1,(count-1)/2);
    return {x:i%cols*pitch+4,y:Math.floor(i/cols)*stride+6,a:long?0:t*(hand?7:4)*Math.PI/180,dy:0};
  });
  const total=Math.ceil(count/cols)*stride+3,visible=Math.min(total,low-y+12);
  return {rect:{x:x-4,y:y-6,w:span+8,h:visible},w,h,cards,pitch,stride,rail:false,overflow:0,panX:false,panY:visible<total};
}
