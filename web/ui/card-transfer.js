  // 卡牌只描述身份和用途。点击、快捷操作、拖放均由接收容器提交。
  const Cards = (() => {
    const traits = {
      mob:["store","fight"], boss:["store","lead"], item:["store","equip"], glyph:["store","socket"]
    };
    const lanes = {mob:"fight", boss:"lead", item:"equip"};
    const warehouse = {type:"warehouse", accepts:"store"};
    const field = (kind,fi,si) => ({type:"field",kind,fi,si,accepts:lanes[kind]});
    const socket = (gear,pos) => ({type:"socket",gear,pos,accepts:"socket"});
    function read(container) {
      if(container.type==="field") return slotOcc(container.kind,container.fi,container.si);
      if(container.type==="socket") {
        const gear=G.findGear(container.gear);
        return gear && slotAt(gear,container.pos)?.rune?.uid;
      }
    }
    function card(kind,uid,from) {
      if(!uid || !traits[kind]) return null;
      if(!from && lanes[kind]) {
        const loc=G.placeOf(kind,uid);
        if(loc) from=field(kind,loc.fi,loc.si);
      }
      return {kind,uid,traits:traits[kind],from:from||warehouse};
    }
    function occupant(src) {
      return card(src.type==="socket"?"glyph":src.kind,read(src),src);
    }
    const battlefield=c=>!!lanes[c?.kind] && c.traits.includes(lanes[c.kind]);
    function allows(c,to) {
      if(!c || !to || !c.traits.includes(to.accepts)) return false;
      if(to.type==="warehouse") return c.from.type!=="warehouse";
      if(to.type==="socket") {
        const gear=G.findGear(to.gear);
        if(!gear || !slotAt(gear,to.pos) || to.pos%3>=openN(gear)) return false;
      }
      return read(to)!==c.uid;
    }
    function apply(c,to) {
      const fail={ok:false};
      const {kind,uid,from}=c;
      if(from.type!=="warehouse" && read(from)!==uid) return fail;
      if(to.type==="field") return G.install(kind,uid,to.fi,to.si);
      if(from.type==="field") return G.uninstall(kind,uid);
      if(from.type==="socket") {
        const result=G.unsocketGlyph(from.gear,from.pos);
        if(!result.ok || to.type==="warehouse") return result;
      }
      const result=G.socketGlyph(to.gear,uid,to.pos);
      if(!result.ok && from.type==="socket") G.socketGlyph(from.gear,uid,from.pos);
      return result;
    }
    // 牌库是投影，包含已驻守的牌。以实际槽位为准把两种拖放方向归一为同一条指令。
    function plan(c,to) {
      if(!c || !to) return null;
      if(to.peer) {
        const peer=to.peer;
        if(peer.uid===c.uid || c.from.type!=="field" || !allows(peer,c.from)) return null;
        return {incoming:peer,slot:c.from,outgoing:c,reverse:true};
      }
      if(!allows(c,to)) return null;
      return {incoming:c,slot:to,outgoing:to.type==="field"?occupant(to):null,reverse:false};
    }
    const accepts=(c,to)=>!!plan(c,to);
    function commit(op) {
      if(!op) return {ok:false};
      const {incoming,slot,outgoing}=op;
      if(slot.type==="field" && (read(slot)||null)!==(outgoing?.uid||null)) return {ok:false};
      if(incoming.from.type==="warehouse" && battlefield(incoming) && G.placeOf(incoming.kind,incoming.uid)) return {ok:false};
      return apply(incoming,slot);
    }
    const move=(c,to)=>commit(plan(c,to));
    const selector="[data-socket],[data-slot],[data-stand],[data-shelf]";
    function container(el,source) {
      const node=el?.closest(selector);
      if(!node) return null;
      if(node.dataset.socket) return socket(...node.dataset.socket.split(":").map(Number));
      const slot=node.dataset.slot||node.dataset.stand;
      if(slot) {
        const [kind,fi,si]=slot.split(":");
        return field(kind,+fi,+si);
      }
      const cell=el.closest(".cell[data-uid]");
      if(source?.from.type==="field" && cell?.dataset.k===source.kind) {
        return {...warehouse,peer:card(source.kind,+cell.dataset.uid),cell};
      }
      return warehouse;
    }
    return {warehouse,field,socket,card,occupant,accepts,move,plan,commit,selector,container,battlefield};
  })();
