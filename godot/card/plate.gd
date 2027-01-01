extends RefCounted
## 一张牌各形态共用的绘制顺序。只传布局和内容索引，不保存卡名、战斗数据或交易状态。
## 每条指令含命令和六个操作数。文字取当前语言，坐标为卡面局部像素。
const Type = preload("res://card/typography.gd")
const Art = preload("res://card/art.gd")
enum Mode { TAB, SMALL, MINI, REFERENCE, FOLIO, STATION, BACK, COVER, LEAF, INSET, FOOT }
enum Op { FRAME, FIELD, TITLE, TEXT, ART, CREST, RULE, WASH, SAVE, RESTORE, ALPHA, CLIP, RECT,
    DIAMOND, SEAL, HOLE, STAT, RIM, PATTERN, ECHO, MARK, SEAL_BOX, LINE, HIGHLIGHT, SLOT, DIFFERENCE, STRUCTURED, SENTENCE, PANEL, CUE, RING }
enum TextSlot { BADGE, RANK, COUNT, TRAIT, NOTE, LEVEL, CONDITION, HP, ATTACK, DELAY, FIRST, SECOND,
    SECOND_LINE, CLOSE, DOMAIN_NAME, DOMAIN, EFFECT_NAME, EFFECT, BASE_LABEL, BASE_VALUE, NAME, TAB_VALUE, ROW_KEY, ROW_VALUE, PREVIOUS, INCOMING, ROW_PLACE, READ_HP, READ_ATK, READ_DELAY, READ_LABEL, READ_VALUE }
enum Paint { INK, DARK, DIM, HOLE_INNER, HOLE_MIDDLE, SHADOW, LIFE, GLOW, BACK_INNER, METER_BG, METER_GLINT, METER_HEALTH,
    LIT, SOCKET, SOCKET_INNER, TONE, PLUS, CLOSED, CLOSED_MIDDLE, DIFFERENCE,
    ROW_FOCUS, ROW_PREVIEW, ROW_SOURCE, ROW_RULE, ROW_LIT, ROW_SOCKET, ROW_INNER, ROW_MIDDLE, ROW_CENTER, CHEVRON, READ_RULE,
    DEFAULT_TEXT, BADGE, COUNT, LEVEL, CONDITION, STAT_HP, STAT_ATK, STAT_DELAY, READ_HP, READ_ATK, READ_DELAY,
    ACCENT, SHORT, TALL, VALUE, OLD, CHANGED, PREVIEW, INSTALLED, FIRST, SINGLE, CLOSE, DOMAIN, FROST, FIRE }
const CENTER = 0
const LEFT = 1
const RIGHT = 2

var commands := PackedFloat64Array()

func put(op: int,a:=0.0,b:=0.0,c:=0.0,d:=0.0,e:=0.0,f:=0.0):
    commands.append_array(PackedFloat64Array([op,a,b,c,d,e,f]))

# 高 16 位选择色板，低 16 位保留行号和对齐。计划只存语义，不持有具体卡牌。
# 预览、对比、已装符文共用一处优先级，避免各宿主重新解释状态。
var mode: int
var changes := 0
var single := false
var accent := Paint.ACCENT
var reading := false
var preview_row := -1

