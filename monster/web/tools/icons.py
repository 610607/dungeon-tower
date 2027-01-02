# 生成图里的“大像素”找回 1:1：对每格图标搜格宽和偏移，取每格众数，压色
from PIL import Image
import numpy as np, json, sys
src=Image.open(sys.argv[1]+'/icons.png').convert('RGBA');A=np.asarray(src).astype(float)
names='firegland oilgland needle sack frostgland voltgland shield sword oilflask torch holywater froststaff c_fire c_oil c_armor c_trigger c_frost c_volt heart skull crystal cardback blast ember'.split()
def flood(a):  # 从四边往里漫，浅色的光晕当背景，碰到深描边停
    al=a[...,3:]/255;a=a.copy();a[...,:3]=a[...,:3]*al+255*(1-al)
    ok=(a[...,:3].min(2)>135)|(a[...,3]<110);m=np.zeros(ok.shape,bool);m[0]=m[-1]=True;m[:,0]=m[:,-1]=True
    while 1:
        n=m.copy();n[1:]|=m[:-1];n[:-1]|=m[1:];n[:,1:]|=m[:,:-1];n[:,:-1]|=m[:,1:];n&=ok|m
        if (n==m).all():break
        m=n
    a[...,3]=np.where(m,0,255);a[m]=0;return a
def fit1(d,n):  # 一维：边落在格线上的程度，横竖分开搜，快
    i=np.arange(len(d))+1
    return lambda s,o:(d*np.abs(((i-o)/s+.5)%1-.5)).sum()/d.sum()
out={};sheet=Image.new('RGBA',(6*40,4*40))
ss=[]
for i,n in enumerate(names):
    cx,cy=i%6,i//6
    a=A[cy*256:cy*256+256,cx*256:cx*256+256].copy()
    p=flood(a)
    q=p.copy();dx=np.abs(np.diff(q,axis=1)).sum((0,2));dy=np.abs(np.diff(q,axis=0)).sum((1,2));fx,fy=fit1(dx,256),fit1(dy,256)
    O=np.arange(0,1,.08);s=min(np.arange(5.6,7.0,.02),key=lambda s:min(fx(s,o*s) for o in O)+min(fy(s,o*s) for o in O))
    ox=min(O,key=lambda o:fx(s,o*s))*s;oy=min(O,key=lambda o:fy(s,o*s))*s;ss.append(round(s,2))
    W=int(256/s)+2;q=np.zeros((W,W,4),np.uint8)
    for y in range(W):
        for x in range(W):
            x0=ox+(x-1)*s;y0=oy+(y-1)*s
            c=p[max(0,int(round(y0+s*.25))):max(0,int(round(y0+s*.75))),max(0,int(round(x0+s*.25))):max(0,int(round(x0+s*.75)))].reshape(-1,4)
            if len(c)==0 or (c[:,3]>140).mean()<.5: continue
            c=c[c[:,3]>140];q[y,x]=[*np.median(c[:,:3],0),255]
    im=Image.fromarray(q);qq=q[q[...,3]>0][:,:3];qq=np.resize(qq,(64,64,3)).astype(np.uint8) if len(qq)<4096 else qq[:4096].reshape(64,64,3)
    pal=Image.fromarray(qq).quantize(20,method=Image.Quantize.MAXCOVERAGE,dither=0);rgb=im.convert('RGB').quantize(palette=pal,dither=0).convert('RGB');im=Image.merge('RGBA',(*rgb.split(),im.split()[3]))
    im=im.crop(im.getbbox());out[n]=im.size
    im.save(f'assets/i_{n}.png');sheet.paste(im,(cx*40+(40-im.width)//2,cy*40+(40-im.height)//2))
print(out,ss);b=Image.new('RGBA',sheet.size,(60,66,110,255));b.alpha_composite(sheet);b.resize((1200,800),0).save('out/shots/i2.png')
