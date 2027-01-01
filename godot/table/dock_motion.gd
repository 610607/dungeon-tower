extends RefCounted
## 对应 card-motion.css 的 bench-lift 和 bench-shift。横轴是时间，纵轴允许越过落点。
var pose=Vector2.ZERO
var origin=Vector2.ZERO
var goal=false
var elapsed=.29

static func sample_curve(x:float,x1:float,y1:float,x2:float,y2:float)->float:
    if x>=1:return 1
    if x<=0:return 0
    var lo=0.0
    var hi=1.0
    for i in 16:
        var t=(lo+hi)*.5
        if bezier_interpolate(0,x1,x2,1,t)<x:lo=t
        else:hi=t
    return bezier_interpolate(0,y1,y2,1,(lo+hi)*.5)

func step(up:bool,dt:float)->bool:
    if goal!=up:
        origin=pose
        goal=up
        elapsed=0
    elif elapsed>=.29:return false
    else:elapsed=minf(.29,elapsed+dt)
    pose.x=lerpf(origin.x,float(goal),sample_curve(elapsed/.29,.22,.8,.3,1.12))
    pose.y=lerpf(origin.y,float(goal),sample_curve(elapsed/.2,.3,1.2,.5,1))
    return true