func text_paint(id: int, index: int) -> int:
    match id:
        TextSlot.BADGE: return Paint.BADGE
        TextSlot.COUNT: return Paint.COUNT
        TextSlot.LEVEL: return Paint.LEVEL
        TextSlot.CONDITION: return Paint.CONDITION
        TextSlot.HP, TextSlot.ATTACK, TextSlot.DELAY: return Paint.STAT_HP+id-TextSlot.HP
        TextSlot.READ_HP, TextSlot.READ_ATK, TextSlot.READ_DELAY: return Paint.READ_HP+id-TextSlot.READ_HP
        TextSlot.READ_LABEL: return Paint.TALL
        TextSlot.READ_VALUE: return Paint.ACCENT if index==2 else Paint.VALUE
        TextSlot.ROW_KEY: return Paint.TALL if reading else Paint.SHORT
        TextSlot.ROW_VALUE:
            if changes & (1<<index): return Paint.CHANGED
            return Paint.PREVIEW if preview_row==index else Paint.INSTALLED
        TextSlot.ROW_PLACE, TextSlot.INCOMING: return Paint.TONE
        TextSlot.PREVIOUS: return Paint.OLD
        TextSlot.BASE_LABEL, TextSlot.EFFECT_NAME: return Paint.SHORT
        TextSlot.BASE_VALUE, TextSlot.NOTE: return Paint.VALUE
        TextSlot.EFFECT:
            if changes & (1<<index): return Paint.CHANGED
            return Paint.GLOW if mode!=Mode.FOOT and index==2 else Paint.VALUE
        TextSlot.FIRST: return Paint.SINGLE if single else Paint.FIRST
        TextSlot.SECOND, TextSlot.SECOND_LINE: return Paint.ACCENT if single else accent
        TextSlot.CLOSE: return Paint.CLOSE
        TextSlot.DOMAIN_NAME: return Paint.DEFAULT_TEXT
        TextSlot.DOMAIN:
            if mode==Mode.BACK: return Paint.DEFAULT_TEXT
            return Paint.DOMAIN if index else Paint.INK
        _: return Paint.INK

func label(id: int,x: float,y: float,size: float,width:=0.0,align:=LEFT,index:=0):
    put(Op.TEXT,id,x,y,size,width,align+4*index+(text_paint(id,index)<<16))

static func compose(a: PackedFloat64Array):
    var plate = new()
    plate.build(a)
    return plate.commands

func build(a: PackedFloat64Array):
    mode = int(a[0])
    match mode:
        Mode.INSET:
            inset(a)
        Mode.FOOT:
            foot(a)
        Mode.TAB:
            put(Op.FRAME,144,a[1],1)
            put(Op.FIELD,144,a[1],a[1]-3)
            put(Op.TITLE,11,25,26,121)
            label(TextSlot.TAB_VALUE,12,54,18,116)
        Mode.SMALL:
            put(Op.FRAME,112,152,1)
            put(Op.FIELD,112,152,-1)
            put(Op.TITLE,11,21,20,92)
            label(TextSlot.RANK,11,43,14)
            if a[2]: label(TextSlot.COUNT,100,43,16,0,RIGHT)
            put(Op.ART,60,81 if a[1] else 94,50 if a[1] else 62)
            if a[1] and a[3]: label(TextSlot.TRAIT,56,126,15,0,CENTER)
            if a[4]: put(Op.RIM,112,152)
        Mode.MINI:
            var flying := a.size()>1 and a[1]>0
            var center := 0.0 if flying else 19.0
            var icon := 0.0 if flying else 20.0
            put(Op.HOLE,center,center,18,Paint.INK)
            put(Op.HOLE,center,center,16,Paint.HOLE_INNER)
            put(Op.HOLE,center,center,12,Paint.HOLE_MIDDLE)
            put(Op.ART,icon,icon,22)
        Mode.REFERENCE:
            tool_card(a)
        Mode.FOLIO:
            put(Op.FRAME,320,426,2)
            put(Op.FIELD,320,426,198,1)
            if not a[1]: put(Op.ART,199,128,120,1)
            put(Op.WASH,6,146,308,274,1)
            put(Op.TITLE,32,36,30,222)
            put(Op.RULE,320,188)
        Mode.STATION:
            var h := a[5]
            put(Op.FRAME,144,h,1)
            put(Op.FIELD,144,h,h-3)
            if not a[6]:
                var pose: PackedFloat64Array = Type.portrait(a.slice(1,6))
                put(Op.SAVE)
                if a[1] or a[2]: put(Op.CLIP,4,5,136,pose[0]-5)
                put(Op.ART,pose[2],pose[3],pose[1])
                put(Op.RESTORE)
                put(Op.WASH,4,pose[4],136,h-pose[4]-4)
                put(Op.TITLE,11,25,26,121)
                label(TextSlot.BADGE,30 if a[7] else 25,54,18,45,CENTER)
            put(Op.CREST,144,1)
            if not a[2] and a[3]:
                put(Op.SAVE)
                put(Op.CLIP,8,0,128,h-36)
                put(Op.ALPHA,1)
                put(Op.PANEL,9,138,126,20,Paint.METER_BG,4)
                put(Op.PANEL,12,141,120,8,Paint.METER_HEALTH,2)
                put(Op.RECT,14,141,116,2,Paint.METER_GLINT)
                put(Op.PANEL,12,152,120,3,Paint.GLOW,1)
                put(Op.RESTORE)
        Mode.BACK:
            reverse_face(a)
        Mode.LEAF:
            leaf(a)
        Mode.COVER:
            cover(a)

