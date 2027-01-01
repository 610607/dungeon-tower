extends SceneTree
const Plate = preload("res://card/plate.gd")
const Layout = preload("res://card/layout.gd")
const Court = preload("res://card/court.gd")
const Type = preload("res://card/typography.gd")
const Rune = preload("res://card/rune.gd")
const InputTable = preload("res://card/input.gd")
const Paper = preload("res://paper.gd")

class ReleaseClock extends "res://table/flow.gd":
    var commits=0
    func finish(_position):
        commits+=1
        states.input="idle"
        send("runeMotion","commit")

var failures := 0
func check(value: bool,label: String):
    if not value:
        failures += 1
        push_error(label)

func check_folio():
    var folio=preload("res://table/folio.gd")
    var report=preload("res://table/report.gd")
    check(folio.blend(.25,"tree")==.25 and folio.blend(.75,"tree")==.75,"天赋牌全程连续交叠")
    var talents=preload("res://table/talents.gd").new()
    var cards=[]
    for spec in [["a",{}],["b",{}],["c",{"a":1}],["d",{"b":1,"c":1}],["e",{"c":1}]]:
        cards.append({"branch":"legion","id":spec[0],"req":spec[1]})
    check(talents.tiers(cards,"legion")==[["a"],["c","b"],["d","e"]],"独根靠近子代且兄弟稳定排序")
    var plan=Court.tree([380,1,1,2])
    check(plan[7]==145.5 and is_equal_approx(plan[8],18+2*(80.0*195/144+30)),"降服左侧锚点")
    check(folio.blend(.45)==0 and is_equal_approx(folio.blend(.5),.5) and folio.blend(.55)==1,"小牌和详情混合范围")
    check(folio.choices(Vector2(320,426),2)[1].position.x==160,"双操作热区对齐中线")
    check(report.coins(1234567)=="1,234,567","战报赏金千分位")
    var a=report.tags({"burn":2.3,"fear":.01,"hurt":4.0})
    check(a==["hurt","burn"],"状态按层数降序并忽略低于 0.1 的层数")
    check(report.union(a,["burn","ice"])==["hurt","burn","ice"],"翻面保留同一状态顺序")

func check_pixels():
    var px=preload("res://table/pixel_type.gd")
    px.link()
    for density in [1.0,1.25,1.5,2.0,3.0]:
        for size in range(8,31):
            var line=px.fit("宝箱怪",size,density)
            check(line.size%12==0 or line.size%10==0 or line.size%8==0,"字号是点阵的整数倍")
            check(line.size<=size*density*px.MARGIN+.01 or line.size==8,"不比要的字号大")
            check(line.rise%line.dot==0 and line.squeeze==1,"基线落在字点上")
    check(px.fit("宝箱怪",14,1).size==12 and px.fit("宝箱怪",14,2).size==24,"常用字号取 12 点阵")
    check(px.fit("祭坛",15,2).size==24,"牌名不用放大的 10 点阵")
    check(px.fit("62",8,2).size==16,"小字不缩到 7 像素以下")
    check(px.fit("宝箱怪",12,1,30).size==10,"放不下先换小一号")
    check(px.fit("诅咒火把",8,1,26).text=="诅咒火","名字截短，不压窄")
    var number=px.fit("1234567",8,1,20)
    check(number.text=="1234567" and number.squeeze<1,"数值不截短")
    check(px.width("宝箱",12,2)==24,"字宽按逻辑像素算")

func check_bounty():
    var board=preload("res://table/bounty.gd").new()
    var b={"tab":"hunt","dirty":false,"live":{"crew":[],"full":false}}
    board.set_team(0,3)
    board.set_team(0,2)
    check(board.current==2 and board.planned==3,"连战进度")
    board.action("stop")
    board.set_team(0,1)
    check(board.stopping and board.current==2 and board.planned==2,"打完本场")
    board.action("retry")
    check(not board.stopping and board.current==1 and board.planned==1,"重挑战一场")
    board.award(b,"knight")
    board.award(b,"knight")
    check(board.won[0]==2 and b.dirty,"连续奖励累计")
    for i in 10:board.step(b,.016)
    check(board.shine(0)>.99 and board.shine(1)==0,"专属奖励在 168 毫秒附近最亮")
    for i in 21:board.step(b,.016)
    check(board.award_time==0 and board.shine(0)==0,"奖励退场后停止重绘")
    board.clear_motion()
    check(board.won[0]==2 and board.leader==0,"同档重入不清空队伍")
    board.reset()
    check(board.leader==-1 and board.won.is_empty() and board.report=="","换档不保留场次和奖励")
    board.elapsed=.016
    board.delta=.016
    var origin=Vector4(190,140,96.9,0)
    var target=Vector4(64.6,140,96.9,1)
    board.sample(6,origin,0,.84,false)
    for i in 5:
        check(board.sample(6,target,.092,.84,false)==origin,"随从不得提前露出")
        board.step(b,.016)
    check(board.sample(6,target,.092,.84,false).x<190,"随从按 92 毫秒延迟移出")

