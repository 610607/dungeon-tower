"""地城石墙、旗帜和空仓插画。局部固定种子保证打包可复现。"""
import json
from pathlib import Path
from urllib.parse import quote
from random import Random
random = Random(2)
def uri(w,h,d):
 s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" shape-rendering="crispEdges">{d}</svg>'
 return 'url("data:image/svg+xml,'+quote(s,safe='/= ,:')+'")'
def path(c,d):return f'<path fill="#{c}" d="{d}"/>'
def box(c,x,y,w,h):return path(c,f'M{x} {y}h{w}v{h}h-{w}z')
a=''
for y in range(0,32,8):
 for x in range(-8 if y%16 else 0,64,16):
  a+=box('12212a',x,y,16,8)+box(random.choice(['192933','172630','1c2d36']),x,y,15,7)+box('20333d',x+1,y,13,1)+box('101d26',x+3,y+6,11,1)
brick=uri(64,32,a)
a=''
for i in range(72):
 x=random.randrange(210);y=random.randrange(66)
 a+=box(random.choice(['70989a','486673','35525c']),x,y,1,1)
for dx,dy in [(27,28),(180,43),(79,13),(57,49),(156,10)]:
 a+=box('91b3ab',dx,dy-2,1,5)+box('91b3ab',dx-2,dy,5,1)
a+='<circle cx="128" cy="39" r="28" fill="#305561"/><circle cx="128" cy="39" r="23" fill="#769ca0"/><circle cx="128" cy="39" r="20" fill="#aec4aa"/>'
for i,c in enumerate(['334e58','263f4b','1d323c']):
 y=68+i*12
 a+=path(c,'M0 122 '+' '.join(f'L{x} {random.randint(y-17,y+5)}' for x in range(0,211,7))+'V122Z')
for x,y,w in [(73,59,7),(144,56,7),(124,43,6),(85,40,6),(103,31,9),(115,61,8),(60,74,5),(159,78,4)]:
 a+=box('121e29',x-w,y,2*w,91-y)+box('1a2c37',x-w+1,y,w,91-y)
 a+=path('0b141e',f'M{x-w-2} {y+1}h{2*w+4}l-3 -4h-2l-{w-3} -{w*2}l-{w-2} {w*2}h-2Z')+box('b18152',x,y-2*w-7,1,5)
 for j in range(y+4,85,9):
  for k in [x-3,x+2]:
   a+=box(random.choice(['f7b64e','87533c','36505a']),k,j,2,4)
a+=path('ac3b35','M103 7h-9v2h-6l5 3l-5 3h8v-2h7Z')
for x in range(54,161,6):a+=box('101a24',x,81,4,5)
a+=box('101a24',54,85,109,28)+path('e09b51','M98 109V96l6 -6l6 6v13Z')
for i in range(24):
 x=random.choice([random.randrange(0,70),random.randrange(147,210)]);y=random.randrange(76,107)
 a+=path('0e1b24',f'M{x} {y}l-6 14h3l-6 10h4l-8 12h26l-8 -12h4l-6 -10h3Z')
a+=path('0e1b24','M0 106H210V122H0Z')+path('344950','M99 105h10l13 6h-12l20 11h-29l-6 -8h10l-11 -5z')
for x,y in [(31,53),(51,35),(153,30),(169,21)]:a+=path('0b171e',f'M{x} {y}h3v1h2v2h2v-2h2v-1h3l-6 6Z')
castle=uri(210,122,a)
# 战报下缘的横幅共用城堡。山林向两侧延伸，章尾按可用高度完整缩放。
wings = ""
for y, color in [(62, "334e58"), (78, "263f4b"), (89, "1d323c"), (104, "0e1b24")]:
    for x in range(-310, 521, 5):
        if 0 < x < 210:
            continue
        if y == 62:
            wings += box("486673", x, random.randrange(12, 46), 1, 1)
        h = random.randrange(5, 22)
        wings += path(color, f"M{x-10} {y+9}l10 -{h}l10 {h}V122h-20Z")