func tool_card(a: PackedFloat64Array):
    var scene := a[1]>0
    var action := int(a[2])
    var rows := int(a[7])
    var footer := a[6]>0 or rows>0
    put(Op.FRAME,144,195,1)
    put(Op.FIELD,144,195,150 if footer else 192,1)
    if action==1:
        put(Op.RECT,67,80,10,50,Paint.INK)
        put(Op.RECT,47,100,50,10,Paint.INK)
    elif action:
        put(Op.DIAMOND,72,105,15,Paint.INK)
        for p in [Vector2i(72,73),Vector2i(72,137),Vector2i(40,105),Vector2i(104,105)]:
            put(Op.DIAMOND,p.x,p.y,8,Paint.INK)
            if action==2: put(Op.DIAMOND,p.x,p.y,4,Paint.DARK)
        if action==3: put(Op.DIAMOND,72,105,10,Paint.DARK)
    elif not scene and a[3]:
        var pose=Type.tool_art(rows,footer,a[4]>0)
        put(Op.ART,pose.x,pose.y,pose.z,1)
    if footer and not scene: put(Op.RULE,144,150)
    var title=Type.TOOL_TITLE
    var badge=Type.TOOL_BADGE
    put(Op.TITLE,title.x,title.y,title.z,title.w)
    if a[5]:label(TextSlot.RANK,badge.x,badge.y,badge.z,badge.w)
    if a[6]:
        label(TextSlot.NOTE,13,169,16,118)
    elif rows:
        var slots: PackedFloat64Array = Art.preset(a.slice(8,8+rows))
        var k := 8+rows
        for j in rows:
            var dx := slots[3*j+1]
            for i in int(a[8+j]):
                put(Op.RECT,15+dx*i,slots[3*j],dx-4,slots[3*j+2],Paint.INK if a[k] else Paint.DIM)
                k+=1

func reverse_face(a: PackedFloat64Array):
    var big := a[1]>0
    var x := a[2]*0.5
    var y := a[3]*0.5
    if big and a[4]:
        put(Op.CREST,a[2],2)
        label(TextSlot.NAME,x,y-106,27,0,CENTER)
        label(TextSlot.DOMAIN_NAME,x,y-56,20,0,CENTER)
        for i in int(a[4]): label(TextSlot.DOMAIN,x,y+i*32,19,0,CENTER,i)
        return
    put(Op.PATTERN,a[2],a[3],18,14,16,2)
    put(Op.DIAMOND,x,y,128 if big else 42,Paint.INK)
    put(Op.DIAMOND,x,y,124 if big else 40,Paint.BACK_INNER)
    put(Op.SEAL,x,y,74 if big else 26)
    for s in [-1,1]:
        put(Op.DIAMOND,x,y+s*(146 if big else 50),8 if big else 2,Paint.INK)
    for s in [-1,1]:
        for i in 7:
            put(Op.RECT,x+s*(i+1)*(5 if big else 2),y+(i-2)*(4 if big else 2),5 if big else 2,14 if big else 5,Paint.INK)
    put(Op.DIAMOND,x,y,12 if big else 5,Paint.GLOW)

