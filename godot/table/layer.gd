extends "res://table/ink.gd"
var commands=[]
func _draw():
    for line in commands:
        callv(line[0],line.slice(1))

func desk_edge(area,side=Color("#0e101c"),center=Color("#1a2d34")):
    var mid=area.get_center()
    var a=area.position
    var z=area.end
    var north=Vector2(mid.x,a.y)
    var south=Vector2(mid.x,z.y)
    draw_polygon([a,north,south,Vector2(a.x,z.y)],[side,center,center,side])
    draw_polygon([north,Vector2(z.x,a.y),z,south],[center,side,side,center])

func hand_target(area,pad,label):
    desk_edge(area,Color("#0e101c"),Color("#1b3036"))
    var mid=area.get_center()
    var r=area.grow_individual(-pad,-7,-pad,-7)
    var gold=Color("#d8a979")
    var corners=[r.position+Vector2(8,8),Vector2(r.end.x-8,r.position.y+8),r.end-Vector2(8,8),Vector2(r.position.x+8,r.end.y-8)]
    for i in 4:
        var angle=(i+2)*PI/2
        for j in 2:
            var start=angle+j*PI/4
            draw_arc(corners[i],8,start,start+PI/8,5,gold)
        var offset=Vector2.from_angle(angle+PI/2)*8
        draw_dashed_line(corners[i]+offset,corners[(i+1)%4]+offset,gold,1,3)
    word(label,pad+15,mid.y-7.5,15,Color("#ffdca6"),r.size.x-30)

func money_icon(p):
    preload("res://table/talents.gd").coin(self,p,.75)

func twig(a,p,ready):
    var path=PackedVector2Array()
    for i in 21:
        path.append(a.bezier_interpolate(Vector2(a.x,p.y-15),Vector2(p.x,p.y-15),p,i/20.0))
    if ready:
        draw_polyline(path,Color("#bb8c55"),1.5,true)
        return
    var distance=0.0
    for i in range(1,path.size()):
        var from=path[i-1]
        var length=from.distance_to(path[i])
        while length>.0001:
            var step=minf(length,4-fmod(distance,4))
            var to=from.move_toward(path[i],step)
            if fmod(distance,8)<4:draw_line(from,to,Color("#796584"),1.5,true)
            from=to
            distance+=step
            length-=step