horizon = uri(810, 122, f'<g transform="translate(300 0)">{wings}{a}</g>')
stud=uri(9,9,path('452b23','M2 0h5v2h2v5H7v2H2V7H0V2h2Z')+box('b57b44',2,1,5,6)+box('f6d88a',2,1,4,2)+box('73452d',4,5,3,2))
banner=uri(30,62,path('502125','M1 0h28v60L15 49L1 60Z')+path('922d35','M3 0h24v55L15 46L3 55Z')+path('d5a05a','M6 0h1v44H6ZM23 0h1v44h-1ZM8 12h3v4h3v-4h2v4h3v-4h3v9h-2v9h-3v-6h-4v6h-3v-9H8Z'))


# 主色、亮边、暗边。物品、部下共用六种品阶，纹饰不占头像和名字。
PALETTE = json.loads((Path(__file__).parent / "ui" / "palette.json").read_text())
METALS = [
    (PALETTE["r0"][1:], "d2dce4", "53616c"),
    (PALETTE["r1"][1:], "bff6c6", "246b54"),
    (PALETTE["r2"][1:], "c1ebff", "24568f"),
    (PALETTE["r3"][1:], "f6d7ff", "773fa6"),
    (PALETTE["r4"][1:], "fff1a1", "a35a16"),
    (PALETTE["r5"][1:], "ffcc8e", "a31c39"),
    (PALETTE["r6"][1:], "e1ffff", "278988"),
]


def rim(rank):
    """装备与符文共用铁框。品阶只染包角与顶扣，避免整排金边盖过肖像。"""
    c, lit, shade = METALS[rank]
    art = box("526977", 4, 0, 56, 2) + box("405360", 0, 4, 2, 56)
    art += box("263743", 62, 4, 2, 56) + box("20333f", 4, 62, 56, 2)
    length = 8 + 2 * rank
    for sx in (-1, 1):
        for sy in (-1, 1):
            corner = box(c, 4, 0, length-4, 2) + box(c, 0, 4, 2, length-4)
            corner += box(shade, 2, 2, 5, 5) + box(c, 2, 2, 4, 4)
            corner += box(lit, 2, 2, 3, 2) + box(lit, 4, 0, 4, 1)
            if rank >= 3:
                corner += box(c, 6, 6, 2, 2)
            art += f'<g transform="translate({32-32*sx} {32-32*sy}) scale({sx} {sy})">{corner}</g>'
    for i in range(rank):
        art += box(c, 30 - (rank - 1)*3 + i*6, 0, 4, 3)
    return uri(64, 64, art)


def chain_icon():
    # 两节交扣的铁链，16 像素原稿。
    link = "M2 0h5v1h1v1h1v4H8v1H7v1H6v1H2V8H1V7H0V3h1V2h1Z"
    art = ""
    for x, y, metal, light in [(6, 1, "6491ae", "c2ffff"), (1, 6, "bd8952", "ffcf79")]:
        shape = path(metal, link) + box("101d26", 2, 2, 5, 5)
        shape += box(light, 2, 0, 5, 1) + box(light, 0, 3, 1, 4)
        art += f'<g transform="translate({x} {y})">{shape}</g>'
    return uri(16, 16, art + path("fff0cc", "M9 5h2v2H9v2H7v2H5V9h2V7h2Z"))


