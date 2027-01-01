extends RefCounted
## 城务各页：把核心给的 id、数值和操作（core/src/court.rs）配上文字和图。
## 只管叫什么、画哪张图；能不能按、花多少都照核心说的。
const MISSING="—"
const ROMAN=["","I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"]
const TILES={"tree":22,"hunt":21,"report":38,"region":43,"goal":62,"expand":128,"skills":8,"team":33,"jail":12,"chain":28,"codex":5,"guide":53,"set":57}
# 不满足时按钮直接变灰；其余不能做的照样能按，按了拒绝。
const DEAD=["rounds","moved","maps"]

var loc={}
var ui={}
var play={}
var court={}
var names={}
var art={}
var crew=[]
# 已有外观的牌和能换装的牌，由牌桌给。
var looks={}
var wearers=[]
var fi=0
var cards=[]
var talents={}

func bind(txt):
    loc=txt.loc
    ui=loc.ui
    play=loc.warehouseLab.play
    court=loc.warehouseLab.courtText
    names=txt.names
    art=txt.art
    crew=txt.crew

# ---------- 数和文字 ----------
static func plain(v):
    if v is String:return v
    if v==null:return MISSING
    return str(int(v)) if v==floorf(v) else str(v)

static func places(v,n):
    return plain(float(String.num(v,n)))

static func grouped(v):
    var s=String.num(absf(v),3)
    var parts=s.split(".")
    var head=parts[0]
    var i=head.length()-3
    while i>0:
        head=head.insert(i,",")
        i-=3
    var tail=parts[1].rstrip("0") if parts.size()>1 else ""
    return ("-" if v<0 else "")+head+("."+tail if tail else "")

static func gold(v):
    if v>=1e9:return places(v/1e9,3)+"B"
    if v>=1e6:return places(v/1e6,2)+"M"
    return grouped(v)

static func compact(v):
    for step in [[1e12,"T"],[1e9,"B"],[1e6,"M"],[1e3,"K"]]:
        # 999950 写成 1M，不写 1000K
        if absf(v)>=step[0]*.99995 and absf(v)>=999.95:return places(v/step[0],1)+step[1]
    return places(v,1)

static func fill(text,args):
    var out=text if text!=null else ""
    var i=out.find("{")
    while i>=0:
        var j=out.find("}",i)
        if j<0:break
        var value=plain(args.get(out.substr(i+1,j-i-1)))
        out=out.substr(0,i)+value+out.substr(j+1)
        i=out.find("{",i+value.length())
    return out

func sheet_index(id):return art.court.find(id)
func named(id,other=""):return names.get(id,other) if id!=null else other

# ---------- 牌 ----------
func add(id,title,icon,badge="",desc="",buttons=[],extra={}):
    var card={"id":id,"name":title,"kind":"city","art":5 if icon==null else icon,"badge":plain(badge),"desc":desc,"buttons":buttons,"rarity":2}
    card.merge(extra,true)
    cards.append(card)
    return card

func unit(o,kind,badge,desc="",buttons=[],id=""):
    var item=art.items.get(o.id,-1)
    var extra={"sheet":"treasury" if item>=0 else "portraits","rarity":o.get("rar",1)}
    var look=looks.get(kind+":"+plain(o.get("uid",0)),{}).get("look") if item<0 else null
    if look!=null:extra.look=look
    return add(id if id else o.id,named(o.id,o.id),item if item>=0 else art.portraits.get(o.id),badge,desc,buttons,extra)

func act(label,action,gray=false):
    var b={"label":label,"op":action.op,"args":action.args,"confirm":action.get("confirm",false)}
    if gray and action.why in DEAD:b.disabled=true
    return b
func off(label):return {"label":label,"disabled":true}
func jump(label,to):return {"label":label,"to":to}

