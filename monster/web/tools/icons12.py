# 第十二版新增图标：python3 tools/icons12.py parts-v7/v12（在工程根目录跑）。顺带拼对照图 v12/sheet.png
import sys,os
from PIL import Image,ImageDraw
src=open('tools/icons7.py').read();exec(src[:src.index("A='fire_back")])
# 名字 → (表, 格)；备选格没选上的不进 assets，只排在对照图最后
O={n:('orgD',i) for i,n in enumerate('prick tongue sponge nerve pain frost1 stress tingle mybrain feeler cortex bipole zapspike marrow iceshell carrion puff filter gut snaphorn'.split())}
C={n:('cardD',i) for i,n in enumerate('stim move hold snap store tap squeeze polar spit'.split())}
S={'sense':('cardD',9),'stress':('cardD',10),'reflux':('cardD',11)}
EXC=('fixD',0)
# 第二轮重画换上的
O.update(nerve=('fixD',18),stress=('fixD',6),carrion=('fixD',9));C.update(tap=('fixD',4),move=('fixD',13),snap=('fixD',17));S.update(stress=('fixD',10))
ALT=[('orgD',i) for i in range(20,24)]+[('cardD',i) for i in range(12,24)]
new=[]
for n,c in O.items():bake(cut(*c),n,40);new.append((f'o_{n}',f'assets/o_{n}.png'))
for n,c in C.items():one(cut(*c),'c_'+n,34);new.append((f'c_{n}',f'assets/i_c_{n}.png'))
for n,c in S.items():one(cut(*c),'s_'+n,30);new.append((f's_{n}',f'assets/i_s_{n}.png'))
# 连描边 20 高
z=cut(*EXC);one(z,'exc',round(18*max(z.size)/z.height));new.append(('exc','assets/i_exc.png'))
def load(f):
    a=Image.open(f).convert('RGBA');return a.crop((a.width//5*2,0,a.width//5*3,a.height)) if '/o_' in f else a
L=[(n,load(f)) for n,f in new]
for f,i in ALT:one(cut(f,i),'_alt',34);L.append((f'alt {f} {i+1}',load('assets/i__alt.png')))
for t in('assets/o__t.png','assets/i__alt.png'):
    if os.path.exists(t):os.remove(t)
W=8;cw,ch=204,258;B=(24,22,34,255);P=Image.new('RGBA',(W*cw,-(-len(L)//W)*ch),B);d=ImageDraw.Draw(P)
for k,(n,a) in enumerate(L):
    x,y=k%W*cw,k//W*ch;P.alpha_composite(a,(x+6,y+4));d.text((x+62,y+20),n,fill='white')
    if n=='exc':s=a.resize((round(a.width*13/a.height),13),Image.BOX);P.alpha_composite(s,(x+36,y+8))
    b=a.resize((a.width*4,a.height*4),0);P.alpha_composite(b,(x+6,y+56))
P.save(f'{D}/sheet.png')
