extends RefCounted
## 像素字只用整数倍字号，一个字点正好落在整数个屏幕像素上。
## 调用处给想要的字号（逻辑像素），这里按屏幕密度换成最接近的 8、10、12 点阵乘整数倍。
const GRIDS=[12,10,8]
# 点阵字从字框顶到基线的点数。
const RISE={12:10,10:8,8:6}
static var FONTS={12:preload("res://fonts/px12.res"),10:preload("res://fonts/px10.res"),8:preload("res://fonts/px8.res")}
const MARGIN=1.04

static func link():
    FONTS[8].fallbacks=[FONTS[10],FONTS[12]]
    FONTS[10].fallbacks=[FONTS[12]]

# 先用 12 点阵，笔画最全，小两成也比 10 点阵放大好认。小字才用 10 和 8 点阵，避免大屏幕上出现放大的粗糙小字。
static func choices(px:float,density:float):
    var target=px*density
    var list=[]
    for grid in GRIDS:
        var times=floori(target*MARGIN/grid)
        if grid==8 and target>=12 and px>=10:times=0
        # 一倍屏上放大两倍的 10 点阵和旁边的字粗细不一，留给高密度屏幕。
        if grid==10 and density<1.5:times=mini(times,1)
        for k in range(times,0,-1):
            var size=grid*k
            var loss=1-size/target+{12:0.0,10:.22,8:.35}[grid]
            # 不到 7 个逻辑像素高的字，手机上认不出。
            if size<7*density:loss+=.2
            list.append([loss,grid,k])
    if list.is_empty():list.append([1.0,8,1])
    list.sort_custom(func(a,b):return a[0]<b[0])
    return list

static func measure(text:String,pick,density:float):
    return FONTS[pick[1]].get_string_size(text,0,-1,pick[1]*pick[2]).x/density

static func width(text,px:float,density:float):
    return measure(str(text),choices(px,density)[0],density)

# 放不下时先换小一号，最小号还放不下：名字截短，带数字的压窄，数值不能少一截。
static func fit(text:String,px:float,density:float,room:float=-1):
    var list=choices(px,density)
    var result={"text":text,"squeeze":1.0}
    var pick=list[0]
    var span=measure(text,pick,density)
    if room>0 and span>room:
        var sizes=list.slice(1)
        # 缩小时先用和屏幕密度相称的 10、8 点阵，再退到一个字点一像素。
        for grid in [10,8]:
            for k in [maxi(1,floori(density)),1]:
                if not sizes.any(func(c):return c[1]*c[2]==grid*k):sizes.append([2.0,grid,k])
        sizes.sort_custom(func(a,b):return a[1]*a[2]>b[1]*b[2])
        for next in sizes:
            if next[1]*next[2]>=pick[1]*pick[2]:continue
            var length=measure(text,next,density)
            pick=next
            span=length
            if length<=room:break
        if span>room+.01:
            if has_number(text):
                result.squeeze=room/span
                span=room
            else:
                while text.length()>1 and span>room:
                    text=text.left(-1)
                    span=measure(text,pick,density)
                result.text=text
    result.font=FONTS[pick[1]]
    result.size=pick[1]*pick[2]
    result.dot=pick[2]
    result.rise=RISE[pick[1]]*pick[2]
    result.width=span
    return result

static func has_number(text:String):
    for c in text:
        if c>="0" and c<="9":return true
    return false