# ---------- 各页 ----------
func page(route,data,floor_index,dress=null):
    fi=floor_index
    cards=[]
    var root=route.get_slice("/",0)
    var titles=play.duplicate()
    titles.merge({"form":play.path,"tree":court.tree,"crew":ui.crew_title,"dress":ui.dress_title},true)
    var out={"title":titles.get(root)}
    match root:
        "court":overview(titles)
        "crew":
            for a in crew:add("actor:"+a.id,a.name,0,a.job,ui.crew_note,[],{"look":a.look})
        "dress":
            if dress!=null:fitting(dress)
        "guide":add("intro",play.guide,53,play.town,play.guideText)
        _:
            if data!=null:
                var extra=call("set_page" if root=="set" else root,data)
                if extra is Dictionary:out.merge(extra,true)
    out.cards=cards
    return out

func overview(titles):
    for id in TILES:add(id,play.rune if id=="tree" else titles[id],TILES[id],"","",[],{"kind":"link","rarity":4})

func talent(n):
    if not talents.has(n.stat+str(n.seg)):
        var title=loc.rune.get(n.stat,"")
        var seg=int(n.seg)
        if seg:title=fill(ui.rune_seg,{"name":title,"n":ROMAN[seg] if seg<ROMAN.size() else str(seg)})
        talents[n.stat+str(n.seg)]=title
    return talents[n.stat+str(n.seg)]

func tree(data):
    var label={}
    for n in data.nodes:label[n.id]=talent(n)
    for n in data.nodes:
        var ok=n.buy.can
        var note
        match n.buy.why:
            null:note=court.upgrade if n.lv else court.learn
            "max":note=court.max
            "open":note=fill(ui.rune_open_need,{"name":loc.region.get(n.region)})
            "req":note=court.need+"、".join(n.need.map(func(r):return label[r.id]+" "+plain(r.lv)+court.level))
            _:note=court.short+gold(n.short)+court.goldUnit
        var desc=fill(loc.rune_desc.get(n.stat),{"p":roundf(n.step*100),"n":n.step if n.step else 1,"k":places(1+n.sum,2),"s":roundf(n.sum*100)})
        var edge="#9088a1" if n.need.size() else "#fac26c" if n.lv else "#7ce0cd" if ok else "#afabce"
        var button=act(note,n.buy)
        if not ok:button.disabled=true
        add(n.id,label[n.id],sheet_index("icon.t."+n.stat),plain(n.lv)+" / "+plain(n.max),desc,[button],
            {"kind":"tree","branch":n.branch,"lv":n.lv,"req":n.req,"sheet":"court","cost":gold(n.buy.cost) if ok else "","edge":edge})
    return {"money":gold(data.magic)}

func goal(data):
    for i in data.rows.size():
        var r=data.rows[i]
        var a=r.args
        var args=a.duplicate()
        args.s=ceilf(a.get("rev",0))
        var text=fill(ui.get(r.key),args)
        if data.all:
            add("goal"+str(i),play.goal,62,"B"+str(fi+1),text)
            continue
        var title=named(data.boss,court.boss)
        var badge=court.revive+places(a.get("rev",0),1)+court.seconds
        var lines=["B"+str(int(data.fi)+1)+" · "+title]
        if r.key=="lm_pt":
            badge=plain(a.n)+court.points
            lines.append_array([court.still+plain(a.n)+court.pointsFree,court.allocate])
        elif r.key=="goal_aw":
            badge=plain(r.v)+" / "+plain(r.max)
            lines.append(court.awaken+plain(r.max))
        else:lines.append(court.fallen if r.key=="dk_sum_boss_dead" else text)
        add("goal"+str(i),title,sheet_index("boss."+str(data.boss)),badge,text,[{"label":court.toReport,"close":true}],
            {"sheet":"court","kind":"floorGoal","edge":"#89d5ff","front":{"badge":badge,"lines":lines}})

func face(id,at,edge,lines):return {"sheet":"court","art":sheet_index(id),"edge":edge,"at":at,"lines":lines}

