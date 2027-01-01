extends RefCounted
## 按原始每帧时长播放。只上传首次遇到的精灵帧，不读回渲染目标。
var clip="idle"
var frame=0
var clock=0.0
var textures={}
var draft={}

func reset():
    draft.clear()
    textures.clear()
    play("idle")

func play(id):
    clip=id
    clock=0
    frame=0

func step(b,dt):
    if b.tab!="crew" and not b.tab.begins_with("dress/"):return false
    clock+=dt*1000
    var times=b.txt.clips[clip]
    if clock<times[frame]:return false
    clock-=times[frame]
    frame=(frame+1)%times.size()
    for node in b.actors.values():
        if node.row.has("look") and (node.role=="focus" or b.tab=="crew" or node.row.id=="fitting"):
            node.queue_redraw()
    return true

func texture(b,node):
    var portrait=node.row.has("portrait")
    var look=JSON.stringify(node.row.portrait if portrait else node.row.look)
    var moving=b.tab=="crew" or (b.tab.begins_with("dress/") and (node.role=="focus" or node.row.id=="fitting"))
    var id="portrait" if portrait else clip if moving else "idle"
    var index=frame if moving and not portrait else 0
    var k=look+id+str(index)
    if not textures.has(k):
        var pixels=JavaScriptBridge.js_buffer_to_packed_byte_array(b.host.portrait(look) if portrait else b.host.pixels(look,id,index))
        var img=Image.create_from_data(48,int(pixels.size()/192),false,Image.FORMAT_RGBA8,pixels)
        if portrait:b.fade_shoulders(img)
        if textures.size()>=192:textures.erase(textures.keys()[0])
        textures[k]=ImageTexture.create_from_image(img)
    return textures[k]