func check_encounters():
    var guests=preload("res://table/encounters.gd").new()
    check(guests.measure(0,8)==0 and guests.limit>150,"来客超出行宽从第一张开始")
    check(guests.limit==167 and guests.remaining(0,8)==3,"八人行尾预留阴影并显示三张")
    check(guests.remaining(-50,8)==2 and guests.remaining(-167,8)==0,"按未露出牌心的人数刷新角标")
    check(Type.tool_art(0,false,false)==Vector3(74,121,104),"战斗功能牌构图")
    guests.offset=200
    check(guests.measure(0,8)==-guests.limit,"末端偏移受行宽约束")
    check(guests.measure(1,8)==0,"换层回到行首")
    guests.offset=77
    check(guests.measure(1,1)>90 and guests.offset==0,"人数减少后收回多余偏移并居中")
    var a={"key":"visitor:1","hp":13}
    var other={"key":"visitor:2","hp":8}
    var b={"live":{"visitors":[a,a,other]},"model":{"cards":{}},"focus":[a.key],"pile":[a.key]}
    guests.browsing=true
    guests.sync(b)
    check(b.pile==[a.key,other.key],"来客不重复摊开")
    b.live.visitors=[other]
    guests.sync(b)
    check(b.model.cards[a.key].expired and b.pile==[other.key],"离场的焦点保留快照，不移交操作")
    check(not a.has("expired"),"离场标记不污染原投影")
    b.model.cards={}
    guests.sync(b)
    check(b.model.cards[a.key].hp==13,"刷新后仍可归还离场焦点")
    b.focus.clear()
    guests.sync(b)
    check(not b.model.cards.has(a.key),"归还后移除旧角色")
    guests.reset()
    check(guests.keys.is_empty() and not guests.browsing,"读档清除来客状态")