# 16 像素刻印。外轮廓、亮部和槽口共享色板，词条另有文字名称。
RUNE_SIGNS = {
    "burn": ("ff5a36", "M7 1h2v2h2v4h2V5h1v7h-2v2H4v-2H2V7h2v2h1V5h2Z", "M7 7h2v3h2v3H6v-3h1Z"),
    "poison": ("57d06a", "M4 2h8v2h2v7h-3v3H5v-3H2V4h2Z", "M5 2h6v2H5Z", "M4 6h3v3H4ZM9 6h3v3H9ZM7 11h2v3H7Z"),
    "oil": ("d99a3a", "M7 1h2v3h2v2h1v2h1v5h-2v2H5v-2H3V8h1V6h1V4h2Z", "M5 8h2v4H5ZM7 6h1v2H7Z"),
    "ice": ("8fe3ff", "M7 1h2v3h2v2H9v4h2v2H9v3H7v-3H5v-2h2V6H5V4h2ZM1 4h2v2h2v1h6V6h2V4h2v3h-2v2h2v3h-2v-2h-2V9H5v1H3v2H1V9h2V7H1Z", "M6 6h4v4H6Z"),
    "laden": ("ffd35a", "M4 3h8v1h2v2h1v8H1V6h1V4h2Z", "M3 5h10v2H3Z", "M1 8h5v3h4V8h5v1h-4v3H5V9H1Z"),
    "hurt": ("4db4ff", "M2 3h4v2h4V3h4v7h-2v2h-2v2H6v-2H4v-2H2Z", "M3 4h3v2H3Z", "M8 4h2L8 8h2l-3 6H6l2-5H6Z"),
    "fear": ("a77bf5", "M5 2h6v1h2v2h1v10h-2v-2h-2v2H6v-2H4v2H2V5h1V3h2Z", "M4 4h3v1H4Z", "M4 6h3v3H4ZM9 6h3v3H9ZM7 10h2v3H7Z"),
    "attack": ("c6dbef", "M10 2h4v4l-6 6H6v-2H4v2H2v2h3v-2h2v2h2v-3L5 7H3v2h3Z", "M12 3h1v1l-6 6H6Z"),
    "enter": ("68d39a", "M6 2h8v12H6v-2h6V4H6ZM1 7h5V5h2v2h2v2H8v2H6V9H1Z", "M1 7h5v1H1Z"),
    "leave": ("ffab60", "M2 2h8v2H4v8h6v2H2ZM6 7h5V5h2v2h2v2h-2v2h-2V9H6Z", "M6 7h5v1H6Z"),
    "down": ("ff826e", "M6 2h4v6h4v2h-2v2h-2v2H6v-2H4v-2H2V8h4Z", "M6 2h2v7H6Z"),
    "rise": ("ffcf79", "M6 2h4v2h2v2h2v2h-4v6H6V8H2V6h2V4h2Z", "M6 4h2v9H6Z"),
    "heal": ("6aefba", "M6 2h4v4h4v4h-4v4H6v-4H2V6h4Z", "M6 2h4v1H6ZM2 6h4v1H2Z"),
    "cast": ("d695ff", "M7 1h2v3h1v2h2v1h3v2h-3v1h-2v2H9v3H7v-3H6v-2H4V9H1V7h3V6h2V4h1Z", "M6 6h4v4H6ZM2 2h2v2H2ZM12 12h2v2h-2Z"),
    "flee": ("7bc8eb", "M1 4h3v1h2v1h2v4H6v1H4v1H1l4-4ZM8 4h3v1h2v1h2v4h-2v1h-2v1H8l4-4Z", "M1 4h3v1H1ZM8 4h3v1H8Z"),
}


def rune_sign(color, silhouette, light, cuts=""):
    return uri(16, 16, path(color, silhouette) + path("fff0cc", light) + path("101d26", cuts))


def css():
    parts = {
        "icon-chain": chain_icon(), "stud": stud,
        "lock-mini": uri(9, 10, path("ffcf64", "M0 4H1V1H2V0H7V1H8V4H9V10H0Z")
                         + box("362022", 3, 2, 3, 2) + box("623219", 4, 6, 1, 3)),
    }
    parts.update({f"sign-{key}": rune_sign(*sign) for key, sign in RUNE_SIGNS.items()})
    parts.update(PALETTE)
    for rank in range(len(METALS)):
        parts[f"rim{rank}"] = rim(rank)
    return ":root { " + " ".join(f"--{name}:{value};" for name, value in parts.items()) + " }\n"
