extends RefCounted
## 底座的样板页，只有回归能打开：牌的列表，点一张推近看属性。文字都取现成的词条。
const Page=preload("res://table/base/page.gd")
const Cells=preload("res://table/base/cells.gd")
const KINDS=["item","mob","boss"]

static func open(b,source=null):
    b.stage.open(shelf(b,"item"),source)
    b.stage.levels[-1].key="item"
    b.stage.levels[-1].pages={"item":b.stage.levels[-1].pages[""]}

static func heading(b,kind):
    return b.txt.l.rail.types["unit" if kind=="mob" else kind]

static func shelf(b,kind):
    var page=Page.new(heading(b,kind),b.txt.l.actions.back)
    var find=LineEdit.new()
    find.placeholder_text=b.txt.l.searchHint
    find.mouse_filter=Control.MOUSE_FILTER_PASS
    page.body.add_child(find)
    var cells=Cells.new()
    page.body.add_child(cells)
    for k in b.model.order.filter(func(k):return b.model.cards[k].kind==kind).slice(0,200):
        var made=page.press(b.model.cards[k].name,null,cells)
        made.pressed.connect(func():b.stage.open(detail(b,k),made))
    for k in KINDS:page.link(heading(b,k),func():b.stage.tab(k,func():return shelf(b,k)),k==kind)
    for id in b.txt.elements:page.line(b.txt.elements[id],"Note",page.side)
    return page

static func detail(b,k):
    var row=b.model.cards[k]
    var page=Page.new(row.name,b.txt.l.actions.back)
    page.line(b.txt.rar[int(row.get("rar",0))]+" "+b.txt.l.rail.grade.replace("{n}",str(int(row.get("level",0)))),"Note")
    for tip in b.txt.desc.values().slice(0,24):page.line(str(tip).replace("{","").replace("}",""))
    var box=PanelContainer.new()
    page.side.add_child(box)
    page.line(b.txt.l.searchHint,"",box)
    return page