func check_hand_tools():
    var b=preload("res://table/table.gd").new()
    b.model={"cards":{"a":{"location":"bag"},"b":{"location":"bag"},"c":{"location":"bag"},"d":{"location":"field"}}}
    b.txt={"t":{"deck":"deck"}}
    var entries=[{"name":"test","entries":["a","b"]}]
    b.size=Vector2(390,844)
    b.dock=806
    b.drag="d"
    b.tab="store"
    b.flow.states={"dock":"low","input":"idle"}
    check(is_equal_approx(b.hand_drop.top(b),800.9218),"空手落区保持到提交")
    check(b.hand_drop.locate(b,Vector2(195,800),{}).is_empty(),"落区上方仍是仓库")
    check(b.hand_drop.locate(b,Vector2(195,801),{}).get("kind")=="tail","落区优先于仓库")
    b.focus=["a"]
    b.model.cards.a.uid=10
    for k in ["x","y"]:
        b.model.cards[k]={"kind":"glyph","location":"socket","socketHost":10}
    b.model.cards.z={"kind":"glyph","location":"bag"}
    var group=["x","y","z"]
    check(b.stack_front("x",group)=="z" and group==["x","y","z"],"借用顶牌不改变成员顺序")
    check(b.stack_front("x",["x","y"])=="","已装成员不能重复显示")
    check(b.organizer.valid(b,group) and not b.organizer.valid(b,[group[0],{"entries":group}]),"已装手牌引用不可重复")
    check(not b.hand_drop.floating(b),"详情提牌不触发手牌落区")
    b.focus.clear()
    b.drag=""
    var member={"kind":"member","key":"a","right":true}
    check(b.hand_drop.insert(b,entries,"c",member),"成员后插入")
    check(entries[0].entries==["a","c","b"],"顺序与指向一致")
    check(b.organizer.valid(b,entries),"组堆身份有效")
    check(not b.organizer.valid(b,entries+["a"]),"拒绝重复使用")
    check(not b.organizer.valid(b,["a","d"]),"拒绝已上阵实体")
    check(not b.organizer.valid(b,["b","lost"]),"拒绝失效实体")
    for i in 36:b.organizer.remember([i],[i+1])
    check(b.organizer.history.size()==32 and b.organizer.history.front()[0]==[4],"单次理牌保留最近 32 次改动")
    b.organizer.reset()
    check(b.organizer.history.is_empty(),"离开理牌清空历史")
    b.flow.rules={"tableFlight":{"idle":{"commit":"landing","cancel":"returning"},
        "landing":{"settle":"idle","interrupt":"idle"},"returning":{"settle":"idle","interrupt":"idle"}}}
    b.actors={"a":{"role":"grid"},"d":{"role":"seat","goal":Rect2(1,2,3,4)}}
    b.stock=[["a","b"]]
    b.flights.start(b,"a",true,-1)
    b.flights.start(b,"d",true,1)
    for i in 16:b.flights.step(b,.016)
    check(b.flights.states.size()==2 and b.flights.offset("a",82)>0 and b.flights.offset("d",44)<0,"换上两张牌分别沿相反的弧线落位")
    b.flights.step(b,.016)
    check(b.flights.states=={"d":"landing"},"第十七拍只结束入堆牌")
    for i in 3:b.flights.step(b,.016)
    check(b.flights.states.is_empty(),"第二十拍归还战位")
    check(b.actors.d.box==b.actors.d.goal and not b.actors.d.moving,"归位后不能残留弹簧位移")
    b.flights.start(b,"a",false)
    b.flights.start(b,"d",true)
    b.drag="d"
    b.flights.step(b,.016)
    b.drag=""
    check(b.flights.states=={"a":"returning"},"提起其中一张不打断另一张归位")
    for i in 12:b.flights.step(b,.016)
    check(b.flights.states.is_empty(),"第十三拍结束普通入堆")
    var image=Image.create(2,96,false,Image.FORMAT_RGBA8)
    image.fill(Color.WHITE)
    image.set_pixel(1,47,Color.TRANSPARENT)
    b.fade_shoulders(image)
    check(image.get_pixel(1,47).a==0,"透明像素不补底")
    for top in [0,48]:
        check(image.get_pixel(0,top+31).a==1,"肩部以上保持原色")
        check(image.get_pixel(0,top+47).a<.04,"肩部末行透出背景")
        for y in range(top+32,top+48):
            check(image.get_pixel(0,y).a<=image.get_pixel(0,y-1).a,"肩部渐隐单调")
    var shelf=b.stock_cache
    shelf.dim(true,.07)
    var partial=shelf.dim_amount
    check(partial>0 and partial<1,"仓库正在压暗")
    shelf.dim(false,0)
    check(is_equal_approx(partial,shelf.dim_amount),"合堆打断压暗时不跳色")
    shelf.dim(false,.18)
    check(shelf.dim_amount==0 and shelf.material==null,"仓库恢复原色")
    shelf.dim(true,.18)
    shelf.dim(true,.09,true)
    var opacity=shelf.read_amount
    check(opacity>0 and opacity<1 and shelf.dim_amount==1,"借牌读详情不重复压暗")
    shelf.dim(true,0,false)
    check(is_equal_approx(opacity,shelf.read_amount),"点空白回原堆时透明度连续")
    shelf.dim(true,.18,false)
    check(shelf.read_amount==0 and shelf.dim_amount==1,"回原堆保留牌堆亮度")
    shelf.reset_dim()
    check(shelf.read_amount==0 and shelf.dim_amount==0 and not shelf.material,"换档清空两种压暗")
    check(b.rune_color({"glow":0x0066ff,"rarity":4})==Color("#0066ff"),"低位颜色不丢前导零，符文颜色与品质无关")
    check(b.rune_color({})==b.GOLD,"无元素时使用默认色")
    var card=preload("res://table/tile.gd").new()
    card.ink=b
    card.role="drag"
    card.held=true
    card.tracking_seat=true
    b.press={"zone":"seat"}
    check(card.station_face(),"在战位间提牌时头像和读条共用战场排版")
    card.tracking_seat=false
    check(not card.station_face(),"提到仓库收起战场读条")
    card.box=Rect2(48,360,24,24)
    card.goal=Rect2(79,273,30,30)
    card.return_glyph(true)
    card.step_return(.155)
    check(card.box.get_center().distance_to(Vector2(45,330))<.01,"回填弧线中点从左绕开")
    card.step_return(.155)
    check(card.rune_return==null and card.box==card.goal and not card.moving,"原槽 310 毫秒交还")
    card.return_glyph(false)
    card.step_return(.32)
    check(card.rune_return!=null,"回托盘时间更长")
    card.step_return(.06)
    check(card.rune_return==null and card.box==card.goal,"回托盘落定")
    var phone=Vector2(390,844)
    check(is_equal_approx(b.grip.width_for(phone),89.7),"窄屏托盘牌宽")
    check(b.grip.pin(phone,0,195)==1 and b.grip.pin(phone,310,195)==5,"归还保留卷动位置")
    check(b.grip.tray(Vector2(1200,900)).size.x==720,"横屏托盘最大宽度")
    b.host={"failed":false}
    b.dirty=false
    b.live={"visitors":[{"key":"visitor:1"}]}
    b.guests.keys=["visitor:1"]
    b.refresh.resources=[[],[]]
    b.flow.states.loot="idle"
    b.focus=[]
    b.press={}
    b.pile=[]
    check(b.refresh.stable(b),"普通战斗刷新复用仓库命中框")
    b.guests.keys=["visitor:2"]
    check(not b.refresh.stable(b),"相同数量替换来客重排")
    b.guests.keys=["visitor:1"]
    b.focus=["a"]
    check(not b.refresh.stable(b),"焦点状态重新计算详情")
    b.actors={"a":card}
    b.expanded=true
    b.echo.pulse(b,4,{"glow":0x0066ff},.275)
    check(b.echo.level==1 and b.echo.pos==4,"落点余辉记录位置")
    b.echo.step(b,.2)
    check(is_equal_approx(b.echo.age,.05),"卡顿最多跳两个采样")
    for i in 9:b.echo.step(b,.025)
    check(b.echo.key=="" and b.echo.level==0,"冰痕余辉按时清除")
    b.echo.pulse(b,0,{},.6)
    b.focus=["b"]
    b.echo.step(b,.016)
    check(b.echo.key=="","换牌不能继承余辉")
    card.free()
    mount_test_nodes(b)
    check_partition(b)
    var members=["a","b","c","d","e"]
    var rows={"a":{"rarity":0},"b":{"rarity":1},"c":{"rarity":2},"d":{"edge":"#ffffff"},"e":{"rarity":4}}
    var edges=b.trim.undercards("b",members,rows)
    check(edges==[Color(b.RARE[0]),Color(b.RARE[2]),Color.WHITE],"顶牌不重复，后三张沿用各自牌边")
    check(b.trim.undercards("a",["a","missing","e"],rows)==[Color(b.RARE[4])],"移走成员后不残留旧牌边")
    check(b.trim.undercards("b",["b"],rows).is_empty(),"单牌没有叠层")
    var glyph={"kind":"glyph","id":"a","effect":"ice","glow":0xff1234,"light":"#86e6ff"}
    check(b.sky.tone_color(glyph,Color.RED)==Color("#86e6ff"),"模板光色优先于品质色")
    glyph.erase("light")
    check(b.sky.tone_color(glyph,Color.RED)==Color("#ff1234"),"新符文使用效果光色")
    glyph.effect="burn"
    check(b.sky.tone_color(glyph,Color.RED)==Color("#ff7630"),"燃烧保留火光")
    var cloth=b.stock_cache.felt(Rect2(0,239,390,504),Vector2(390,844))
    check(cloth==b.stock_cache.felt(Rect2(0,79,390,664),Vector2(390,844)),"战场收起时复用桌布材质")
    check(cloth.get_shader_parameter("shelf")==Vector4(390,664,79,844),"桌布跟随战场高度更新坐标")
    b.free()

