# 部件图 → 图集。每件切出来缩到“显示大小 × 1.9”，排进 1024 图集，导出位置表和 56 色色板
# python3 tools/parts.py <原图目录> [只重做这些名字…]；名字之间互不影响，可以分开并行跑（结果在 assets/parts/）
import sys,json,os,numpy as np
from PIL import Image
from scipy import ndimage as nd
D=sys.argv[1];K=1.9
# 名字:(原图里的框, 显示高度)
P={
'knight':{'plume':((461,65,878,389),38)},
'mage':{'staff':((1458,449,1622,866),60)},
'cleric':{'staff':((1474,475,1628,858),50)},
'slime':{'crown':((23,68,531,511),62),'ml':((570,83,973,508),62),'mr':((1063,83,1443,505),62),'eyes':((122,735,420,850),17),'mouth':((621,749,785,902),16),'splash':((927,654,1494,951),30)},
'treant':{'face':((30,16,434,433),84),'tl':((451,15,862,440),100),'tr':((918,35,1369,440),96),'arm':((1429,22,1742,433),60),'l0':((20,497,466,807),58),'l1':((496,498,958,872),66),'l2':((1024,543,1359,779),42),'l3':((1465,563,1718,754),32)},
'eel':{'head':((86,23,806,522),70),'tail':((1014,47,1452,508),50),'body':((369,637,1201,992),34)},
}
# 披风：内衬图、外面图里的第几块、可选两端颜色（按明暗重新上色）
CL={'knight':('c_knight',0),'mage':('c_mage',1),'cleric':('c_cleric',2),
'recruit':('c_knight',0,'#1c1712','#3c3020','#5a4630','#8a6c44'),'swordsman':('c_knight',0,'#241018','#48202a','#6a2430','#9a3a40'),'bulwark':('c_knight',0,'#171c1c','#2c3a34','#3c4a34','#66744a'),'scout':('c_knight',0,'#14201c','#24382e','#2c4a38','#4c6e4c'),'hero':('c_knight',0,'#151c40','#2c3c78','#8a2c36','#c04a48'),
'apothecary':('c_knight',0,'#1e1f16','#3a3c26','#5c6a3a','#8a9454'),'apprentice':('c_knight',0,'#241a14','#443020','#8a6424','#c09438'),'icemage':('c_knight',0,'#16263c','#2c4868','#6f9cc4','#c4dcec'),
'hammerer':('c_knight',0,'#1c1410','#3c2a20','#5c4434','#8c6c50'),'assassin':('c_knight',0,'#1a1220','#33223a','#3a2440','#6a4468'),'stormmage':('c_knight',0,'#1a2230','#2e4058','#8a6c24','#c8a040')}
NEW=['recruit','swordsman','bulwark','scout','hero','apothecary','apprentice','icemage','hammerer','assassin','stormmage'];SK={'apothecary','apprentice','icemage','stormmage'}
for n in NEW:P[n]={}
# 魔物：一张图两个样子，左边收起、右边展开；展开图的空腔按行拉高到目标高度（空腔是纯色，拉高不变形）。名字:(收起高,展开宽,展开高)
BE={'gargoyle':(64,172,138),'furnace':(60,176,132),'yeti':(60,176,130),'jelly':(58,176,132),'thunderbird':(66,172,138),'myconid':(54,176,130),'beetle':(50,176,126),'minotaur':(66,178,134),'skeleton':(58,178,132)}
for n in BE:P[n]={}
# 冒险者：一张比例完整的全身像（f_*.png，手臂张开 45 度），切成身体和两条手臂三层，坐标按 600×900 的格子写
# cx 中线、gy 地面、k 每格多少画布点；arm 是手臂范围，cut 是和身体相接的那条线，S/E/H 肩肘手
# 格子按 600×900 写，图是 3:4，所以 x 乘 1.125 换成等宽等高的格子
X=1.125
F={
'knight':dict(cx=305,gy=855,k=.145,neck=300,waist=490,hip=620,top=60,
 L=dict(arm=[(168,300),(228,300),(252,325),(252,380),(224,400),(214,420),(200,470),(165,545),(150,600),(60,600),(60,500),(130,420)],cut=[(228,300),(252,325),(252,380),(224,400)],S=(212,350),E=(165,448),H=(112,545)),
 R=dict(arm=[(430,300),(372,300),(348,325),(348,380),(376,400),(386,420),(400,470),(440,545),(450,600),(540,600),(540,500),(470,420)],cut=[(372,300),(348,325),(348,380),(376,400)],S=(388,350),E=(435,448),H=(490,545))),
'mage':dict(cx=292,gy=880,k=.145,neck=348,waist=485,hip=600,top=35,
 L=dict(arm=[(188,440),(240,456),(238,490),(222,520),(200,560),(170,600),(85,600),(85,510)],cut=[(188,440),(240,456),(238,490)],S=(214,455),E=(175,505),H=(125,562)),
 R=dict(arm=[(396,440),(345,456),(346,490),(362,520),(385,560),(415,600),(500,600),(500,510)],cut=[(396,440),(345,456),(346,490)],S=(370,455),E=(410,505),H=(460,562))),
'cleric':dict(cx=292,gy=875,k=.145,neck=328,waist=460,hip=580,top=32,
 L=dict(arm=[(205,350),(238,345),(238,420),(222,455),(205,500),(190,550),(160,575),(95,575),(95,490)],cut=[(238,345),(238,420),(222,455)],S=(222,385),E=(175,462),H=(132,535)),
 R=dict(arm=[(380,350),(348,345),(348,420),(362,455),(380,500),(395,550),(430,575),(490,575),(490,490)],cut=[(348,345),(348,420),(362,455)],S=(364,385),E=(412,462),H=(452,535)))}
