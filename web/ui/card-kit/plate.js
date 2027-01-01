// 模板编号由构建器从 Godot 生成。浏览器保留原字体度量、图集和像素合成。
const {Mode:Plate,Op:Draw,TextSlot:Slot,Paint:Tint}=__PLATE_IDS__;
function plateContent(c,state,mode,accent){
  const single=!!c.slots&&!(state.layout?state.layout.count>1:c.pages?.length);
  const [first,second]=c.summary||[c.base?.slice(0,2).join("，")??"",c.base?.[2]??""];
  const clauses=second.split(" · ");
  const lines=!c.domain&&second.length>13?(clauses.length===2?clauses:second.match(/.{1,13}/gu)):[second];
  const domain=mode===Plate.BACK?c.domain:txt.labels.domain+"  "+c.domain;
  let parts=c.domain?domain.match(mode===Plate.BACK?/.{1,12}/gu:/.{1,14}/gu):[];
  if(mode!==Plate.BACK&&parts.length>3)parts=[domain.slice(0,14),domain.slice(14,28),domain.slice(28)];
  return {single,first,second,lines,parts,accent};
}
function plateText(c,s,mode,copy,id,i){
  switch(id){
    case Slot.READ_HP:return numberText(txt.hp,c.condition?.life??c.hp);
    case Slot.READ_ATK:return numberText(txt.atk,c.atk);
    case Slot.READ_DELAY:return numberText(txt.delay,c.delay);
    case Slot.READ_LABEL:return (c.labels||[txt.when,txt.affected,txt.effect])[i];
    case Slot.READ_VALUE:return c.base[i];
    case Slot.ROW_KEY:return places[i];
    case Slot.ROW_VALUE:return s.preview===s.index*3+i?s.rune.effects[i]:copy.lines[i].text;
    case Slot.ROW_PLACE:return places[i];
    case Slot.PREVIOUS:return copy.lines[i].text;
    case Slot.INCOMING:return (s.returnIndex===s.index*3+i?s.returnCard:s.rune).effects[i];
    case Slot.BADGE:return c.badge??c.level;
    case Slot.TAB_VALUE:return c.badge??c.level??c.rank??"";
    case Slot.RANK:return mode===Plate.REFERENCE?c.badge:c.rank;
    case Slot.COUNT:return numberText(txt.coefficient,s.count);
    case Slot.TRAIT:return c.trait||txt.labels.rail.socketable;
    case Slot.NOTE:return c.note;
    case Slot.LEVEL:return numberText(txt.labels.rail.grade,c.level);
    case Slot.CONDITION:return c.condition.label;
    case Slot.HP:return c.condition?.life??c.hp;
    case Slot.ATTACK:return c.atk;
    case Slot.DELAY:return c.delay+txt.labels.sec;
    case Slot.BASE_LABEL:return c.labels[i];
    case Slot.BASE_VALUE:return c.base[i];
    case Slot.EFFECT_NAME:return places[i];
    case Slot.EFFECT:return c.effects[i];
    case Slot.FIRST:return copy.first;
    case Slot.SECOND:return copy.second;
    case Slot.SECOND_LINE:return copy.lines[i];
    case Slot.CLOSE:return txt.labels.rail.close;
    case Slot.NAME:return c.name;
    case Slot.DOMAIN_NAME:return txt.labels.domain;
    case Slot.DOMAIN:return copy.parts[i];
    default:throw Error("未知牌面文字 "+id);
  }
}
function createPlatePainter(g,{frame,field,heading,text,art,crest,rule,wash,rect,diamond,seal,hole,statIcon,panel}){
  if(!assets.rail||typeof CardPhysics==="undefined"||!CardPhysics.stage)return null;
  const align=["center","left","right"],palette=[],swatch=faceTheme.socket;
  for(const [name,ink] of Object.entries(faceTheme.plate))palette[Tint[name]]=ink;
  Object.assign(palette,{[Tint.SHORT]:swatch.short,[Tint.TALL]:swatch.tall,[Tint.OLD]:swatch.old,
    [Tint.CHANGED]:swatch.changed,[Tint.VALUE]:swatch.value});
  return (c,state,input,copy)=>{
    const mode=input[0];
    if(mode===Plate.COVER||mode===Plate.INSET||mode===Plate.FOOT){
      const offset=mode===Plate.INSET?state.index*3:0;
      let changed=0;
      for(const index of state.diff||[])if(index>=offset&&index<offset+31)changed|=1<<(index-offset);
      input.push(changed);
      if(mode===Plate.COVER)input.push(Tint[faceTheme.summaryInk[c.id]]??Tint.ACCENT);
    }
    const plan=cardGeometry("plate",input);
    let row,line,lit,tone,color;
    const colors=palette.slice();
    colors[Tint.INK]=c.ink;colors[Tint.GLOW]=c.glow;
    colors[Tint.ACCENT]=copy?.accent;
    if(state.stats){
      for(const [key,slot,read] of [["hp",Tint.STAT_HP,Tint.READ_HP],["atk",Tint.STAT_ATK,Tint.READ_ATK],["delay",Tint.STAT_DELAY,Tint.READ_DELAY]]){
        colors[read]=state.stats[key];
        if(state.stats[key])colors[slot]=state.stats[key];
      }
    }
    if(mode===Plate.INSET){
      colors[Tint.PREVIEW]=state.rune?.glow;
      colors[Tint.ROW_FOCUS]=mixColor(c.ink,swatch.focus,swatch.focusMix);
      colors[Tint.ROW_SOCKET]=state.ready?c.ink:swatch.read;
    }
    if(mode===Plate.FOOT&&c.slots)colors[Tint.CHEVRON]=mixColor(c.ink,swatch.edge,swatch.edgeMix);
    if(mode===Plate.MINI)colors[Tint.HOLE_MIDDLE]=mixColor(c.ink,colors[Tint.HOLE_INNER],.72);
    for(let j=0;j<plan.length;j+=7){
      const a=plan[j+1],b=plan[j+2],d=plan[j+3],e=plan[j+4],f=plan[j+5],k=plan[j+6];
      switch(plan[j]){
        case Draw.FRAME:frame(c,a,b,d);break;
        case Draw.FIELD:field(e?{...c,...c.cover}:c,a,b,d<0?undefined:d);break;
        case Draw.TITLE:heading(c,a,b,d,e);break;
        case Draw.TEXT:{
          const index=(k&65535)>>2,paint=k>>>16;
          const value=plateText(c,state,mode,copy,a,index);
          const ink=paint===Tint.INSTALLED?copy.lines[index].rune?.glow||swatch.value:colors[paint];
          text(value,b,d,e,ink,align[k&3],f||undefined);
          break;
        }
        case Draw.ART:art(e?c.cover:c,a,b,d);break;
        case Draw.CREST:crest(c,a,b);break;
        case Draw.RULE:rule(c,a,b,!!d);break;
        case Draw.WASH:wash(a,b,d,e,faceTheme.wash[f]);break;
        case Draw.SAVE:g.save();break;
        case Draw.RESTORE:g.restore();break;
        case Draw.ALPHA:g.globalAlpha=a;break;
        case Draw.CLIP:g.beginPath();g.rect(a,b,d,e);g.clip();break;
        case Draw.PANEL:panel(a,b,d,e,colors[f],k);break;
        case Draw.RECT:rect(a,b,d,e,colors[f]);break;
        case Draw.DIAMOND:diamond(a,b,d,colors[e]);break;
        case Draw.SEAL:seal(c,a,b,d);break;
        case Draw.HOLE:hole(a,b,d,colors[e]);break;
        case Draw.STAT:statIcon(a,b,d);break;
        case Draw.RIM:paintRim(g,c,state,a,b);break;
        case Draw.PATTERN:
          for(let y=d;y<b-12;y+=e)for(let x=f;x<a-12;x+=e)diamond(x+(y%28===4?4:0),y,k,"#362944");
          break;
        case Draw.ECHO:
          g.save();g.globalAlpha=f;rect(a,b,d,e,copy.tone);g.restore();break;
        case Draw.MARK:{
          const sign=copy.term.sign,style=faceTheme.comparison,ink=sign>0?style.positive:sign<0?style.negative:style.equal;
          rect(a,b,2,d,mixColor(ink,style.base,e));
          text(copy.term.label,f,k,21,ink,"center",60);
          break;
        }
        case Draw.SEAL_BOX:
          g.canvas.seals.push({x:a,y:b,side:d,left:e,width:f,textWidth:k});break;
        case Draw.LINE:
          g.save();
          row=a;line=copy.lines[row];lit=e;
          if(k)g.globalAlpha=.57;
          tone=d?(state.returnIndex===3*state.index+row?state.returnCard:state.rune).glow:copy.echo?.color||c.ink;
          colors[Tint.TONE]=tone;
          colors[Tint.SOCKET]=line.rune?.glow||(state.ready?swatch.ready:swatch.idle);
          color=line.rune?.glow||(row===2?c.glow:swatch.word);
          break;
        case Draw.HIGHLIGHT:
          g.save();g.globalAlpha=f;
          panel(a,b,d,e,mixColor(tone,swatch.highlight,swatch.highlightMix),5);rect(a+d-6,b+7,3,24,tone);g.restore();break;
        case Draw.SLOT:
          g.save();
          if(k){g.globalAlpha*=e;g.translate(a,b);g.scale(f,f);g.translate(-a,-b)}
          break;
        case Draw.CUE:
          g.save();
          try{
            g.translate(a,b);g.beginPath();g.rect(d,e,f,k);g.clip();
            copy.cue.profile.paint({g,tone,inward:copy.cue.inward,progress:copy.progress});
          }finally{g.restore()}
          break;
        case Draw.RING:
          g.save();g.globalAlpha=e;g.strokeStyle=tone;g.lineWidth=f;
          g.beginPath();g.arc(a,b,d,0,Math.PI*2);g.stroke();g.restore();break;
        case Draw.DIFFERENCE:rect(a,b,d,e,colors[Tint.DIFFERENCE]);break;
        case Draw.STRUCTURED:
          g.save();g.globalAlpha*=f;
          text(places[row],a,b,16,lit?tone:swatch.label,"left");
          text(line.text,d,b,18,color,"left",e);g.restore();break;
        case Draw.SENTENCE:
          g.save();g.globalAlpha*=f;text(copy.words[row],a,b,d,color,"left",e);g.restore();break;
        default:throw Error("未知牌面指令 "+plan[j]);
      }
    }
  };
}