func check_partition(b):
    var base=Control.new()
    var combat=Control.new()
    b.layers={"base":base,"combat":combat,"visitors":Control.new()}
    b.field_cache.surface.add_child(b.layers.visitors)
    b.field_cache.surface.add_child(base)
    b.field_cache.surface.add_child(combat)
    var seats=[]
    for i in 5:
        var seat=preload("res://table/tile.gd").new()
        seat.role="seat"
        base.add_child(seat)
        seats.append(seat)
    for boundary in [5,3,1,2,0,5]:
        for i in seats.size():
            seats[i].kick=.1 if i==boundary else 0
        b.refresh.partition(b)
        check(base.get_children()==seats.slice(0,boundary),"缓存前段不改变顺序")
        check(combat.get_children()==seats.slice(boundary),"动态段包含受击者及后续遮挡牌")
        check(b.backdrop.visible==(boundary<5),"无战斗动作时旁路底图缓存")
        check(base.get_parent()==(b.backdrop.surface if boundary<5 else b.field_cache.surface),"前后层交接")
    seats[2].heal=.4
    seats[1].flash=.1
    b.refresh.partition(b)
    check(combat.get_children()==seats.slice(1),"闪光与治疗并行")
    seats[1].flash=0
    b.refresh.partition(b)
    check(combat.get_children()==seats.slice(2),"治疗保留独立余量")

    var view={"tab":"store","collapsed":false,"actors":{"present":seats[0],"other":seats[1]}}
    seats[1].role="grid"
    var flights=preload("res://table/flights.gd").new()
    flights.states={"present":"returning","other":"returning","unknown":"returning"}
    check(flights.stock_keys(view)==["other","unknown"],"只跳过当前可见战位")
    view.collapsed=true
    check(flights.stock_keys(view)==flights.states.keys(),"折叠后仍要刷新仓库")
    view.collapsed=false
    view.tab="merge"
    check(flights.stock_keys(view)==flights.states.keys(),"切页保留原有飞行判定")

func check_chest():
    var chest=preload("res://table/chest.gd")
    var plan=chest.geometry(Vector2(390,844),194,2,true)
    var left=plan.cards[0]
    var right=plan.cards[1]
    check(is_equal_approx(left[0].size.x,126),"两张战利品沿用扇形牌宽")
    check(is_equal_approx(left[0].get_center().x+right[0].get_center().x,390),"奖励沿战场中线展开")
    check(left[1]==-right[1] and left[1]<0,"两张牌倾角对称")
    check(plan.nav>left[0].end.y and plan.nav+38<844,"收下按钮避开奖励")
    for view in [Vector2(340,530),Vector2(390,844),Vector2(1024,768)]:
        for count in [0,1,2,3,4,8]:
            var tray=chest.geometry(view,minf(194,view.y*.25),count,true)
            check(tray.nav+38<=view.y and tray.cards.size()==count,"短屏和纯资源奖励")
            for card in tray.cards:
                check(card[0].position.x>=0 and card[0].end.x<=view.x and card[0].end.y<tray.nav,"战利品没有越界")
    var begin=chest.pose(.08,.08,.52,.25,false)
    var edge=chest.pose(.625,.08,.52,.25,false)
    var end=chest.pose(1,.08,.52,.25,false)
    check(begin[0]==Vector2.ONE and begin[4]==0 and not begin[5],"起点跟随宝箱")
    check(edge[5] and is_equal_approx(edge[2].x,.015),"最窄处切换正面")
    check(end[0]==Vector2.ZERO and end[2]==Vector2.ONE and is_equal_approx(end[6],1),"落定恢复缩放与亮度")

func check_single_pages():
    var clock=preload("res://table/fold_clock.gd").new()
    var b={"focus":["a"],"actors":{},"expanded":false,"dirty":false}
    for n in 5:clock.tick(b,.016)
    b.expanded=true
    for n in 7:clock.tick(b,.016)
    check(absf(clock.progress-.73900364)<.00001,"单牌第七拍与原版同相")
    b.expanded=false
    clock.tick(b,.016)
    check(clock.progress>.5 and clock.progress<1,"反向时保留当前位置")
    for n in 50:clock.tick(b,.016)
    check(clock.progress==0 and clock.speed==0,"收起后弹簧停止")
    var sheet=preload("res://table/pair_fold.gd").new()
    sheet.advance([[0]],1,.98,.016,false)
    check(not sheet.ready,"封面已打开但纸页未落定时不响应")
    for n in 100:sheet.advance([[0]],1,1,.016,false)
    check(sheet.ready and sheet.cover==262,"单词条折页落定后才允许交互")

func check_pair_pages():
    var fold=preload("res://table/pair_fold.gd").new()
    var rows=[[0],[1],[2]]
    fold.advance(rows,3,.01,.016,true)
    check(fold.icon==0 and fold.cover>440,"交接前仅显示底边")
    fold.advance(rows,3,.06,.016,true)
    check(fold.icon>0 and fold.icon<1,"底边与符文交接")
    fold.advance(rows,3,.583,.016,true)
    check(fold.icon==1 and fold.poses[2][6]==0 and fold.cover>220,"第三页仍受遮挡，不提前出字")
    var sheet=fold.sheet(0)
    var old=sheet.leaf.y
    fold.advance([[2],[0],[1]],3,.48,.016,false)
    check(sheet==fold.sheet(0) and absf(sheet.leaf.y-old)<25,"换基准和反向收起保留惯性")
    for frame in 150:fold.advance(rows,3,1,.016,true)
    check(not fold.changing and fold.cover==74 and fold.poses[2][6]==16,"落定后停止刷新，词条完整显示")
    for i in 3:check(absf(fold.poses[i][0]-150-150*i)<.02,"折页中心与行号一致")

