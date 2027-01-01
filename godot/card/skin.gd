extends RefCounted
## 固定像素的边框。中段不含图案，沿纵向伸缩时四角与横边不缩放。
const SKULL = ["..#######..",".#########.","###.###.###","##...#...##",
                  "###.###.###",".####.####.",".#########.","..#.#.#.#.."]
const HEIGHT = 96
const BAR_Y = 104

static func stripe(item: RID, x: float,y: float,w: float,h: float,ink: Color):
    RenderingServer.canvas_item_add_rect(item,Rect2(roundf(x),roundf(y),roundf(w),roundf(h)),ink)

static func panel(item: RID,x: int,y: int,w: int,h: int,ink: Color,b: int):
    stripe(item,x+b,y,w-2*b,h,ink)
    stripe(item,x,y+b,w,h-2*b,ink)
    if b>=4:
        stripe(item,x+b*0.5,y+b*0.5,w-b,h-b,ink)

# Preserve all four original edges as single segments. Splitting a tilted
# edge into smaller rectangles changes rasterization at fractional pixels.
static func ring_indices() -> PackedInt32Array:
    var result:=PackedInt32Array()
    for layer in 9:
        for k in 4:
            var a:=8*layer+k
            var d:=8*layer+(k+1)%4
            result.append_array(PackedInt32Array([a,d,d+4,a,d+4,a+4]))
    return result

static var borders:=ring_indices()

static func hollow(item: RID,w:int,h:int,u:int,edge:Color,covered:int):
    var vertices:=PackedVector2Array()
    var colors:=PackedColorArray()
    colors.resize(72)
    colors.fill(Color("141323"))
    for k in 24:
        colors[k]=Color("070815")
        colors[24+k]=edge
    var inner:=Rect2(covered,covered,w-2*covered,h-2*covered)
    for i in 3:
        var x:int=i*u
        var height:=h-2*x-(u if i==2 else 0)
        var width:=w-2*x
        var b:int=(6-i)*u
        var c:=roundi(b*.5)
        for outer:Rect2 in [Rect2(x+b,x,width-2*b,height),Rect2(x,x+b,width,height-2*b),Rect2(x+c,x+c,width-b,height-b)]:
            for rect:Rect2 in [outer,inner]:
                vertices.append(rect.position)
                vertices.append(Vector2(rect.end.x,rect.position.y))
                vertices.append(rect.end)
                vertices.append(Vector2(rect.position.x,rect.end.y))
    RenderingServer.canvas_item_add_triangle_array(item,borders,vertices,colors)

static func frame(item: RID,w: int,h: int,u: int,ink: Color,edge: Color,covered:=0):
    if covered>=7*u and 2*covered<mini(w,h):
        hollow(item,w,h,u,edge,covered)
    else:
        panel(item,0,0,w,h,Color("070815"),6*u)
        panel(item,u,u,w-2*u,h-2*u,edge,5*u)
        panel(item,2*u,2*u,w-4*u,h-5*u,Color("141323"),4*u)
    for x in [7*u,w-21*u]:
        for y in [u,h-3*u]:
            stripe(item,x,y,14*u,2*u,ink)
    for x in [u,w-3*u]:
        for y in [7*u,h-21*u]:
            stripe(item,x,y,2*u,14*u,ink)

static func meters(item: RID):
    stripe(item,0,BAR_Y,124,7,Color("0d0916"))
    var i := 0
    for color in ["91b4ff","76d78e","aba0cc"]:
        stripe(item,0,BAR_Y+8+8*i,122,5,Color(color))
        i+=1
    # 充能和行走共用轨道。按战斗投影的四十档存储，端点始终保留两个像素的台阶。
    panel(item,0,BAR_Y+32,124,7,Color("0e0b1b"),2)
    for step in range(1,41):
        var y := BAR_Y+40+(step-1)*8
        var width := maxi(4,step*3)
        panel(item,0,y,width,5,Color("ffd376"),2)
        panel(item,124,y,width,5,Color("a8dbfa"),2)
    for j in SKULL.size():
        for x in SKULL[j].length():
            if SKULL[j][x]=="#":
                stripe(item,124+2*x,BAR_Y+2*j,2,2,Color("cfc6e6"))

static func atlas(item: RID,a: PackedFloat64Array):
    if a.is_empty():
        meters(item)
    elif a.size()>4:
        icons(item,a)
    else:
        frame(item,int(a[0]),HEIGHT,int(a[1]),Color.hex(int(a[2])<<8|255),Color.hex(int(a[3])<<8|255))

# 属性图标的像素图和调色板由原画师提供。一次提交三枚，字体不参与图标造型。
static func icons(item: RID,a: PackedFloat64Array):
    for i in range(0,a.size(),3):
        stripe(item,a[i],a[i+1],2,2,Color.hex(int(a[i+2])<<8|255))
