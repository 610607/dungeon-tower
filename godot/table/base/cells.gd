extends Container
## 等宽格子。列数由宽度决定，同一行取最高的一格。
var least=120
var gap=8

func _init(width=120):
    least=width
    size_flags_horizontal=SIZE_EXPAND_FILL

func shown():
    return get_children().filter(func(n):return n is Control and n.visible and not n.top_level)

func columns(width=size.x):
    return maxi(1,floori((width+gap)/(least+gap)))

func rows():
    var list=shown()
    var n=columns()
    var heights=[]
    for i in list.size():
        if i%n==0:heights.append(0.0)
        heights[-1]=maxf(heights[-1],list[i].get_combined_minimum_size().y)
    return heights

func _get_minimum_size():
    var total=0.0
    for h in rows():total+=h+gap
    return Vector2(0,maxf(0,total-gap))

func _notification(what):
    if what!=NOTIFICATION_SORT_CHILDREN:return
    var list=shown()
    var n=columns()
    var width=floorf((size.x-gap*(n-1))/n)
    for node in list:node.size.x=width
    var heights=rows()
    var y=0.0
    for i in list.size():
        fit_child_in_rect(list[i],Rect2((i%n)*(width+gap),y,width,heights[i/n]))
        if i%n==n-1:y+=heights[i/n]+gap
    update_minimum_size()
