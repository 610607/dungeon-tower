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
]


def rim(rank):
    """64px 卡面边缘，四角逐档增加金属包角，中央刻纹辨别高阶。"""
    c, lit, shade = METALS[rank]
    art = ""
    for sx in (-1, 1):
        for sy in (-1, 1):
            corner = box(lit, 0, 0, 3, 2) if rank == 0 else ""
            if rank >= 1:
                length = 5 if rank == 1 else 9
                corner += box(c, 0, 0, length, 2) + box(c, 0, 0, 2, length)
                corner += box(lit, 0, 0, 3, 2)
            if rank >= 2:
                corner += path(shade, "M0 2h5v2H3v2H0Z") + box(lit, 1, 2, 2, 2)
            if rank >= 3:
                corner += box(lit, 10, 0, 2, 2) + box(lit, 0, 10, 2, 2)
            if rank >= 4:
                corner += box(shade, 0, 13, 1, 14) + box(shade, 13, 0, 7, 1)
            if rank == 5:
                corner += box(lit, 0, 14, 2, 4) + box(shade, 2, 16, 1, 4)
            art += f'<g transform="translate({32-32*sx} {32-32*sy}) scale({sx} {sy})">{corner}</g>'
    if rank >= 2:
        motif = box(lit, 29, 0, 6, 2)
        if rank >= 3:
            motif += path(shade, "M27 0h10v2h-2v2h-2v2h-2V4h-2V2h-2Z")
            motif += box(c, 29, 0, 6, 2) + box(lit, 31, 0, 2, 4)
        if rank >= 4:
            for x in (21, 37):
                motif += box(shade, x, 0, 6, 3) + box(lit, x, 0, 6, 1) + box(c, x+2, 1, 2, 3)
        if rank == 5:
            motif += box("ffedaa", 31, 3, 2, 3)
            for x in (0, 60):
                motif += box(shade, x, 26, 4, 12) + box(lit, x, 30, 4, 4)
        art += motif
    return uri(64, 64, art)


def css():
    parts = {
        "masonry": brick, "keep": castle, "stud": stud, "banner": banner,
        "lock-mini": uri(9, 10, path("ffcf64", "M0 4H1V1H2V0H7V1H8V4H9V10H0Z")
                         + box("362022", 3, 2, 3, 2) + box("623219", 4, 6, 1, 3)),
    }
    parts.update(PALETTE)
    for rank in range(len(METALS)):
        parts[f"rim{rank}"] = rim(rank)
    return ":root { " + " ".join(f"--{name}:{value};" for name, value in parts.items()) + " }\n"