import copy
for n in NEW:
    F[n]=copy.deepcopy(F['mage' if n in SK else 'knight'])
    if n not in SK:
        for q,sg in(('L',-1),('R',1)):F[n][q]['arm']=[(x+sg*(16 if (x<170 if sg<0 else x>420) else 0) if y<440 else x,y-(8 if y==300 else 0)) for x,y in F[n][q]['arm']]
for f in F.values():
    f['cx']*=X
    for q in'LR':
        for k,v in f[q].items():f[q][k]=[(x*X,y) for x,y in v] if isinstance(v,list) else (v[0]*X,v[1])
def figure(n,it):
    from PIL import ImageDraw
    f=F[n];im=np.array(Image.open(f'{D}/f_{n}.png').convert('RGBA'));im[...,3]=np.where(im[...,3]>150,255,0);l,_=nd.label(im[...,3]>0);sz=nd.sum(im[...,3]>0,l,range(1,l.max()+1));im[...,3]=np.where(np.isin(l,1+np.where(sz>sz.max()*.001)[0]),im[...,3],0)
    h,w=im.shape[:2];sx,sy=w/(600*X),h/900;yy,xx=np.mgrid[:h,:w];mk={}
    for s in'LR':
        q=Image.new('L',(w,h));ImageDraw.Draw(q).polygon([(x*sx,y*sy) for x,y in f[s]['arm']],fill=1);mk[s]=np.array(q)>0
    body=~(mk['L']|mk['R']);meta={k:f[k] for k in('cx','gy','k','neck','waist','hip','top')}
    for s in'LR':  # 相接处两层各多留一点，转动时不漏缝
        c=Image.new('L',(w,h));ImageDraw.Draw(c).line([(x*sx,y*sy) for x,y in f[s]['cut']],fill=1,width=18);c=np.array(c)>0;body|=c;mk[s]|=c;meta[s]={k:f[s][k] for k in('S','E','H','cut')}
    for q,m in(('body',body),('armL',mk['L']),('armR',mk['R'])):
        c=im.copy();c[...,3]=np.where(m,c[...,3],0);ys,xs=np.where(c[...,3]>0);x0,x1,y0,y1=max(0,xs.min()-3),xs.max()+4,max(0,ys.min()-3),ys.max()+4;c=Image.fromarray(bleed(c[y0:y1,x0:x1].copy()));dw,dh=(x1-x0)/sx*f['k'],(y1-y0)/sy*f['k'];W,H=round(dw*K),round(dh*K)
        r=np.array(c.convert('RGB').resize((W,H),Image.LANCZOS));al=np.array(c.split()[3].resize((W,H),Image.BOX));it.append((q,Image.fromarray(np.dstack([r,al])),dw,dh));meta[q]=[round(x0/sx,2),round(y0/sy,2),round((x1-x0)/sx,2),round((y1-y0)/sy,2)]
    return meta
def ramp(im,a,b):
    g=np.array(im.convert('L')).astype(float);lo,hi=np.percentile(g,4),np.percentile(g,96);t=np.clip((g-lo)/(hi-lo+1e-6),0,1)[...,None];h=lambda c:np.array([int(c[i:i+2],16) for i in(1,3,5)]);return Image.fromarray((h(a)*(1-t)+h(b)*t).astype(np.uint8))
def portrait(n,im,S=34):  # 列表里用的小头像
    im=im.crop(im.getbbox());k=S/max(im.size);im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS);q=np.array(im);a=q[...,3]>110;c=Image.fromarray(q[...,:3]).quantize(20,method=Image.Quantize.MEDIANCUT,kmeans=2,dither=0).convert('RGB');t=np.zeros((S+2,S+2,4),np.uint8);y=S+1-im.height;x=(S+2-im.width)//2;t[y:y+im.height,x:x+im.width]=np.dstack([np.array(c),a*255]);o=nd.binary_dilation(t[...,3]>0)&(t[...,3]==0);t[o]=[13,11,30,255];Image.fromarray(t).save(f'assets/i_p_{n}.png')
