# 第六版的战场背景和木桌：找像素格、取中位数、压色。python3 tools/stage.py <母图目录>
import sys,numpy as np
from PIL import Image,ImageEnhance
d=sys.argv[1]
def fit(a,lo,hi):
    dx=np.abs(np.diff(a,axis=1)).sum((0,2));i=np.arange(len(dx))+1
    return min(np.arange(lo,hi,.01),key=lambda s:min((dx*np.abs((((i-o)/s+.5)%1)-.5)).sum() for o in np.arange(0,s,s/6)))
def down(f,s):
    im=Image.open(f'{d}/{f}.png').convert('RGB');a=np.asarray(im).astype(float)
    if not s:s=fit(a[200:500],2.2,6.5)
    H,W=int(a.shape[0]/s),int(a.shape[1]/s);o=np.zeros((H,W,3),np.uint8)
    for y in range(H):
        for x in range(W):
            c=a[int(y*s+s*.25):max(int(y*s+s*.25)+1,int(y*s+s*.8)),int(x*s+s*.25):max(int(x*s+s*.25)+1,int(x*s+s*.8))].reshape(-1,3);o[y,x]=np.median(c,0)
    print(f,round(s,2),W,H);return Image.fromarray(o)
q=lambda im,n:im.quantize(n,method=Image.Quantize.MAXCOVERAGE,dither=0).convert('RGB')
b=down('bg1',2.5);b=q(b,44);a=np.asarray(b);g=np.abs(np.diff(a.astype(int),axis=0)).sum((1,2));k=int(np.argmax(g[int(len(g)*.6):int(len(g)*.8)])+int(len(g)*.6));print('地平线',k+1)
w=Image.new('RGB',(b.width*2,b.height));h=b.width//2;f=b.transpose(Image.FLIP_LEFT_RIGHT)
w.paste(f.crop((b.width-h,0,b.width,b.height)),(0,0));w.paste(b,(h,0));w.paste(f.crop((0,0,b.width*2-h-b.width,b.height)),(h+b.width,0));w.save('assets/bg.png')
t=down('wood',float(sys.argv[2]) if len(sys.argv)>2 else 0);t=ImageEnhance.Color(t).enhance(.62);t=ImageEnhance.Brightness(t).enhance(.82);t=q(t,14);t.save('assets/i_wood.png');print(w.size,t.size)
