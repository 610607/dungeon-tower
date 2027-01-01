extends SceneTree
## build.py 调用：把裁好的 ttf 存成关掉平滑和微调的字体资源。参数是 ttf 所在目录。
func _init():
    var folder=OS.get_cmdline_user_args()[0]
    for size in [8,10,12]:
        var font=FontFile.new()
        font.data=FileAccess.get_file_as_bytes("%s/px%d.ttf"%[folder,size])
        font.antialiasing=TextServer.FONT_ANTIALIASING_NONE
        font.hinting=TextServer.HINTING_NONE
        font.subpixel_positioning=TextServer.SUBPIXEL_POSITIONING_DISABLED
        font.oversampling=1.0
        var error=ResourceSaver.save(font,"res://fonts/px%d.res"%size,ResourceSaver.FLAG_COMPRESS)
        print("px",size," ",font.get_ascent(size)," ",font.get_descent(size)," ",error)
    quit()