func hunt(data):
    var c=data.contract
    var leader=c.leader if c else null
    var lead=loc.kind[leader] if leader else ""
    var where=loc.region[data.region]+" · "+plain(data.star+1)+"★"
    for i in data.targets.size():
        var t=data.targets[i]
        var title=loc.kind[t.id]
        var lines=[where,court.companions,court.reward+names[t.reward]+court.withChest]
        var buttons=[]
        var badge=court.chief
        match t.state:
            "open":
                var shut={"capture":court.capture,"map":court.recruit,"maps":court.noToken}.get(t.acts[0].why)
                if shut:buttons=[off(shut)]
                else:buttons=t.acts.map(func(a):return act(plain(a.args[1])+court.rounds,a,true))
            "other":buttons=[{"label":court.view+lead+court.hunt,"focus":leader}]
            "queue":
                badge=court.queued
                buttons=[act(court.pause if c.attempted else court.refund,t.acts[0])]
            "fight":
                badge=court.challenging
                buttons=[act(court.stop,t.acts[0]) if t.acts.size() else off(court.challenging)]
            _:
                badge=court.escaped if c.attempted else court.paused
                lines.append((court.freeRetry if c.attempted else court.refunded) if c.here else court.restore)
                buttons=[act(court.retry if c.attempted else court.challenge,t.acts[0],true),act(court.abandon,t.acts[1])]
        if leader!=t.id:lines.append(court.selectRounds)
        var extra=face(t.id,i*12,"#ffbd6a" if leader==t.id else ["#89b8ee","#f1c87e","#ba9bff"][i],lines)
        extra.merge({"kind":"visitor","rarity":4 if leader==t.id else i+1})
        add(t.id,title,0,badge,"",buttons,extra)
        add("loot:item:"+t.reward,names[t.reward],0,court.bountyGear,"",[{"label":court.view+title,"focus":t.id}],
            face(t.reward,i*12+6,"#c6a0fa",[court.from+title+court.exclusive,[court.cover,court.heal,court.cast][i],[court.wound,court.poison,court.frost][i]]))
    for i in 2:
        var id=["hunter","novice"][i]
        var lines=[court.ended]
        for v in c.crew if c else []:
            if v.kind==id:lines=[lead+court.follower,court.hp+compact(v.hp)+court.atk+compact(v.atk),court.depends]
        var extra=face(id,36+6*i,"#99b7c7",lines)
        extra.kind="visitor"
        add(id,loc.kind[id],0,court.companion,"",[{"label":court.collapse,"close":true}],extra)
    return {"title":court.hunt,"capacity":data.capacity}

func percent(v):return court.settling if v==null else places(100*v,1)+"%"

func tally(v,other,i,j,back):
    var head="B"+str(i+1)+" · "+(court.before if back else court.current)
    if v==null:return {"badge":court.none,"lines":[head,court.awaitVisitors]}
    var badge=court.retained+percent(v.stay)
    match j:
        1:badge=compact(roundf(v.gain))
        2:badge=loc.reaction[v.rx[0].id]+" ×"+plain(v.rx[0].n) if v.rx.size() else court.inactive
        3:badge=court.enterExit
    if j:return {"badge":badge,"lines":[],"head":head,"data":v}
    var lines=[head+"　"+plain(v.n)+court.visitors,court.retained+plain(v.held)+" / "+plain(v.n-v.here)+"　"+percent(v.stay),court.staying+plain(v.here)+court.people]
    if other and other.stay!=null and v.stay!=null:lines[2]+="　"+(court.current if back else court.before)+" "+percent(other.stay)
    var ended=[]
    var words={"dead":court.dead,"dual":court.duel,"fled":court.flee,"escaped":court.exit,"pass":court.descend,"captured":court.captured}
    for k in v.ends:
        if v.ends[k]:ended.append(words[k]+" "+plain(v.ends[k]))
    for k in range(0,ended.size(),3):lines.append("　".join(ended.slice(k,k+3)))
    return {"badge":badge,"lines":lines}