func check_comparison():
    var duo=preload("res://table/comparison.gd").new()
    var b={"focus":["a","b"],"actors":{},"expanded":false,"dirty":false,"size":Vector2(390,844),"Layout":Layout}
    duo.count=3
    for frame in 30:
        duo.step(b,.016)
    duo.layout(b)
    var home=duo.columns[0]
    check(absf(home.position.y-226.98)<.05 and absf(home.size.y-251.14)<.05,"双牌预留折页高度")
    check(absf(duo.columns[1].position.x-home.end.x-8)<.01,"双列间距")
    b.expanded=true
    duo.step(b,.016)
    duo.layout(b)
    check(absf(duo.columns[0].size.y-260.67)<.05,"折页首拍只推进一次弹簧")
    b.focus[1]="c"
    duo.step(b,.016)
    check(duo.entering.a.time==duo.ARRIVE and duo.entering.c.time==.016 and not duo.entering.has("b"),"仅新候选入场")
    for i in 45:duo.step(b,.016)
    duo.layout(b)
    check(duo.columns[0].position==home.position and absf(duo.columns[0].size.y-304.95)<.05,"基准和展开不推移标题")
    b.focus=["a"]
    duo.step(b,.016)
    check(duo.entering.is_empty() and duo.speed==0 and duo.progress==0,"退出对比清理运动")
    var strip=preload("res://table/candidate_strip.gd")
    check(strip.opening_scroll(Vector2(390,844),41,43,false)==690,"查看前两行来源滚动")
    check(strip.opening_scroll(Vector2(390,844),44,43,true)==1064,"对比前无选中横排滚动")
    for n in [2,8,40]:
        for selection in [[0],[0,1],[1,n-1] if n>2 else [1]]:
            var rail=strip.geometry(b.size,n,selection)
            check(rail.left.back()+rail.limit>=11.99,"候选末张可见")
            for i in selection:
                if i>0:check(is_equal_approx(rail.left[i-1]-rail.left[i],rail.width*1.05),"选中牌留出整张宽度")

func check_stack_cover():
    var trim=preload("res://table/trim.gd")
    for width in [112,144]:
        for w in [22,44,57,89.7,104,134]:
            var extent=Vector2(w,w*152/112)
            var h=roundi(width*extent.y/w)
            var scale=extent/Vector2(width,h)
            var inset=trim.stack_inset(extent,width,h)
            # Worst corner of the inner opening must be under the next
            # plate's solid silhouette, even when the entire pile tilts.
            for layer in range(1,4):
                for x in [inset,width-inset]:
                    for y in [inset,h-inset]:
                        var corner=(Vector2(x,y)*scale-extent*.5).rotated(.022*layer)
                        var local=(corner+Vector2(2,-3)).rotated(-.022*(layer-1))+extent*.5
                        check(Rect2(Vector2.ZERO,extent).grow(-6*scale.x).has_point(local),"叠牌内沿露出")
    check(trim.stack_inset(Vector2.ZERO,112,152)==0,"无尺寸时保留完整外框")

func check_rune_flight():
    var actor=preload("res://table/tile.gd").new()
    var b={"press":{"zone":"slot"},"origin":Vector2(100,180),
        "grip":{"grab":Vector2(.5,.5),"icon":0.0}}
    actor.ink=b
    actor.goal=Rect2(140,215,62,84)
    actor.held=true
    actor.role="drag"
    var x=0.0
    var widths={}
    for kind in ["ice","burn","fear","poison","default"]:
        actor.row={"effect":kind}
        var flight=preload("res://table/rune_flight.gd").new(b,actor)
        actor.rune_flight=flight
        b.grip.icon=0.0
        for j in 4:flight.step(actor,.016)
        if not x:x=flight.center.x
        check(is_equal_approx(x,flight.center.x),"符文节奏不改变抓点位移")
        widths[kind]=flight.width
        check(flight.blend>0 and flight.blend<1,"离槽时图标和牌面连续混合")
    check(widths.ice<widths.poison and widths.poison<widths.default and widths.default<widths.fear and widths.fear<widths.burn,"四种符文离槽节奏和默认节奏")
    actor.held=false
    actor.role="slot"
    actor.goal=Rect2(111,200,30,30)
    for j in 12:actor.rune_flight.step(actor,.016)
    check(actor.rune_flight!=null,"交接前保留飞行主体")
    actor.rune_flight.step(actor,.016)
    check(actor.rune_flight==null and actor.box==actor.goal and not actor.moving,"归槽完成后交还唯一实例")
    actor.free()

