# 地下城背景，直接在 1:1 像素上画；砖、拱、柱、石板都由程序排
from PIL import Image
import numpy as np, math, random
W,H=1000,520;HZ=268 # 地平线（墙脚）行
P=[tuple(int(h[i:i+2],16) for i in(0,2,4)) for h in ['0a0a1c','0e1128','121936','172344','1d2f54','253d65','305077','3f688a','5485a0','78a8b6']]
a=np.zeros((H,W),int);rnd=random.Random(7)
def rect(x0,y0,x1,y1,c): a[max(0,y0):max(0,y1),max(0,x0):max(0,x1)]=c
def bricks(x0,y0,x1,y1,bw,bh,base,var=(0,0,0,1,0,-1),mask=None):
    y=y0;r=0
    while y<y1:
        x=x0-(bw//2 if r%2 else 0)-rnd.randint(0,3)
        while x<x1:
            w=bw+rnd.randint(-4,5);c=base+rnd.choice(var)
            for yy in range(max(y,y0),min(y+bh-1,y1)):
                for xx in range(max(x,x0),min(x+w-1,x1)):
                    if mask and not mask(xx,yy): continue
                    e=c
                    if yy==y: e=c+1
                    if (xx in(x,x+w-2)) and yy in(y,y+bh-2): e=base-1
                    a[yy,xx]=e
            x+=w
        y+=bh;r+=1
# 墙
rect(0,0,W,HZ,1)
bricks(0,0,W,HZ,26,12,2,(0,0,0,0,0,1,-1))
# 顶部压暗
for y in range(0,120):
    for x in range(W):
        if y<70 or (y<95 and (x//2+y//2)%2==0 and False): a[y,x]=max(0,a[y,x]-1)
def arch(cx,w,top,foot,t,inner,stone,win=None):
    r=w/2;cy=top+r
    for y in range(int(top-t)-1,foot):
        for x in range(int(cx-r-t)-1,int(cx+r+t)+2):
            d=math.hypot(x-cx,y-cy) if y<cy else abs(x-cx)
            if d<r: a[y,x]=inner
            elif d<r+t:
                if y<cy:
                    n=max(7,int(math.pi*(r+t)/15));an=(math.atan2(cy-y,x-cx)/math.pi)*n;f=an%1
                    c=stone+(1 if int(an)%3==0 else 0)
                    if f<1/ (math.pi*r/n) : c=1
                    elif d>r+t-1.6: c=stone+1
                    elif d<r+1.2: c=stone-1
                else:
                    k=(y-int(cy))%15;c=stone
                    if k==0:c=1
                    elif k==1:c=stone+1
                    if (x-cx>0 and x-cx<r+1.2): c=stone-1
                    if x-cx<0 and d>r+t-1.6:c=stone+1
                a[y,x]=c
            elif d<r+t+1.2: a[y,x]=0
C=W//2
def column(x,top,foot,w,c):
    for y in range(top,foot):
        for i in range(w):
            u=i/w;e=c+(1 if .12<u<.34 else 0)-(1 if u>.68 else 0)-(1 if u>.88 else 0)
            k=(y-top)%22
            if k==0:e=1
            elif k==1:e+=1
            a[y,x+i]=e
    rect(x-1,top,x,foot,0);rect(x+w,top,x+w+1,foot,0)
def block(x0,y0,x1,y1,c):
    rect(x0-1,y0-1,x1+1,y1+1,0);rect(x0,y0,x1,y1,c);rect(x0,y0,x1,y0+1,c+2);rect(x1-max(2,(x1-x0)//6),y0+1,x1,y1,c-1);rect(x0,y1-1,x1,y1,c-1)
# 中拱：通往更深处，里面一扇月窗
arch(C,128,54,HZ,13,0,3)
arch(C,40,96,172,3,4,1)
for x in(C-7,C+6): rect(x,96,x+1,172,1)
for y in(118,144): rect(C-20,y,C+20,y+1,1)
for y in range(96,172):
    for x in range(C-20,C+20):
        if a[y,x]==4 and (x-C)+ (y-96)*.5<2: a[y,x]=5
for i,(w,h) in enumerate([(64,7),(76,8),(90,8),(104,9)]):
    y=HZ-32+sum(q[1] for q in [(64,7),(76,8),(90,8),(104,9)][:i]);block(C-w//2,y,C+w//2,y+h,2+(i>1))
# 王座剪影
block(C-11,HZ-70,C+11,HZ-33,1);rect(C-13,HZ-74,C-9,HZ-66,1);rect(C+9,HZ-74,C+13,HZ-66,1)
for s in(-1,1):
    arch(C+s*158,84,92,HZ,10,1,2+1)
    cx=C+s*158
    for k in range(-3,4): rect(cx+k*12-1,100,cx+k*12+1,HZ,2);
    for y in(140,190,236): rect(cx-41,y,cx+41,y+2,2)
    # 重新盖掉拱外的栅栏
    arch_r=42
    for y in range(90,134):
        for x in range(cx-52,cx+53):
            pass
    arch(C+s*372,100,86,HZ,10,0,2)
for s in(-1,1):
    cx=C+s*158
    for y in range(92,134):
        for x in range(cx-42,cx+43):
            if math.hypot(x-cx,y-134)>=42 and a[y,x]==2 and math.hypot(x-cx,y-134)<43.5:a[y,x]=2
# 两根大柱（火把挂这里）
for s in(-1,1):
    x=C+s*262-22
    column(x,0,HZ-14,44,4)
    block(x-7,HZ-26,x+51,HZ-13,4);block(x-11,HZ-13,x+55,HZ+3,4)
    block(x-7,34,x+51,46,3)
# 旗
for s in(-1,1):
    cx=C+s*92
# 地面：透视石板
vy=HZ-210
rows=[HZ+1];h=5.
while rows[-1]<H: rows.append(rows[-1]+int(round(h)));h*=1.17
rect(0,HZ,W,H,3)
for s in(-1,1):
    x=C+s*262-22;block(x-11,HZ-13,x+55,HZ+3,4)
for r in range(len(rows)-1):
    y0,y1=rows[r],rows[r+1]
    off=rnd.random()*.5+(r%2)*.5;tone={}
    for y in range(y0,min(y1,H)):
        sc=(y-vy)/210.
        sc0=(y0-vy)/210.
        for x in range(W):
            u=(x-C)/sc/58.+off;k=math.floor(u);f=(u-k)*58*sc
            if k not in tone: tone[k]=rnd.choice([0,0,0,1,-1,0])
            b=4 if r<7 else 3
            if r<1:b=3
            c=b+tone[k]
            if y==y1-1 or f<1: c=1
            elif y==y0: c=b+1+max(0,tone[k])
            elif y==y1-2: c=c-1 if y1-y0>6 else c
            if not(a[y,x]!=3 and y<HZ+4): a[y,x]=c
a=np.clip(a,0,9);im=np.array(P,np.uint8)[a];Image.fromarray(im).save('../assets/bg.png');Image.fromarray(im).crop((C-320,HZ+46-250,C+320,HZ+46+110)).resize((1280,720),0).save('out/shots/bgv.png')
