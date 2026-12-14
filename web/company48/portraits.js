// Read the same sprite layers and masks as the standalone company viewer.
// A new buffer per portrait keeps temporary hats out of the cached layers.
// 色阶换色（#12，照 LPC 生成器“部件只画一份、按材质色阶换色”的做法自己写）：
// 头发取那人头发层的全部颜色，衣服取衣服层里最多的那一个色相，按亮度排位换成色阶里的对应一级。
// 描边、深线（亮度 < 48）不动。portraitAt(head,dress,tint) 的 tint 是 {hair:色阶,cloth:色阶}，色阶是 [[r,g,b],...] 由暗到亮。
const lum=([r,g,b])=>(r+2*g+b)/4
function hueSat([r,g,b]){
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min
  if(!d)return [0,0]
  const h=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4
  return [h*60,d/max]
}
// counts：Map 'r,g,b' → 出现次数。dominant 为真时只取次数最多的那一个色相。返回 Map 'r,g,b' → [r,g,b]。
function recolor(counts,ramp,dominant=false){
  let list=[...counts].map(([k,n])=>({k,n,c:k.split(',').map(Number)})).filter(e=>lum(e.c)>=48)
  if(dominant){
    const bins=new Array(12).fill(0)
    for(const e of list){const [h,s]=hueSat(e.c);if(s>=.2)bins[Math.floor(h/30)%12]+=e.n}
    const top=bins.indexOf(Math.max(...bins))
    if(!bins[top])return new Map()
    let sx=0,sy=0
    for(const e of list){const [h,s]=hueSat(e.c);if(s>=.2&&Math.floor(h/30)%12===top){sx+=Math.cos(h*Math.PI/180)*e.n;sy+=Math.sin(h*Math.PI/180)*e.n}}
    const centre=(Math.atan2(sy,sx)*180/Math.PI+360)%360
    list=list.filter(e=>{const [h,s]=hueSat(e.c);const d=Math.abs((h-centre+540)%360-180);return s>=.15&&d<=25})
  }
  if(!list.length)return new Map()
  const ls=list.map(e=>lum(e.c)),lo=Math.min(...ls),hi=Math.max(...ls)
  return new Map(list.map((e,i)=>[e.k,ramp[Math.round((hi>lo?(ls[i]-lo)/(hi-lo):.5)*(ramp.length-1))]]))
}
// 一张 RGBA 图层里的颜色计数
function tally(layers,into=new Map()){
  for(const layer of layers)if(layer)for(let i=0;i<layer.length;i+=4)if(layer[i+3]){
    const k=layer[i]+','+layer[i+1]+','+layer[i+2]
    into.set(k,(into.get(k)||0)+1)
  }
  return into
}
function paintLayer(layer,map){
  if(!layer||!map.size)return layer
  const out=new Uint8ClampedArray(layer)
  for(let i=0;i<out.length;i+=4)if(out[i+3]){
    const c=map.get(out[i]+','+out[i+1]+','+out[i+2])
    if(c)out.set(c,i)
  }
  return out
}
const HAIR=['back','front','side'],CLOTH=['cloth','arms']
function companyPortraits(sheet,catalog,dresser,compose){
  const {cast,batches,files,poses,anchor,tones}=catalog
  const row=48*cast.length*4
  if(sheet.length!==row*48*files.bust.rows.length)throw Error('Wrong portrait atlas dimensions')
  const bust=cast.map(({tone},f)=>{
    const part={tone,batch:batches[f],doll:false}
    files.bust.rows.forEach((key,y)=>{
      const layer=part[key]=new Uint8ClampedArray(9216)
      for(let i=0;i<48;i++){
        const start=(48*y+i)*row+192*f
        layer.set(sheet.subarray(start,start+192),192*i)
      }
    })
    return part
  })
  const draw=dresser({bust},tones,poses,anchor,compose)
  const tinted=new Map()
  // 换了色的一套图层，按“谁的头发、谁的衣服、哪条色阶”缓存。
  function variant(hair,dress,tint){
    const key=[hair,dress,tint.hair?.join(';'),tint.cloth?.join(';')].join('|')
    if(!tinted.has(key)){
      const hairMap=tint.hair?recolor(tally(HAIR.map(k=>bust[hair][k])),tint.hair):new Map()
      const clothMap=tint.cloth?recolor(tally(CLOTH.map(k=>bust[dress][k])),tint.cloth,true):new Map()
      const parts=bust.map((p,i)=>{
        const q={...p}
        if(i===hair)for(const k of HAIR)q[k]=paintLayer(p[k],hairMap)
        if(i===dress)for(const k of CLOTH)q[k]=paintLayer(p[k],clothMap)
        return q
      })
      tinted.set(key,dresser({bust:parts},tones,poses,anchor,compose))
    }
    return tinted.get(key)
  }
  const at=(head,dress,tint)=>{
    const face=Math.floor(head/cast.length),hair=head%cast.length
    const render=tint&&(tint.hair||tint.cloth)?variant(hair,dress,tint):draw
    return render('bust',{face,dress,hair,skin:cast[face].tone,jewel:cast[face].earring?face:-1})
  }
  return Object.assign(at,{recolor,tally})
}
if(typeof module==='object')module.exports=companyPortraits