func _initialize():
    check_rune_flight()
    check_stack_cover()
    check_single_pages()
    check_pair_pages()
    check_comparison()
    check_chest()
    var notice=preload("res://table/notice.gd").new()
    notice.step(44,.016,30)
    check(notice.phase=="idle","读档不重播旧连锁")
    notice.step(45,.016,30)
    check(notice.phase=="enter","新增计数进入提示")
    notice.step(46,.2,30)
    check(notice.phase=="hold" and notice.alpha==1,"连续触发不能重新淡入")
    notice.step(46,4.5,30)
    check(notice.phase=="exit","长提示按字数淡出")
    notice.step(47,1,30)
    check(notice.phase=="idle","冷却期间不排队")
    notice.step(47,60,30)
    check(notice.phase=="idle","过冷却不回放")
    notice.step(48,.1,30)
    check(notice.phase=="enter","再次新增才触发")
    check_hand_tools()
    check_stock_layout()
    check_city_return()
    check_folio()
    check_pixels()
    check_bounty()
    check_encounters()
    var lift=preload("res://table/dock_motion.gd").new()
    lift.step(true,.016)
    check(lift.pose==Vector2.ZERO,"抬牌首拍保留原位")
    for i in 3:lift.step(true,.016)
    check(absf(lift.pose.x*62.59-34.54)<.1,"抬牌沿用原版曲线")
    var interrupted=lift.pose
    lift.step(false,.016)
    check(lift.pose==interrupted,"中途反向不跳位")
    for i in 19:lift.step(false,.016)
    check(lift.pose==Vector2.ZERO,"手牌和工具栏同时回到静止状态")
    for paused_frames in [0,1,12]:
        var flow=ReleaseClock.new()
        flow.states={"input":"held","runeMotion":"held","selection":"idle","loot":"idle"}
        flow.rules={"runeMotion":{"held":{"commit":"landing"}}}
        flow.release(Vector2.ZERO)
        for i in paused_frames:flow.update(0.0)
        check(flow.commits==0,"停表时不提前提交松手")
        flow.update(.016)
        check(flow.commits==1 and is_equal_approx(flow.rune_time,.416),"松手提交和落定共用首拍")
        for i in 25:flow.update(.016)
        check(flow.rune_time>0 and flow.commits==1,"最后一拍前保持落定")
        flow.update(.016)
        check(flow.rune_time==0 and flow.commits==1,"落定结束只提交一次")
    for pair in [
        [[],[]], [[-1,-1],[0,0]], [[1,2,3],[1,1,1]],
        [[4,0,1,2,3],[0,1,1,1,1]], [[2,-1,0,1],[0,0,1,1]], [[2,1,0],[0,0,1]]
    ]:
        check(Layout.retain_order(PackedFloat64Array(pair[0]))==PackedFloat64Array(pair[1]),"仓库最少移位")
    var card_plan = Plate.compose(PackedFloat64Array([Plate.Mode.STATION,1,1,0,1,195,0,0]))
    check(card_plan.size()%7==0 and card_plan[0]==Plate.Op.FRAME and card_plan[-7]==Plate.Op.CREST,"冒险者底图层序")
    var leaf = PackedFloat64Array([Plate.Mode.LEAF,0,0,80,110,142,22,0,30,0,0,0,8,0,0,-1,-1,-1,1,1,0,3])
    for phase in [0.0,0.38,0.39,1.0]:
        leaf[10]=phase
        var stream=Plate.compose(leaf)
        var counts={}
        for j in range(0,stream.size(),7):
            var id=int(stream[j])
            counts[id]=counts.get(id,0)+1
            if id==Plate.Op.SLOT:
                check(stream[j+1]==43 and stream[j+4]==maxf(0,1-2*phase),"槽位缩放与消隐")
        check(counts[Plate.Op.SEAL_BOX]==3 and counts[Plate.Op.RESTORE]==6,"三槽绘制与命中数量")
        check(counts[Plate.Op.TEXT]==3 and counts[Plate.Op.STRUCTURED]==2,"预览互斥")
        check(counts.get(Plate.Op.SENTENCE,0)==(2 if phase>0.38 else 0),"描述显现阈值")
    leaf[15]=2
    leaf[17]=2
    leaf[13]=0.8
    leaf.append(1)
    var returning=Plate.compose(leaf)
    var arrow=0
    var cue=0
    for j in range(0,returning.size(),7):
        if returning[j]==Plate.Op.RECT and returning[j+5]==Plate.Paint.TONE: arrow+=1
        if returning[j]==Plate.Op.CUE:
            cue+=1
            check(returning.slice(j+1,j+7)==PackedFloat64Array([43,111,-23,-21,46,42]),"归还消散不能越槽")
    check(arrow==12 and cue==1,"归还箭头和消散各一次")
    var inset=Plate.compose(PackedFloat64Array([Plate.Mode.INSET,1,0,76,248,0,-1,0,3,1,0]))
    check(inset[0]==Plate.Op.PANEL and inset[5]==Plate.Paint.ROW_SOURCE and inset[2]==12,"阅读原槽优先于预览")
    check(Plate.compose(PackedFloat64Array([Plate.Mode.FOOT,448,0,0,0,0,0,0,1])).is_empty(),"禁用翻面不画箭头")
    var preview=Plate.compose(PackedFloat64Array([Plate.Mode.INSET,1,0,76,248,0,-1,0,3,1,0,2]))
    var paints=[]
    for j in range(0,preview.size(),7):
        if preview[j]==Plate.Op.TEXT and preview[j+1]==Plate.TextSlot.ROW_VALUE:
            paints.append(int(preview[j+6])>>16)
    check(paints==[Plate.Paint.PREVIEW,Plate.Paint.CHANGED,Plate.Paint.INSTALLED],"预览、对比与已装词条色板")
    var contract= Court.folio(PackedFloat64Array([Court.Folio.CONTRACT,5,3]))
    check(contract[3]==27.4 and contract.slice(7)==PackedFloat64Array([60,95,0,160,95,110,260,95,210]),"悬赏三选一")
    check(Court.folio(PackedFloat64Array([Court.Folio.STANDARD,0,2])).slice(7)==PackedFloat64Array([88,130,0,232,130,0]),"城务双操作")
    check(Court.folio(PackedFloat64Array([Court.Folio.TALENT,3,0]))[3]==29,"天赋行距")
    var art=preload("res://card/art.gd")
    check(art.field(PackedFloat64Array([144,-1,1])).size()-art.field(PackedFloat64Array([144,-1,0])).size()==56*4,"符文环")
    check(art.region(PackedFloat64Array([144,195,320,240,4,5,297,1]))==PackedFloat64Array([463,240,177,240]),"地区牌裁切")
    check(art.shoulder(PackedFloat64Array([36]))[0]==0,"小头像不淡出")
    check(art.preset(PackedFloat64Array([3,3,3])).size()==9,"整塔预设")
    var transport=preload("res://card/transport.gd")
    var shape=PackedFloat64Array([-1,0,0,0,0,0,1,0,0,0,220,0.5,0,0,0,144,0,-1,0,0,0,0,0,0])
    var seated=transport.project(shape,1,1,100,200,144)
    check(seated[14]==220 and seated[15]==220,"战场牌高度")
    shape[3]=1
    shape[9]=1
    var icon=transport.project(shape,1,1,100,200,144)
    check(icon[14]==144 and icon[15]==144,"入槽时名签重复收缩")
    shape[17]=0.5
    shape[18]=92
    shape[19]=60
    shape[20]=48
    shape[21]=180
    shape[22]=180
    shape[23]=80
    shape[12]=157.5
    shape[13]=-1
    var arc=transport.project(shape,1,1,100,200,144)
    check(arc.slice(6,10)==PackedFloat64Array([104,120,64,-21]),"退回弧线与互换错位")
    shape[13]=1
    check(transport.project(shape,1,1,100,200,144)[9]==21,"互换对向让位")
    var rim = preload("res://card/rim.gd")
    check(rim.reveal(0.018,true)==PackedFloat64Array([0,0,0]),"底边边界")
    check(rim.reveal(0.5,true)==PackedFloat64Array([1,1,0]),"飞行中槽位提前开放")
    check(rim.reveal(0.94,false)==PackedFloat64Array([2,1,0]),"未落稳的折页接受了输入")
    check(rim.reveal(0.94,true)==PackedFloat64Array([2,1,1]),"到位后未交接")
    var stamps=rim.marks(PackedFloat64Array([0xffc247,-1,0,-1,0,0,-2,-1,0x81d8ff]))
    check(stamps.size()==16*8 and stamps[0]==-12 and stamps[16]==-3 and stamps[48]==6,"底边三槽位置")
    var times = preload("res://card/timeline.gd").sample(PackedFloat64Array([114,100,50,0,105,16,9,120,32,0]))
    check(times==PackedFloat64Array([14,16,0]),"动画时钟未正确处理偏移、终点或起点")
    var tween=preload("res://card/timeline.gd")
    var track=PackedFloat64Array([125, 0,200,0,50,1,0,0,1,1, 2,3, 0,0,0,1,1,0,0, 0.25,0,0,1,1,3,6, 1,0,0,1,1,6,0])
    check(tween.project(track)==PackedFloat64Array([125,4,4]),"延迟与多段插值")
    track[0]=20
    check(tween.project(track)==PackedFloat64Array([20,0,0]),"入场前提前移动")
    check(tween.curve_at(PackedFloat64Array([0.2,1.25,0.4,1]),0,0.7)>1,"弹性超程被截断")
    var station=Layout.station(PackedFloat64Array([195,1,1,1]))
    check(station==PackedFloat64Array([166,166,157,132,10,132,24,132,126]),"状态图标弹起遮住读条")
    var travel=Type.travel(PackedFloat64Array([1,448,195,0,1,1]))
    check(travel[0]==448 and travel[2]==41 and travel[4]==48 and travel[8]==30,"详情落点")
    check(Layout.status_cell(PackedFloat64Array([6,5,1,1]))==PackedFloat64Array([110,136,17]),"战场状态行")
    check(Layout.yield_pose(PackedFloat64Array([0,-100]))==PackedFloat64Array([12,-23,-0.055]),"纵向让位")
    check(Layout.menu(PackedFloat64Array([100,120,200,220,390,640,70,120,48,140,50]))==PackedFloat64Array([118,135,90,63,80,229]),"上下分栏")
    check(Layout.status(PackedFloat64Array([100,50,180,160,90,80,390,844]))==PackedFloat64Array([1,190,87]),"状态牌避让")
    var policy = InputTable.new()
    policy.register(1,PackedFloat64Array([1,-2,0,3,0,0]))
    check(policy.choose(1,3,1)==0,"短路求值")
    check(policy.choose(1,3,3)==-3,"缺少条件")
    check(policy.choose(1,7,0)==2,"默认分支")
    policy.bind_table("tap",[["!pages","anchor"],["expanded title","collapse"],["expanded","read"],["*","expand"]])
    check(policy.decide("tap",{"pages":false})=="anchor","优先行直接命中")
    check(policy.decide("tap",{"pages":true,"expanded":true,"title":false})=="read","正文不收起")
    check(policy.decide("tap",{"pages":true,"expanded":false})=="expand","缺省展开")
    var strip=Layout.candidates(Vector2(390,844),40)
    check(strip[0]==320 and strip[1]==58 and absf(strip[0]-strip[2]*39+strip[3]-12)<.01,"候选左右边界")
    for count in [1,2,7,27]:
        var s = Layout.spread(PackedFloat64Array([390,660,100,130,count,0,0,844]))
        check(s.size()==9+count*3 and s[9]==4,"堆顶失去首位")
        if count>1:
            check(s[12]>s[9],"展开反序")
        if count==27:
            check(s[8]==1,"长堆不能滚动")
    for primary in [-1,0,1,2]:
        var b = Court.bounty(PackedFloat64Array([360,primary,0,2]))
        check(b.size()==50,"悬赏槽数量")
        if primary>=0:
            check(b[2+primary*12]==0.5 and b[42]==1 and b[48]==1,"主牌或队员丢失")
        else:
            check(b[42]==0 and b[48]==0,"未接取就露出队员")
    for slot in 3:
        var pos := 72.0+(slot-1)*9
        var index = Layout.hit(PackedFloat64Array([pos,194,pos-72,195,1,0,0,0,0,0,0,0,390,144]))
        check(index[0]==slot,"底沿槽位命中")
    var fold = Layout.fold(PackedFloat64Array([3,0,1,2,0,1]))
    check(fold[5]==450 and fold[7]==150 and fold[9]==300,"折页对齐丢失原下标")
    var phrase = Type.phrase(PackedFloat64Array([0,0,80,110,142,22,0,30,0]))
    check(phrase[1]==50 and phrase[9]==50 and phrase[17]==90 and phrase[15]==80,"自然语言排版")
    for i in 4:
        for side in [true,false]:
            for j in 25:
                var points = Rune.particles(i,side,j/24.0)
                check(points.size()==(60 if i==0 or i==2 else 30),"元素粒子数量")
                for k in range(0,points.size(),5):
                    check(points[k]>=-24 and points[k+1]>=-24 and points[k]+points[k+2]<=24 and points[k+1]+points[k+3]<=24,"粒子越出图集")
    var flight = Rune.flight(PackedFloat64Array([1,0,1,1,448,41,0,0,352,43,0,34,0]))
    check(flight[0]==43 and flight[1]==352 and flight[2]==34,"符文落点")
    var one=Paper.resize(PackedFloat64Array([0.016,1,1,1,2,3,1]))
    var batch=Paper.tracks(PackedFloat64Array([0.016,1,1,1,2,3,1,2,3]))
    check(batch.slice(0,2)==one and batch.slice(2,4)==one,"批量求解不一致")
    print("native-layout failures: ",failures)
    quit(int(failures>0))


