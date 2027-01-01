extends RefCounted
## 原槽、词条及图标交接共用折页进度，粒子只服从已提交事件。
static func flight(a: PackedFloat64Array):
    var f := clampf((a[0]-0.025-0.045*a[1])/0.84,0,1)
    var u := f*f*(3-2*f)
    var x := 160+2*((a[1]-(a[3]-1)/2)*36+(a[2]-1)*9)
    var y := a[4]-9
    var blend := a[12]*a[12]*(3-2*a[12])
    var dx := -117+(a[9]-43)*blend
    var dy := (a[2]-1)*a[5]*(1-blend)+a[10]*blend+a[6]
    var angle := a[7]
    var end_x := 160+dx*cos(angle)-dy*sin(angle)
    var end_y := a[8]+dx*sin(angle)+dy*cos(angle)
    return PackedFloat64Array([x+(end_x-x)*u,y+(end_y-y)*u-22*sin(PI*u),12+(22+(a[11]-34)*blend)*u,angle*u])

static func pixel(out: PackedFloat64Array,x: float,y: float,w: float,h: float,color: int=0):
    out.append(floorf(x+0.5))
    out.append(floorf(y+0.5))
    out.append(w)
    out.append(h)
    out.append(color)

static func particles(kind: int,inward: bool,u: float):
    var out := PackedFloat64Array()
    var t := 1-u if inward else u
    match kind:
        0:
            var r := 14+2*floorf(t*3)
            for s in [-1,1]:
                for v in [-1,1]:
                    pixel(out,s*r-1,v*r-1,3,3,1)
                    pixel(out,s*(r-3)-1,v*r-1,3,2)
                    pixel(out,s*r-1,v*(r-3)-1,2,3)
        1:
            var h := floorf(8*(1-u)+0.5)+1
            for s in [-1,1]:
                pixel(out,s*(16+4*t)-1,6-21*u,3 if h>4 else 2,h,2)
                pixel(out,s*15-1,2-17*u,2,3,1)
                pixel(out,s*10,-12-9*u,2,4,3)
        2:
            for i in 4:
                var angle := float([2.6,3.7,-0.68,0.69][i])
                var v := maxf(0,(u-0.06*i)/(1-0.06*i))
                var r := 18+4*(1-v if inward else v)
                var x := r*cos(angle)
                var b := r*sin(angle)-2*v
                var q := floorf(1.5+2*sin(PI*v))
                pixel(out,x-q,b-q+1,q*2+1,2*q-1)
                pixel(out,x-q+1,b-q,2*q-1,2*q+1)
                pixel(out,x-1,b-1,2,2,1)
        3:
            var j := int([0,2,-2,0,1,0,0,0,0,0,0][clampi(floori(u*10+0.5),0,10)])
            for s in [-1,1]:
                var x := float(s)*(16+4*t)
                pixel(out,x+j,-10,2,7,4)
                pixel(out,x-j,-2,2,5,1)
                pixel(out,x+j,6,2,4,4)
    return out

static func flights(a: PackedFloat64Array):
    var out := PackedFloat64Array()
    for i in range(0,a.size(),13):
        out.append_array(flight(a.slice(i,i+13)))
    return out