# 展开量、页数、槽位、封面高、单位、头像、过渡底图、只读、受伤比例、
# 伤情标题、效果数、键值行数、第一句字数、第二句能否分两行、领域行数。
func cover(a: PackedFloat64Array):
    var t := a[1]
    single = a[3]>0 and not a[2]
    if a.size()>16: changes = int(a[16])
    if a.size()>17: accent = int(a[17])
    var tuck := t if a[2] else 0.0
    var pose: PackedFloat64Array = Type.cover(a.slice(1,6))
    var edge := pose[1] if single else 218.0
    put(Op.SAVE)
    put(Op.FIELD,320,a[4],pose[1])
    if not a[7]:
        put(Op.ART,pose[2],pose[3],pose[4])
        put(Op.ALPHA,pose[0])
        put(Op.RULE,320,edge,1)
    put(Op.RESTORE)
    put(Op.CREST,320,2)
    put(Op.SAVE)
    put(Op.ALPHA,pose[0])
    label(TextSlot.RANK,32,72,18)
    if a[5]: label(TextSlot.LEVEL,77,72,17)
    if a[9]>=0 and not a[7]:
        put(Op.RECT,96,edge-4,200,10,Paint.SHADOW)
        put(Op.RECT,98,edge-2,196*clampf(a[9],0,1),6,Paint.LIFE)
        if a[10]: label(TextSlot.CONDITION,32,101,15,78)
    put(Op.RESTORE)
    if not a[7]: put(Op.TITLE,pose[5],pose[6],pose[7],158)
    if a[8]: return
    if not a[5]:
        label(TextSlot.TRAIT,32,257,18,258)
        for i in int(a[11]):
            label(TextSlot.EFFECT_NAME,32,295+45*i,16,0,LEFT,i)
            label(TextSlot.EFFECT,91,295+45*i,20,201,LEFT,i)
        return
    if a[6] and pose[0]>0 and (not single or t<0.2):
        put(Op.SAVE)
        put(Op.ALPHA,1-t*5 if single else pose[0])
        for i in 3:
            var x := float([28,136,226][i])
            put(Op.STAT,i,x,257)
            label(TextSlot.HP+i,x+29,257,21,[74,55,48][i])
        put(Op.RESTORE)
    if a[7]: return
    if a[12]>=0:
        for i in int(a[12]):
            label(TextSlot.BASE_LABEL,30,300+43*i,16,67,LEFT,i)
            label(TextSlot.BASE_VALUE,102,300+43*i,19,187,LEFT,i)
        return
    var words: PackedFloat64Array = Type.summary(PackedFloat64Array([t if single else tuck,float(single),a[13],a[15],a[4],a[6]]))
    label(TextSlot.FIRST,words[0],words[1],words[2],words[3])
    if not single and words[7] and a[14]:
        for i in 2: label(TextSlot.SECOND_LINE,words[4],words[5]+i*29,words[2],words[6],LEFT,i)
    else:
        label(TextSlot.SECOND,words[4],words[5],words[2],words[6])
    if single: return
    for i in int(a[15]): label(TextSlot.DOMAIN,30,365+25*i,17,260,LEFT,i)
    if tuck>0.78:
        put(Op.SAVE)
        put(Op.ALPHA,(tuck-0.78)/0.22)
        label(TextSlot.CLOSE,268,23,15,0,RIGHT)
        for j in 5:
            for d in [-1,1]: put(Op.RECT,282+d*j*2,18+j*2,3,2,Paint.INK)
        put(Op.RESTORE)

