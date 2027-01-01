extends RefCounted
const Paper=preload("res://paper.gd")
var interval=0.0
var progress=0.0
var phase=0.0
var speed=0.0
var rest_time=0.0

func tick(b,dt):
    var target=float(b.expanded)
    if phase==target and speed==0:
        rest_time=minf(.04,rest_time+dt)
        return
    interval=minf(rest_time+dt,.04 if progress==0 or progress==1 else .085)
    rest_time=0
    var state=Paper.resize([interval,1,1,phase,speed,target,.58])
    phase=state[0]
    speed=state[1]
    if absf(phase-target)<.001 and absf(speed)<.04:
        phase=target
        speed=0
    var next=clampf(phase,0,1)
    if next!=progress:
        progress=next
        b.dirty=true
        for k in b.focus:
            if b.actors.has(k):b.actors[k].queue_redraw()
