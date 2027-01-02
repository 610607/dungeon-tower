# 器官大图 → 战斗里用的 40 格图标，每个出 5 帧压扁拉长（呼吸、受激用），直接从高清图缩，不在小图上拉伸
import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
D=sys.argv[1]
def cut(f,cols,rows,i):
    g=np.array(Image.open(f).convert('RGB')).astype(int);H,W=g.shape[:2];w,h=W/cols,H/rows;x,y=i%cols,i//cols
    g=g[int(y*h):int((y+1)*h),int(x*w):int((x+1)*w)];bg=np.median(np.r_[g[2,:],g[-3,:]],0)
    k=np.abs(g-bg).sum(2)>46;l,_=nd.label(~k);B=np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]]);m=~np.isin(l,B[B>0]);l,z=nd.label(nd.binary_dilation(m,iterations=3));s=nd.sum(m,l,range(1,z+1));m&=np.isin(l,[q+1 for q in range(z) if s[q]>max(s)*(.02 if i==7 else .004)])
    ys,xs=np.where(m);a=np.dstack([g,m*255]).astype(np.uint8)[ys.min():ys.max()+1,xs.min():xs.max()+1]
    i2=nd.distance_transform_edt(a[...,3]==0,return_distances=False,return_indices=True);a[...,:3]=a[i2[0],i2[1],:3];return Image.fromarray(a)
def bake(im,n,S=40):
    k=S/max(im.size);fr=[]
    for d in(-.10,-.05,0,.05,.10):
        w=max(1,round(im.width*k*(1+d)));h=max(1,round(im.height*k*(1-d)))
        r=np.array(im.convert('RGB').resize((w,h),Image.LANCZOS)).astype(float);al=np.array(im.split()[3].resize((w,h),Image.BOX))
        b=np.array(im.convert('RGB').resize((w,h),Image.BOX)).astype(float);r=np.clip(r+(r-nd.gaussian_filter(r,(1,1,0)))*.35,0,255)
        fr.append((r.astype(np.uint8),al>110))
    px=np.concatenate([r[a] for r,a in fr]);pal=Image.fromarray(np.resize(px,(len(px)//64,64,3))).quantize(30,method=Image.Quantize.MEDIANCUT,kmeans=2)
    C=S+8;st=Image.new('RGBA',(C*5,C))
    for i,(r,a) in enumerate(fr):
        q=np.array(Image.fromarray(r).quantize(palette=pal,dither=0).convert('RGB'));h,w=a.shape;t=np.zeros((C,C,4),np.uint8);y0=C-4-h if 0 else (C-h)//2;x0=(C-w)//2;t[y0:y0+h,x0:x0+w]=np.dstack([q,a*255])
        o=nd.binary_dilation(t[...,3]>0)&(t[...,3]==0);t[o]=[13,11,30,255];st.paste(Image.fromarray(t),(i*C,0))
    st.save(f'assets/o_{n}.png');return st
N=['firegland','oilgland','needle','sack','voltgland','frostgland','shield','sword','oilflask','torch','holywater','froststaff'];out=[]
for i,n in enumerate(N):out.append(bake(cut(D+'/icons2.png',4,3,i),n))
for i,n in enumerate(['anode','cathode',None,None,None,'holyshield']):
    if n:out.append(bake(cut(D+'/icons3.png',3,2,i),n,34 if n in('anode','cathode') else 40))
W=Image.new('RGBA',(out[0].width*3,48*6),(40,24,70,255))
for i,o in enumerate(out):W.alpha_composite(o,((i%3)*out[0].width,(i//3)*48))
W.resize((W.width*2,W.height*2),0).save('out/shots/i2.png')
