const session=createCardSession(typeof desk==="undefined"?null:desk);
const images={};let reduced=typeof host!=="undefined"&&host?host.quiet:matchMedia("(prefers-reduced-motion: reduce)").matches;
CardKit.present.setQuiet(()=>reduced);
const {W,H,numberText,painter,statusTop,statusCell,unlockOrder,makeStack,advanceStack,leafRestY,leafWidth,leafHeight,spacing,
  rimX,tabFace,tabRatio,markGap,groupGap,createSocketInteraction,rimIndex,renderSocketPeek,fineSlot,cardDetail}=createCardArt({txt,assets,images,reduced});
const templates=sample.map(c=>{
  const [name,rank,...effects]=txt[c.id];
  const rarity=txt.ranks.indexOf(rank);
  const opened=c.kind==="unit"?unlockOrder.slice(0,assets.opened[rarity]):c.opened;
  if(c.kind==="unit"&&c.pages.length+1!==assets.groups[rarity])throw Error("line_n");
  return {...c,name,rank,opened,base:c.base?.map(([key,n])=>numberText(txt[key],n)),
    pages:(c.pages||[]).map(page=>({effects:txt[page.key].map((t,i)=>numberText(t,page.values[i]))})),
    effects:effects.map((text,i)=>numberText(text,c.values[i]))};
});
