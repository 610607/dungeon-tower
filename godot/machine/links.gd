extends RefCounted
## 从事实记录里读出谁影响了谁。格式见 docs/facts.md。
## 一句话发动：发动者连到受影响的牌；它是被别的事引出来的，先从那件事发生的牌连到发动者。
const TAGS={"burn":"fire","ice":"ice","poison":"poison","fear":"dark","laden":"gold","oil":"oil","hurt":"blade"}
const TINT={"fire":Color("#ff8a3a"),"ice":Color("#7fd8ff"),"poison":Color("#6fdc6a"),"dark":Color("#b584ff"),"gold":Color("#ffd35a"),"oil":Color("#c98f4a"),"blade":Color("#ffe2c0")}
const ACTS={"mob_atk":true,"boss_atk":true,"v_atk":true}
const MOST=18

static func who(w):
    if w==null:return ""
    if w.has("vid"):return "visitor:"+str(int(w.vid))
    if w.has("item"):return "item:"+str(int(w.item))
    if w.has("uid"):return ("boss:" if w.get("boss",false) else "mob:")+str(int(w.uid))
    return ""

static func read(rows,boss):
    var by={}
    var owner={}
    var depth={}
    var speaker={}
    var found={}
    for r in rows:
        by[r.seq]=r
        var up=r.get("by",-1)
        var own=owner.get(up,-1)
        if r.type=="say":
            own=r.seq
            speaker[own]=who(r.get("from")) if r.has("from") else boss if r.via=="skill" else ""
            var before=owner.get(up,-1)
            depth[own]=mini(6,depth.get(before,-1)+1) if before!=-1 else 0
        owner[r.seq]=own
        var a=speaker.get(own,"")
        var b=""
        var ink_=""
        var n=0.0
        var act=""
        match r.type:
            "tag":
                if r.how!="gain":continue
                b=who(r.who)
                ink_=TAGS.get(r.tag,"blade")
            "react":
                b=who(r.who)
                act=r.rid
                n=r.get("n",0.0)
            "hit":
                b="visitor:"+str(int(r.vid)) if r.has("vid") else who(r.get("to"))
                ink_=r.get("elem","blade")
                n=r.get("n",0.0)
            "mob_atk","boss_atk":
                a=("mob:" if r.type=="mob_atk" else "boss:")+str(int(r.uid))
                b="visitor:"+str(int(r.vid)) if r.has("vid") else ""
                ink_="blade"
            "v_atk":
                a="visitor:"+str(int(r.vid))
                b=("boss:" if r.get("boss",false) else "mob:")+str(int(r.uid)) if r.has("uid") else ""
                ink_="blade"
                n=r.get("n",0.0)
            _:continue
        if b=="":continue
        var id=str(own)+a+">"+b
        if not found.has(id):found[id]={"a":a,"b":b,"ink":ink_,"n":0.0,"acts":{},"hop":depth.get(own,0),"from":"","hit":ACTS.has(r.type)}
        var q=found[id]
        if r.type=="hit" or q.ink=="":q.ink=ink_
        # 反应的伤害已经含在 react 的 n 里
        q.n+=n
        if act!="":q.acts[act]=q.acts.get(act,0.0)+n
        if own!=-1 and by.has(by[own].get("by",-1)):
            var cause=by[by[own].by]
            var origin=who(cause.get("who"))
            if origin!=a:q.from=origin
    var list=found.values()
    list.sort_custom(func(p,q):return score(p)>score(q))
    list=list.slice(0,MOST)
    list.sort_custom(func(p,q):return p.hop<q.hop)
    return list

static func score(q):
    return q.acts.size()*4+(3 if q.from!="" else 0)+(2 if q.hit else 0)+(1 if q.n>0 else 0)

static func tint(id):return TINT.get(id,TINT.blade)