func report(data):
    var groups=[]
    for i in data.floors.size():
        var f=data.floors[i]
        var now=f.now
        var prev=f.prev
        var title=named(f.boss)
        var count=4 if now or prev else 1
        var tip=""
        if now:tip=court.recent+plain(now.n)+court.people+(court.reversible if prev else "")
        elif prev:tip=court.emptyFlip
        groups.append({"title":"B"+str(i+1)+" · "+(title if title else court.vacant),"count":count,"tip":tip})
        for j in count:
            var buttons=[]
            if prev:buttons.append({"label":court.previous,"back":court.now,"flip":true})
            if f.goals:buttons.append({"label":court.floorGoals,"goal":i})
            if buttons.is_empty():buttons=[{"label":court.collapse,"close":true}]
            var front=tally(now,prev,i,j,false)
            var key=["boss."+str(f.boss),"item.chest","icon.t.rx_echo","icon.t.syn_when"][j]
            add(["summary","gold","rx","tag"][j]+str(i),[title if title else court.guard,court.bounty,court.reaction,court.status][j],sheet_index(key),front.badge,"",buttons,
                {"kind":"report","sheet":"court","edge":["#f6bd73","#89d5ff","#b39bfb","#8ddcb2"][j],"column":j,"floor":i,"front":front,"back":tally(prev,now,i,j,true)})
    return {"title":court.report,"groups":groups,"reactions":loc.reaction,"status":loc.cond}

func region(data):
    for r in data.regions:
        var title=loc.region[r.id]
        add("map:"+r.id,title,43,play.current if r.here else play.go if r.open else play.locked,court.leaveVisitors,[] if r.here else [act(play.go,r.go)])
        if r.here:
            for c in data.camps:add("camp:"+c.id,loc.camp[c.id],33,plain(1+c.star)+"★",title,[act(court.camp,c.go)])
    var steps=[]
    if data.heat.down:steps.append(act("−",data.heat.down))
    if data.heat.up:steps.append(act("+",data.heat.up))
    add("heat",play.heat,21,plain(data.heat.v+1)+"★",court.localStars,steps)
    for i in data.tiers.size():add("tier"+str(i),loc.tier_name[i],22,play.heat,court.tierProgress,[act(court.switchTier,data.tiers[i])])
    add("raid",play.raid,15,loc.region[data.region],court.unlockNext,[act(play.raid,data.raid)])
    for t in data.tracks:
        unit({"id":t.key.get_slice(":",1)},"",court.tracking if t.on else play.track,court.oneDrop,[act(play.untrack if t.on else play.track,t.go)],t.key)

func expand(data):
    for row in [["dig",play.dig],["mob",court.mobPlaces],["item",court.itemPlaces]]:
        var a=data[row[0]]
        add(row[0],row[1],TILES.expand,play.cap if a.cost==null else a.cost,"B"+str(fi+1)+" · "+play.magic+" "+plain(floorf(data.magic)),[] if a.cost==null else [act(row[1],a)])

func skills(data):
    var slots=[]
    for i in data.slots.size():slots.append(str(i+1)+" · "+(loc.skill[data.slots[i]] if data.slots[i]!=null else play.empty))
    add("buySlot",court.slot,8,data.slots.size(),court.library,[act(play.expand,data.buy)])
    for s in data.skills:
        var buttons=[]
        for i in s["set"].size():buttons.append(act(court.slot+str(i+1),s["set"][i]))
        add("skill:"+s.id,loc.skill[s.id],8,court.equipped if s.on else court.library,"  ".join(slots),buttons)