def beast(n):
    im=np.array(Image.open(f'{D}/m_{n}.png').convert('RGBA'));h0,w0=im.shape[:2]
    if n=='jelly':  # 空腔中间被抠空了，补上
        m=im[...,3]>200;f=nd.binary_fill_holes(nd.binary_closing(m,iterations=6));hole=f&~m&(np.arange(w0)[None,:]>w0*.33);hole=nd.binary_opening(hole,iterations=4);hl,hz=nd.label(hole);hole=hl==1+np.argmax(nd.sum(hole,hl,range(1,hz+1)));hole=nd.binary_dilation(hole,iterations=30)&f;q=im[int(h0*.33),int(w0*.72)];im[hole]=[48,28,44,255]
    im[...,3]=np.where(im[...,3]>150,255,0);al=im[...,3]>0;l,_=nd.label(nd.binary_dilation(al,iterations=3));sz=nd.sum(al,l,range(1,l.max()+1));big=np.argsort(-sz)[:2]+1;cx=[np.where(l==b)[1].mean() for b in big];big=[b for _,b in sorted(zip(cx,big))];it=[];rh,ow,oh=BE[n]
    for k,b in enumerate(big):
        m=al&(l==b)
        # 附近的零碎（冰棱、孢子）归到最近的那个
        for j in range(1,l.max()+1):
            if j not in big and sz[j-1]>40 and abs(np.where(l==j)[1].mean()-[w0*.15,w0*.65][k])<w0*(.16 if k==0 else .35):m|=al&(l==j)
        ys,xs=np.where(m);c=im.copy();c[...,3]=np.where(m,255,0);c=c[ys.min():ys.max()+1,xs.min():xs.max()+1]
        if k:
            rgb=c[...,:3].astype(int);dark=(c[...,3]>0)&(rgb.sum(2)<175)&(rgb[...,0]>=rgb[...,1]);row=dark.sum(1)/c.shape[1];ok=np.where(row>.5*row.max())[0];a,z=ok[0],ok[-1];a,z=int(a+(z-a)*.2),int(a+(z-a)*.8);sc=ow/c.shape[1];need=oh/sc-c.shape[0]
            if need>0:
                mid=Image.fromarray(c[a:z]).resize((c.shape[1],int(z-a+need)),Image.NEAREST);c=np.vstack([c[:a],np.array(mid),c[z:]])
            print(n,'空腔',a,z,'拉高',round(need),'原高',c.shape[0]-round(need));H,W=c.shape[0]*sc,ow
        else:H=rh;W=rh*c.shape[1]/c.shape[0]
        c=Image.fromarray(bleed(c));w,h=round(W*K),round(H*K);r=np.array(c.convert('RGB').resize((w,h),Image.LANCZOS));A=np.array(c.split()[3].resize((w,h),Image.BOX));it.append((['rest','open'][k],Image.fromarray(np.dstack([r,A])),W,H))
    portrait(n,it[0][1]);return it
def weapon(i,f='orgB'):
    g=np.array(Image.open(D+f'/../gen/{f}.png').convert('RGBA'));s=g.shape[1]//6;x,y=i%6,i//6;g=g[y*256:y*256+256,x*256:x*256+256];g=np.pad(g,((0,0),(0,0),(0,0)));m=g[...,3]>150;g[...,3]=np.where(m,255,0);l,z=nd.label(m);m=l==1+np.argmax(nd.sum(m,l,range(1,z+1)));ys,xs=np.where(m);return g[ys.min():ys.max()+1,xs.min():xs.max()+1]
os.makedirs('assets/parts',exist_ok=True);ONLY=sys.argv[2:]
out={}
def bleed(a):  # 透明处填最近的颜色，缩小时边缘不发黑
    m=a[...,3]>0;i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);a[...,:3]=a[i[0],i[1],:3];return a