func mount_test_nodes(b):
    # _ready never runs in this isolated unit test. Own its unmounted controls here.
    for cache in [b.stock_cache,b.field_cache,b.backdrop]:b.add_child(cache);cache.add_child(cache.surface)
    b.field_cache.surface.add_child(b.bars)
    check(not b.bars.visible and b.bars.mouse_filter==Control.MOUSE_FILTER_IGNORE,"战位计量层默认隐藏且不接收输入")
    b.add_child(b.search)

func check_stock_layout():
    var b=preload("res://table/table.gd").new()
    b.size=Vector2(390,844)
    mount_test_nodes(b)
    b.body=Rect2(0,239,390,96)
    b.layer=Control.new()
    b.add_child(b.layer)
    b.layer.position=b.body.position
    b.layer.size=b.body.size
    b.model={"cards":{"a":{},"b":{},"c":{},"d":{}}}
    b.stock=[["a","b"],["c"],["d"]]
    var arrange=func():
        b.hits=[{"id":"field"}]
        b.used={"seat":true}
        b.groups.clear()
        b.stock_layout.arrange(b)
        return b.stock_layout.reused
    check(not arrange.call(),"首次浏览需要建立仓库命中区")
    var hits=b.hits.duplicate(true)
    var first=b.actors.a
    b.press={"zone":"seat"}
    b.drag="seat"
    check(arrange.call() and b.hits==hits and b.actors.a==first,"提起战位保留所有命中区的顺序和实体")
    check(b.used.size()==4 and b.groups.a==["a","b"],"复用恢复牌堆和实体归属")
    first.goal.position.x+=8
    check(not arrange.call() and first.goal==hits[1].rect,"让位必须还原目标")
    b.scroll=10
    check(not arrange.call() and b.hits[1].rect.position.y==hits[1].rect.position.y-10,"滚动重新计算命中区")
    b.stock.reverse()
    b.generation+=1
    check(not arrange.call() and b.hits[1].card=="d","重排后命中新牌序")
    b.focus=["d"]
    check(not arrange.call() and not b.used.has("d"),"聚焦时排除原位")
    b.focus.clear()
    check(not arrange.call() and b.used.has("d"),"原位重新归还")
    b.stock_layout.force=true
    check(not arrange.call(),"强制重排不复用")
    b.free()


func check_city_return():
    var b=preload("res://table/table.gd").new()
    mount_test_nodes(b)
    for id in ["stock","air"]:
        var node=b.Layer.new()
        b.add_child(node)
        node.clip_contents=true
        b.layers[id]=node
    var knight=b.Tile.new()
    b.actors["city:knight"]=knight
    b.court.returning="city:knight"
    b.layers.stock.add_child(knight)
    for extent in [Vector2(390,844),Vector2(1024,600)]:
        b.view=Rect2(Vector2.ZERO,extent)
        b.layers.air.hide()
        b.layers.air.commands.append(["previous"])
        b.court.restore(b)
        check(knight.get_parent()==b.layers.air and b.layers.air.visible,"初次归位接管同一张悬赏牌")
        check(b.layers.air.get_rect()==b.view and knight.clip==b.view,"城务归位裁切必须按当前桌面初始化")
        check(b.layers.air.commands.is_empty(),"不能重放前次提牌留下的命令")
        knight.reparent(b.layers.stock,false)
    b.free()