# 单页共用一套字宽、贴图落点和命中框。前九项与 Type.phrase 相同。
# 之后是流动进度、行距模式、比较标记拍、回声亮度、预览、归还、点亮、回声槽与可镶嵌标记。
# 最后三项按行编码，位 0 为已解锁，位 1 为对比差异。
func leaf(a: PackedFloat64Array):
    var layout: PackedFloat64Array = Type.phrase(a.slice(1,10))
    var p := a[10]
    var fine := a[11]>0
    var level := a[13]
    var structured := clampf(p*1.65,0,1)
    var natural := clampf((p-0.38)/0.62,0,1)
    if level>0: put(Op.ECHO,12,15,3,110,level)
    if a[1]:
        var settle := (1-a[12]/8)**2
        put(Op.MARK,79,30,80,0.56-0.42*settle,45,70+roundf(5*settle))
    for i in 3:
        var k := i*8
        var y := float(65+(i-1)*38 if fine else 70+(i-1)*41)
        var returning := i==a[15]
        var preview := returning or i==a[14]
        var lit := preview or i==a[16]
        var changing := i==a[17]
        var opened := (int(a[19+i])&1)!=0
        var change := (int(a[19+i])&2)!=0
        var hole := 0 if not opened else (3 if returning else (2 if not a[i+7] and not lit else 1))
        put(Op.SEAL_BOX,layout[k+2],layout[k+3],layout[k+4],layout[k+5],layout[k+6],layout[k+7])
        put(Op.LINE,i,y,float(preview),float(lit),float(changing),float(a[18]>0 and not opened))
        if lit or changing: put(Op.HIGHLIGHT,18,y-19,284,38,1 if lit else level)
        socket(y,hole,p,lit,changing,level,a.size()>22 and a[22]>0)
        if change: put(Op.DIFFERENCE,14+a[1],y-9,3,18)
        if preview:
            label(TextSlot.ROW_PLACE,68,y,16,0,LEFT,i)
            label(TextSlot.PREVIOUS,110,y-9,13,180,LEFT,i)
            label(TextSlot.INCOMING,110,y+8,18,182,LEFT,i)
        else:
            var offset := roundf(6*level*level) if changing else 0.0
            put(Op.STRUCTURED,68,y,110-18*structured+offset,184+18*structured-offset,1-structured)
            if natural>0:
                put(Op.SENTENCE,layout[k]+10*(1-natural),layout[k+1]+(y-layout[k+1])*(1-natural)*0.36,
                    a[6],layout[k+7],natural)
        put(Op.RESTORE)

# 缩放、内容和回声只影响一个槽。消散可以换画师，不能越过槽位裁切框。
func socket(y: float, kind: int, p: float, lit: bool, changing: bool, level: float, custom: bool):
    var x := 43.0
    put(Op.SLOT,x,y,kind,maxf(0,1-2*p),1-0.3*p,float(p>0))
    if kind==0:
        put(Op.DIAMOND,x,y,6,Paint.CLOSED)
        put(Op.DIAMOND,x,y,3,Paint.CLOSED_MIDDLE)
    else:
        put(Op.HOLE,x,y,15,Paint.LIT if lit else Paint.SOCKET)
        put(Op.HOLE,x,y,13,Paint.SOCKET_INNER)
        if kind==3:
            put(Op.RECT,x-6,y,12,2,Paint.TONE)
            put(Op.RECT,x+4,y-6,2,7,Paint.TONE)
            for q in 5:
                for signum in [-1,1]:
                    put(Op.RECT,x-7+q,y+q*signum,2,2,Paint.TONE)
        elif kind==2:
            put(Op.RECT,x-5,y-1,11,2,Paint.PLUS)
            put(Op.RECT,x-1,y-5,2,10,Paint.PLUS)
        if changing:
            if custom:
                if level>0: put(Op.CUE,x,y,-23,-21,46,42)
            else:
                put(Op.RING,x,y,16+5*(1-level),level,2)
    put(Op.RESTORE)