func team(data):
    add("crew",ui.crew_title,21,"","",[],{"kind":"link"})
    for o in data.units:
        var uid=plain(o.uid)
        var buttons=[]
        if o.kind=="boss":buttons.append(jump(play.spec,"spec/"+uid))
        if o.get("awaken"):buttons.append(act(play.awaken+" "+plain(o.awaken.cost),o.awaken))
        if o.get("forms"):buttons.append(jump(play.path,"form/"+uid))
        if o.kind+":"+uid in wearers:buttons.append(jump(play.dress,"dress/"+uid))
        unit(o,o.kind,o.lv,play.souls+" "+plain(data.souls)+" · #"+uid,buttons,"unit:"+uid)

func form(data):
    for f in data.forms:
        unit(data,"mob",loc.form[data.id+"_"+f.id] if f.id!=null else ui.form_base,names[data.id],[act(play.choose,f.go)],"form:"+("null" if f.id==null else f.id))

func jail(data):
    if not data.open:
        add("learnCapture",play.jail,12,play.locked,ui.learn_capture,[jump(ui.learn_capture,"tree")])
        return
    for v in data.list:
        var buttons=[act(fill(ui.jail_release,{"g":v.ransom}),v.release)]
        buttons.append(act(fill(ui.jail_recruit,{"c":v.recruit.cost}),v.recruit) if data.recruit else jump(ui.learn_recruit,"tree"))
        if v.convert:buttons.append(act(ui.v_convert,v.convert))
        add("jail:"+plain(v.id),loc.kind[v.kind],maxi(0,art.people.find(v.kind)),v.level,loc.region[v.region]+" · "+loc.rar[v.rar],buttons,{"kind":"visitor","rarity":v.rar})

func spec(data):
    var words={"specApply":ui.spec_apply,"specCancel":ui.spec_cancel,"specUndo":ui.spec_undo,"specSwap":ui.spec_swap,"specClear":ui.spec_clear}
    unit(data,"boss",plain(data.left)+" / "+plain(data.total),play.spec,data.acts.map(func(a):return act(words[a.op],a)),"spec:"+plain(data.uid))
    for n in data.nodes:
        var buttons=[act(fill(ui.spec_add,{"n":n.cost}),n.add),act(ui.spec_sub,n.sub)]
        for p in n.picks:buttons.append(act(loc.cond.get(p.tag,p.tag),p.go))
        var req={}
        for r in n.req:req["node:"+r.id]=r.lv
        add("node:"+n.id,loc.btal.get(n.id,n.id),art.talents.get(n.id),plain(n.lv)+" / "+plain(n.max),fill(loc.btal_desc.get(n.id),{"n":n.step,"p":roundf(n.step*100)}),buttons,
            {"rarity":4 if n.lv else 0,"req":req,"depth":n.depth})

func codex(data):
    for row in [["boss",data.bosses],["mob",data.mobs],["item",data.items]]:
        for id in row[1]:unit({"id":id},"","",loc.mob_skill.get(id,loc.boss_skill.get(id,named(id))))

func chain(data):
    for id in data.reactions:add("rx:"+id,loc.reaction[id],28,play.chain,loc.reaction_desc.get(id,court.chains))

func set_page(data):
    var words=loc.warehouseLab.decks
    for r in data.list:add(r.id,loc.rune[r.id],art.talents.get(r.id),words.on if r.on else words.off,loc.rune_desc[r.id],[act(words.stop if r.on else words.start,r.go)])

func fitting(data):
    add("fitting",names[data.id],0,ui.dress_current,ui.dress_look,[{"label":ui.dress_apply,"wear":false,"confirm":false},{"label":ui.dress_reset,"wear":true,"confirm":true}],{"look":data.look,"rarity":4})
    for category in data.choices:
        for option in data.choices[category]:
            var look=data.look.duplicate()
            look[category]=option[0]
            add(category+":"+option[0],option[1],0,ui["dress_"+category],ui.dress_look,[{"label":ui.dress_try,"category":category,"value":option[0]}],
                {"look":look,"rarity":4 if data.look[category]==option[0] else 1})