for n,ps in P.items():
    if ONLY and n not in ONLY:continue
    if n in BE or n in NEW:im=None
    else:im=np.array(Image.open(f'{D}/p_{n}.png').convert('RGBA'));im[...,3]=np.where(im[...,3]>(215 if n in('slime','eel') else 150),255,0)
    if n=='eel':q=im[...,:3].astype(float);l=q.mean(2,keepdims=True);im[...,:3]=np.clip(l+(q-l)*1.35,0,255)
    it=beast(n) if n in BE else []
    if n in CL:
        g=np.array(Image.open(D+'/../gen/icons2.png').convert('RGB')).astype(int);g=g[362:715,1086:1448];bgc=g[4,4];k=np.abs(g-bgc).sum(2)>45;l,_=nd.label(~k);B=np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]]);m=~np.isin(l,B[B>0]);l,z=nd.label(m);m=l==1+np.argmax(nd.sum(m,l,range(1,z+1)));sw=np.dstack([g,np.where(m,255,0)]).astype(np.uint8);ys,xs=np.where(m);sw=sw[ys.min():ys.max()+1,xs.min():xs.max()+1]
    for q,(b,h) in ps.items():
        c=(sw if q=='sword' else im[b[1]:b[3],b[0]:b[2]]).copy()
        if n!='slime' and q!='body':
            l,k=nd.label(nd.binary_dilation(c[...,3]>0,iterations=4))
            if k>1:
                s=nd.sum(c[...,3]>0,l,range(1,k+1));c[...,3]=np.where(np.isin(l,[i+1 for i in range(k) if s[i]>max(s)*.02]),c[...,3],0)
        c=Image.fromarray(bleed(c));H=round(h*K);W=round(c.width*H/c.height)
        r=np.array(c.convert('RGB').resize((W,H),Image.LANCZOS));al=np.array(c.split()[3].resize((W,H),Image.BOX))
        it.append((q,Image.fromarray(np.dstack([r,al])),W/K,h))
    if n in CL:
        g=Image.open(f'{D}/f_{n}.png').convert('RGBA');w,h=g.size;portrait(n,g.crop((int(w*.16),0,int(w*.84),int(h*(F[n]['neck']+70)/900))))
        for q,c,h in(('sword',sw,50),('great',weapon(14),66),('dagger',weapon(15),34),*([('hammer',weapon(20,'orgC'),62)] if n in('hammerer','hero') else []),*([('knife',weapon(21,'orgC'),36)] if n=='assassin' else [])):
            c=Image.fromarray(bleed(c.copy()));H=round(h*K);W=round(c.width*H/c.height);r=np.array(c.convert('RGB').resize((W,H),Image.LANCZOS));al=np.array(c.split()[3].resize((W,H),Image.BOX));it.append((q,Image.fromarray(np.dstack([r,al])),W/K,h))
    fm=figure(n,it) if n in F else None
    if n in CL:
        f,i,*cc=CL[n];a=Image.open(f'{D}/{f}.png').convert('RGBA');z=Image.new('RGBA',a.size,(27,23,64,255));z.alpha_composite(a);a=z.convert('RGB');a=ramp(a,*cc[:2]) if cc else a;it.append(('lin',a.resize((344,206),Image.LANCZOS).convert('RGBA'),0,0))
        o=Image.open(f'{D}/c_outer.png').convert('RGB');w,h=o.size;o=ramp(o.crop((0,0,w//3,h)),*cc[2:]).resize((w//3,h)) if cc else o;it.append(('out',o.crop((w*i//3+12,10,w*(i+1)//3-12,h-10)).resize((220,206),Image.LANCZOS).convert('RGBA'),0,0))
    it.sort(key=lambda t:-t[1].height);S=1024;A=np.zeros((S,S,4),np.uint8);x=y=6;rh=0;R={}
    for q,c,w,h in it:
        if x+c.width+6>S:x=6;y+=rh+12;rh=0
        pd=np.pad(np.array(c),((5,5),(5,5),(0,0)),mode='edge')
        if h:pd[:5,:,3]=pd[-5:,:,3]=pd[:,:5,3]=pd[:,-5:,3]=0
        A[y-5:y+c.height+5,x-5:x+c.width+5]=pd;R[q]=[x,y,c.width,c.height,round(w,2),round(h,2)];x+=c.width+12;rh=max(rh,c.height)
    used=y+rh+6;T=min(t for t in(256,512,1024) if t>=used);A=A[:T]
    px=A[A[...,3]>200][:,:3];rng=np.random.default_rng(1);s=px[rng.choice(len(px),60000)].reshape(200,300,3)
    pal=np.array(Image.fromarray(s).quantize(30,method=Image.Quantize.MEDIANCUT,kmeans=3).getpalette()[:90]).reshape(-1,3)
    b=Image.fromarray(A);b.save(f'assets/a_{n}.webp',quality=93,method=6);out[n]={'s':[S,T],'r':R,'pal':[('%02x%02x%02x'%tuple(c)) for c in pal]};print(n,T,used)
    if fm:out[n]['f']=fm
    json.dump(out[n],open(f'assets/parts/{n}.json','w'))
import glob
if not ONLY:json.dump({os.path.basename(f)[:-5]:json.load(open(f)) for f in sorted(glob.glob('assets/parts/*.json'))},open('assets/parts.json','w'))
