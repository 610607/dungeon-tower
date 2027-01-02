# 透明底的 6×4 图标表 → 器官（5 帧）、牌、刻印、杂物。python3 tools/icons7.py <表的目录>
import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
D=sys.argv[1]
src=open('tools/organs.py').read();ns={'np':np,'Image':Image,'nd':nd};exec(src[src.index('def bake'):src.index("N=['firegland'")],ns);bake=ns['bake']
def cut(f,i):
    g=np.array(Image.open(f'{D}/{f}.png').convert('RGBA'));W,H=g.shape[1]/6,g.shape[0]/4;x,y=i%6,i//6;g=g[int(y*H):int((y+1)*H),int(x*W):int((x+1)*W)];m=g[...,3]>140
    l,z=nd.label(nd.binary_dilation(m,iterations=3));s=nd.sum(m,l,range(1,z+1));m&=np.isin(l,[q+1 for q in range(z) if s[q]>max(s)*.006]);g[...,3]=m*255;ys,xs=np.where(m);a=g[ys.min():ys.max()+1,xs.min():xs.max()+1]
    i2=nd.distance_transform_edt(a[...,3]==0,return_distances=False,return_indices=True);a[...,:3]=a[i2[0],i2[1],:3];return Image.fromarray(a)
def one(im,n,S):
    st=bake(im,'_t',S);C=S+8;q=st.crop((2*C,0,3*C,C));q.crop(q.getbbox()).save(f'assets/i_{n}.png')
A='fire_back fire_all fire_mine ember ember_pierce ember_all oil2 oil_pierce oil_back oil2_all oil_hand oil2_pipe oil_mine frost frost_pierce frost_back frost1_pipe ice water water_pierce spike spike2 shell grease'.split()
B='film thornw bed spore spore_pierce food heart sac sac_pierce sac_hand sac_all node cyst innate great dagger potion vial stove'.split()
for f,N in(('orgA',A),('orgB',B)):
    for i,n in enumerate(N):bake(cut(f,i),n,40)
for i,n in enumerate(['minebag','chest','chest2']):one(cut('orgB',19+i),n,34 if i else 20)
one(cut('orgB',23),'shop',28)
for i,n in enumerate('absorb clean kiln engine core maw thorn slow rage quake feed blood hardy rime wet surge loop bloom root plate fury bone'.split()):one(cut('seal',i),'s_'+n,30)
for i,n in enumerate('water thaw film thorn spore food grease kindle over swap ram quake purge pour bleed seed boom hit'.split()):one(cut('card',i),'c_'+n,34)
for i,n in enumerate('frost bag deck tend fight cup'.split()):one(cut('card',18+i),n if i else 'c_frost',28 if i else 34)
import os;os.remove('assets/o__t.png')
