# 把源码里用到的字从 Fusion Pixel 12（OFL）烤成点阵：assets/glyphs.json  {字:[宽, 16 行位图]}
import sys,glob,json,os,re,io
from fontTools.ttLib import TTFont
from PIL import Image,ImageFont,ImageDraw
src=sys.argv[1]
chars=set(''.join(open(f,encoding='utf8').read() for f in glob.glob('src/*.js')))
chars={c for c in chars if ord(c)>127 and not 0xfe00<=ord(c)<=0xfe0f}|{chr(i) for i in range(32,127)}
out={};
for f in sorted(glob.glob(src+'/*-400-normal.woff2')):
  t=TTFont(f);have=[c for c in chars if c not in out and ord(c) in t.getBestCmap()]
  if not have:continue
  t.flavor=None;b=io.BytesIO();t.save(b);b.seek(0);ft=ImageFont.truetype(b,12)
  for c in have:
    w=round(ft.getlength(c));im=Image.new('1',(max(w,12)+2,18));d=ImageDraw.Draw(im);d.fontmode='1';d.text((1,13),c,font=ft,fill=1,anchor='ls')
    out[c]=[w,[int(''.join('1' if im.getpixel((x,y)) else '0' for x in range(1,13)),2) for y in range(18)]]
json.dump(out,open('assets/glyphs.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),'字，缺',''.join(sorted(chars-set(out))))
for c in '束腺':print('\n'.join(bin(r)[2:].zfill(12).replace('0','.').replace('1','#') for r in out[c][1]))