# 阅读、放大检查与小窗预览。位 0 表示开放，位 1 表示已有符文。
func inset(a: PackedFloat64Array):
    var tall := a[1]>0
    reading = tall
    preview_row = int(a[5])
    if a.size()>11: changes = int(a[11])
    var gap := a[3] if tall else (38.0 if a[2] else 41.0)
    var center := a[4]/2 if tall else (65.0 if a[2] else 70.0)
    for i in 3:
        var y := center+(i-1)*gap
        var preview := i==a[5]
        var lit := preview or i==a[6]
        var source := i==a[7]
        if lit or source:
            put(Op.PANEL,17,y-(36 if tall else 19),286,72 if tall else 38,
                Paint.ROW_SOURCE if source else (Paint.ROW_PREVIEW if preview else Paint.ROW_FOCUS),6)
        elif i:
            put(Op.RECT,28,y-gap/2,264,1,Paint.ROW_RULE)
        var flags := int(a[8+i])
        if flags&1:
            put(Op.HOLE,43,y,14,Paint.ROW_SOCKET if not lit else Paint.ROW_LIT)
            put(Op.HOLE,43,y,12,Paint.ROW_INNER)
            put(Op.HOLE,43,y,8,Paint.ROW_MIDDLE)
            put(Op.HOLE,43,y,6,Paint.ROW_CENTER)
            if not (flags&2):
                put(Op.RECT,40,y,8,2,Paint.INK)
                put(Op.RECT,43,y-3,2,8,Paint.INK)
        else:
            put(Op.DIAMOND,42,y,5,Paint.INK)
        label(TextSlot.ROW_KEY,69 if tall else 66,y-16 if tall else y,19 if tall else 15,0,LEFT,i)
        label(TextSlot.ROW_VALUE,69 if tall else 111,y+13 if tall else y,24 if tall else 16,226 if tall else 180,LEFT,i)

func foot(a: PackedFloat64Array):
    reading = a[6]>0
    if a.size()>11: changes = int(a[11])
    var h := a[1]
    var t := a[2]
    if a[5] and a[6] and t<1.0/1.8:
        put(Op.SAVE)
        put(Op.ALPHA,maxf(0,1-t*1.8))
        if a[9]:
            label(TextSlot.READ_HP,90,267,23,138,CENTER)
            label(TextSlot.READ_ATK,225,267,23,0,CENTER)
            label(TextSlot.READ_DELAY,160,305,22,0,CENTER)
        for i in int(a[10]):
            var base_y := 360+i*99
            put(Op.RECT,32,base_y-25,256,1,Paint.READ_RULE)
            put(Op.DIAMOND,42,base_y,4,Paint.INK)
            label(TextSlot.READ_LABEL,61,base_y,20,0,LEFT,i)
            label(TextSlot.READ_VALUE,37,base_y+40,25,246,LEFT,i)
        put(Op.RESTORE)
    if a[3]:
        put(Op.SAVE)
        put(Op.ALPHA,maxf(0,1-t*8))
        var y := h-(42 if a[4] else 31)
        for d in [-1,1]:
            put(Op.RECT,160+d*81-52,y,104,2,Paint.CHEVRON)
            put(Op.DIAMOND,160+d*29,y,3,Paint.INK)
        for j in 6:
            for d in [-1,1]: put(Op.RECT,158+d*(11-2*j),y+(j-2)*(2-4*t),4,3,Paint.INK)
        put(Op.RESTORE)
    elif not a[5]:
        if a[6]:
            for i in int(a[7]):
                label(TextSlot.ROW_KEY,42,322+109*i,20,0,LEFT,i)
                label(TextSlot.EFFECT,42,364+109*i,24,238,LEFT,i)
        if not a[8]:
            for j in 4:
                for d in [-1,1]: put(Op.RECT,158+d*(8-2*j),h-23+j*2,4,3,Paint.INK)
