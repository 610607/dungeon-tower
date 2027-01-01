extends RefCounted
## 牌面、来客和预设的文字：核心给 id、写法和数（core/src/terms.rs），这里照 locales/zh.json 拼。
const Court=preload("res://table/court_words.gd")

var loc={}
var names={}
var line={}
var brief={}
var rail={}
var bench={}
# 每种部下、道具自带的那句，开局拼一次。
var bases={}

func bind(txt):
    loc=txt.loc
    names=txt.names
    line=loc.line
    brief=loc.brief
    rail=loc.warehouseLab.rail
    bench=loc.cardLab
    bases={}
    for id in txt.defs:bases[id]=summary(id,txt.defs[id])

static func put(text,args):return Court.fill(text,args)

func title(id):
    for table in [loc.warehouseLab.tagNames,names,loc.ev,loc.tag,loc.cond]:
        if table.get(id):return table[id]
    return id

# ---------- 词条 ----------
func aim(id,n,full=false):
    return put((loc.aim if full else loc.aim_brief).get(id,line.empty),{"foe":line.foe_adv,"n":n})

## owner 是镶在谁身上：mob、item，或 glyph（符文自己，不知道会镶给谁）。
func term(t,owner,full=false):
    var pos=int(t.pos)%3
    match t.form:
        "none":
            if pos!=2:return line.empty
            return line[{"mob":"when_none_mob","item":"when_none_item"}.get(owner,"when_pulse")]
        "aim":return aim(t.id,t.n)
        _:
            var n=Court.plain(t.n)+("×" if t.x else "")
            if t.form=="rare":return put(line.get("rare_"+t.id,t.id),{"n":n})
            var text=line[t.form] if full and line.has(t.form) else brief[t.form]
            return put(text,{"ev":(loc.when_ev if pos==2 else loc.ev).get(t.id),"tag":names.get(t.id),"elem":loc.tag.get(t.get("elem")),"n":n})

func detail(r):
    if r.has("effects"):r.effects=r.effects.map(func(t):return term(t,"glyph"))
    for page in r.get("pages",[]):
        for t in page:
            t.text=term(t,r.kind)
            t.phrase=term(t,r.kind,true)
    return r

# ---------- 自带的那句 ----------
func deed(o):
    if o.get("tag"):return put(brief.do_tag,{"tag":names[o.tag],"n":o.get("n",1)})
    if o.get("hit"):
        # 没写倍率的不留空格
        var text=loc.fx.hit if o.has("n") else loc.fx.hit.replace("{n} ","")
        return put(text,{"tag":loc.tag[o.hit],"n":o.get("n")})
    if o.get("if"):return put(loc.fx["if"],{"cond":title(o["if"])})+" · ".join(o.then.map(deed))
    if o.get("emit"):return put(brief.do_event,{"ev":loc.ev[o.emit]})
    if o.get("stun"):return put(loc.fx.stun,{"n":o.stun})
    if o.get("base_x"):return put(loc.fx.base_x,{"n":o.base_x})
    if o.get("eat"):return put(brief.eat,{"n":o.n,"tag":names[o.eat]})
    if o.get("raise"):return put(loc.fx["raise"],{"n":o["raise"]})
    if o.get("sac"):return put(loc.fx.sac,{"n":o.sac})
    return ""

## 时机、目标、效果三段。
func parts(id,d):
    var every=put(bench.every,{"n":d.every})
    var say=d.get("say")
    var ops=say["do"] if say else d.fx if d.get("fx") else []
    var first=ops[0].get("n") if ops.size() else null
    var hand=loc.warehouseLab
    match id:
        "snow_wolf":return [bench.onAttack,bench.attacked,put(bench.iceStack,{"n":first})]
        "fox":return [bench.onAttack,bench.burning,put(bench.burnStack,{"n":first})]
        "brazier":return [every,bench.floorAll,bench.fireHit]
        "skeleton":return [hand.down,hand.killer,put(hand.blade,{"n":first})]
        "spikes":return [every,bench.floorAll,put(hand.blade,{"n":first})]
    var when=every
    var who=bench.floorAll
    if say:
        var at="at_"+say.at+("_self" if say.get("self") else "")
        when=loc.say.get(at,loc.ev.get(say.at,every)).trim_suffix("，")
        if say.get("who")=="self":who=hand.fallenMob if ops.any(func(o):return o.get("raise")) else hand.self
        else:who=loc.say.get("who_"+str(say.get("who")),bench.floorAll)
        if say.get("if"):who+=" · "+title(say["if"])
    var deeds=ops.map(deed).filter(func(s):return s!="")
    return [when,who," · ".join(deeds) if deeds.size() else "—"]

## 牌面上的两行：什么时候对谁，做什么。
func summary(id,d):
    var p=parts(id,d)
    var first=put(rail.sentence,{"when":p[0],"who":p[1].trim_prefix("对")})
    var second=p[2]
    match id:
        "snow_wolf":first=rail.wolfAttack
        "fox":
            first=rail.foxAttack
            second=put(rail.again,{"value":second})
        "ghoul","altar":first=put(rail.eventPart,{"when":p[0]})
        "skeleton","spikes":second=put(rail.damage,{"value":second})
    var who=p[1].split(" · ")
    if who.size()==2:
        first=put(rail.hitWhen,{"condition":who[1]}) if d.kind=="mob" else put(rail.eventPart,{"when":p[0]})+who[1]+"，"
    return [first,put(rail.resultPart,{"value":second.trim_suffix("。")})]

func cards(model):
    for k in model.cards:
        var r=model.cards[k]
        r.name=names.get(r.id,r.id)
        if bases.has(r.id):r.base=bases[r.id]
    return model

# ---------- 战场 ----------
func live(v):
    v.region=loc.region[v.region]
    var words=loc.warehouseLab.encounter
    for r in v.visitors:
        var nick=loc.adv_names[int(r.nick)%loc.adv_names.size()] if r.nick!=null else ""
        r.name=nick if nick else loc.kind[r.id]
        r.persona=loc.persona.get(r.persona,"—")
        var does=r.does.map(func(id):return names.get(id,loc.ev.get(id))).filter(func(s):return s)
        r.ability=" · ".join(does) if does.size() else "—"
        r.badge=words.prisoner if r.captive else words.marked if v.watch==r.uid else Court.plain(r.level)
    return v

# ---------- 搜索和预设 ----------
func find(text,index):
    var q=text.strip_edges().to_lower()
    var out={}
    for k in index:
        var row=index[k]
        var words=[names.get(row.id,""),row.id]
        words.append_array(row.terms.map(title))
        words.append_array(row.labels)
        if words.any(func(s):return q in str(s).to_lower()):out[k]=true
    return out

## 存阵容时起的名字：一层一个，存整塔时最后再加一个总的。
func plan_names(floors,count,whole):
    var out=[]
    for i in floors:
        count+=1
        out.append("B"+str(i+1)+" "+loc.warehouseLab.work.plan+" "+str(count))
    if whole:out.append(rail.scopeTower+" "+str(count+1))
    return out
