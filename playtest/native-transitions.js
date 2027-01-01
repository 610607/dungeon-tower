// Additional invariants for the full fixed-step captures. A matched transaction
// alone cannot show whether the moving card survived or whether its side changed.
const assert = require("node:assert/strict");
module.exports = function checkTransitions(scene, frames) {
  if (scene === "field" || scene === "store") {
    const seat=(f,id)=>f.boxes["seat/mob:"+id];
    const drags=frames.filter((f,i)=>f.drag&&frames[i+1]?.drag!==f.drag);
    assert.equal(drags.length,2,"missing preview or return");
    const tolerance=(a,b,limit)=>a.every((v,i)=>Math.abs(v-b[i])<limit);
    const from=frames[0].seats[0],target=frames[0].seats[3];
    for (const frame of frames) {
      if(!frame.drag)continue;
      assert(frame.boxes["drag/"+frame.drag]);
      assert(!frame.boxes["seat/"+frame.drag],"dragged entity still registered on field");
    }
    if(scene==="field"){
      for(const f of drags){
        const held=f.boxes["drag/"+f.drag],dest=seat(frames[0],target);
        const center=([x,y,w,h])=>[x+w*.5,y+h*.5];
        assert(tolerance(center(held),center(dest),.65),"held card missed the intended seat");
        assert(Math.abs(held[2]-Math.round(dest[2]))<.05,"held width must match the original offsetWidth");
        const home=seat(frames[0],target),start=seat(frames[0],from);
        const dx=start[0]-home[0],dy=start[1]-home[1];
        const expected=[home[0]+dx*.23-dy*.12,home[1]+dy*.23+dx*.12,...home.slice(2)];
        assert(tolerance(seat(f,target),expected,1),"peer must yield without completing the swap");
        assert.deepEqual(f.seats,frames[0].seats,"preview changed the formation");
      }
      const restored=frames.findLast(f=>f.label==="取消归位");
      assert.deepEqual(restored.seats,frames[0].seats);
      for(const id of [from,target]){
        assert(tolerance(seat(restored,id),seat(frames[0],id),.05));
        assert(tolerance(seat(frames.at(-1),id),seat(frames[0],id===target?from:target),.05));
      }
    }else{
      assert(tolerance(drags[0].boxes["drag/"+drags[0].drag],seat(frames[0],from),.5),"deployment footprint");
      assert(Math.abs(drags[1].boxes["drag/"+drags[1].drag][2]-83.5)<.5,"warehouse footprint");
    }
  }
  if (scene === "pile") {
    const track=frames.map(f=>f.states.pileMotion);
    const changes=track.filter((phase,i)=>!i||phase!==track[i-1]);
    assert.deepEqual(changes,["closed","opening","open","closing","closed"]);
    const opening=frames.filter(f=>f.states.pileMotion==="opening");
    assert.equal(opening.length,14,"235ms at a 16ms fixed step");
    assert.equal(track.filter(p=>p==="closing").length,12,"200ms at a 16ms fixed step");
    const id=frames[0].first,slot="spread/"+id;
    for(const f of frames) {
      if (f.states.pile==="borrowed") {
        assert.deepEqual(f.focus,[id]);
        assert(!f.boxes[slot],"borrowed entity is still in the pile");
        assert(f.boxes["focus/"+id]);
      }
      if(f.states.pileMotion==="closing")
        assert(!Object.keys(f.boxes).some(k=>k.startsWith("spread/")),"closing cards intercept input");
    }
    const positions=opening.map(f=>f.boxes[slot][1]);
    assert(positions.every((y,i)=>!i||y>=positions[i-1]),"top card reversed direction during opening");
    const lastOpen=frames.findLast(f=>f.states.pile==="open");
    assert(Math.abs(lastOpen.boxes[slot][1]-334.73)<.2);
    assert.equal(frames.at(-1).first,id);
  }
  if (scene === "pair") {
    const pair = frames.filter(f => f.focus.length === 2);
    assert(pair.length);
    const initial = pair[0].focus;
    for (const f of pair) {
      assert.deepEqual(f.focus,initial,"switching the anchor moved a card");
      assert(f.foldProgress >= 0 && f.foldProgress <= 1);
    }
    const anchors = pair.filter((f,i) => !i || f.anchor !== pair[i-1].anchor);
    assert.deepEqual(anchors.map(f=>f.anchor),[0,1,0]);
    assert(anchors.slice(1).every(f=>f.foldProgress===1));
    for (const open of [true,false]) {
      const steps = pair.filter(f => f.expanded === open && f.foldProgress>0 && f.foldProgress<1);
      assert(steps.length>1,"fold skipped intermediate poses");
      for(let i=1;i<steps.length;i++) {
        assert(open?steps[i].foldProgress>steps[i-1].foldProgress:steps[i].foldProgress<steps[i-1].foldProgress);
      }
    }
  }
  if (scene === "exchange" || scene === "runes") {
    const glyph=frames.find(f=>f.drag?.startsWith("glyph:")).drag;
    for(const f of frames) {
      if(f.drag===glyph){
        assert(f.boxes["drag/"+glyph],"held rune was lost");
        assert(!f.boxes["slot/"+glyph]&&!f.boxes["tray/"+glyph],"rune is rendered twice");
      }
      if(f.states.runeMotion!=="preview")assert.deepEqual(f.previews,{});
    }
    const widths=label=>frames.filter(f=>f.label===label).map(f=>f.boxes["drag/"+glyph][2]);
    if(scene==="exchange"){
      const line=frames.filter(f=>f.label==="互换预览");
      const original=frames[0].slots;
      const peer="slot/glyph:"+original[1][1].rune;
      for(const f of line)assert.deepEqual(f.slots,original,"preview committed an exchange");
      const last=line.at(-1);
      assert(last.boxes[peer][0]<frames[0].boxes[peer][0]-25,"other rune did not make room");
      const w=widths(last.label);
      assert(Math.max(...w)>55&&Math.max(...w)<70 && w[0]<40 && w.at(-1)<40,"missing intermediate card form");
      const returning=frames.filter(f=>f.label==="双符文让位落定").map(f=>f.boxes[peer]);
      const left=Math.min(...returning.map(([x,,w])=>x+w/2));
      assert(left<43 && left>35,"displaced rune should arc outside the left edge");
      assert(returning[10][1]>300 && returning[20][1]<280,"310 ms handoff");
      assert.deepEqual(frames.at(-1).slots,original,"undo did not restore the socket contents");
    }else{
      const opening=frames.filter(f=>f.label==="fold");
      assert(Math.abs(opening[6].foldProgress-.73900364)<.00001);
      assert(!Object.keys(opening[6].boxes).some(k=>k.startsWith("slot/")));
      const reading=opening.at(-1);
      assert.equal(reading.phraseMix,1);
      const edit=frames.filter(f=>f.label==="edit");
      assert(edit.some(f=>f.phraseMix>0&&f.phraseMix<1));
      assert.equal(edit.at(-1).phraseMix,0);
      assert(edit.at(-1).boxes["slot/glyph:580"][2]>reading.boxes["slot/glyph:580"][2]);
      const out=widths("lift"),back=widths("aim");
      assert(out[0]<40&&out.at(-1)>58&&out.at(-1)<70&&back[0]>75&&back.at(-1)<40);
      assert(back.some(w=>w>40&&w<70)&&out.some(w=>w>40&&w<70),"socket transition skipped intermediate widths");
    }
  }
  if (scene === "loot") {
    const shown = frames.find(f=>f.states.loot==="shown");
    const flying = frames.filter(f=>f.states.loot==="stowing");
    assert(shown?.loot.length && flying.length);
    for(const f of flying) {
      assert.deepEqual(f.returningRewards,shown.loot,"an entity disappeared on the way to storage");
      assert.equal(f.loot.length,0);
      assert.equal(f.packs,shown.packs);
    }
    assert.equal(frames.at(-1).states.loot,"idle");
    assert.deepEqual(frames.at(-1).returningRewards,[]);
  }
};
