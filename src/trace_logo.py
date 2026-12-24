# Contorno da logo oficial -> shape.json (3D) e aira-eyes.png (imagem reserva)
import sys,json,cv2,numpy as np
src,site=sys.argv[1:3]
im=cv2.imdecode(np.fromfile(src,np.uint8),cv2.IMREAD_UNCHANGED);print(im.shape)
if im.ndim==3 and im.shape[2]==4:
  a=im[...,3:]/255.;im=(im[...,:3]*a+255*(1-a)).astype(np.uint8)
g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
S=3;K=1254/im.shape[1]*.591
big=(cv2.GaussianBlur(cv2.resize(g,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC),(0,0),2.2)<100).astype(np.uint8)
cs,h=cv2.findContours(big,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE);h=h[0]
A=lambda c:cv2.contourArea(c)/S/S
outer=[i for i in range(len(cs)) if h[i][3]<0 and A(cs[i])>2000]
al=np.vstack([cs[i][:,0] for i in outer])/S;lo,hi=al.min(0),al.max(0);C=(lo+hi)/2;print('bbox',lo,hi)
def sm(p,step=1.8):
  p=np.array(p,float);q=np.vstack([p,p[:1]]);s=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
  n=int(s[-1]/step);t=np.arange(n)*s[-1]/n
  r=np.c_[np.interp(t,s,q[:,0]),np.interp(t,s,q[:,1])]
  a=r-np.roll(r,4,0);b=np.roll(r,-4,0)-r
  ang=np.degrees(np.arccos(np.clip((a*b).sum(1)/np.hypot(*a.T)/np.hypot(*b.T),-1,1)))
  cor=[i for i in range(n) if ang[i]>50 and ang[i]==ang[np.arange(i-4,i+5)%n].max()]
  d=np.array([min([min(abs(i-j),n-abs(i-j)) for j in cor] or [9]) for i in range(n)])
  k=np.clip(d/4,0,1)[:,None];o=r.copy()
  for _ in range(5):o=o+k*.5*((np.roll(o,1,0)+np.roll(o,-1,0))/2-o)
  return o.round(2).tolist()
U=lambda c:(c.reshape(-1,2)/S-C)*K
out=[]
for i in outer:
  hs=sorted([cs[j] for j in range(len(cs)) if h[j][3]==i and A(cs[j])>40],key=A)[::-1]
  print(A(cs[i]),[round(A(t)) for t in hs])
  if A(hs[0])>5000:
    hole=hs[0][:,0];eye=hs[0];x0,y0,w,hh=cv2.boundingRect(eye)
    hull=cv2.convexHull(eye)
    # íris: pontos do contorno que se afastam da pálpebra, ajustados a um círculo
    inside=np.array([cv2.pointPolygonTest(hull,(float(u),float(v)),True) for u,v in hole])
    p=hole[inside>6*S].astype(float)
    M=np.c_[2*p,np.ones(len(p))];s=np.linalg.lstsq(M,(p**2).sum(1),rcond=None)[0];r=np.sqrt(s[2]+s[0]**2+s[1]**2)
    res=np.abs(np.hypot(*(p-s[:2]).T)-r).max()/S;c=(s[:2]/S-C)*K
    dots=[t for t in hs[1:] if np.hypot(*(t[:,0].mean(0)-s[:2]))<r];d=U(dots[0]);m,dr=cv2.minEnclosingCircle(d.astype(np.float32))
    e=dict(o=sm(U(cs[i])),h=[sm(U(hull))],pupil=[*c.round(2).tolist(),round(r/S*K,2)],dot=[*np.round(m,2).tolist(),round(dr,2)])
    print('iris',e['pupil'],'erro',res,'brilho',e['dot'])
  else:e=dict(o=sm(U(cs[i])),h=[sm(U(t),1.2) for t in hs])
  print(len(e['o']),[len(t) for t in e['h']]);out.append(e)
json.dump(out,open('shape.json','w'),separators=(',',':'))
# conferência: preenchimento do traçado sobre a original
f=4;q=lambda l:((np.array(l)/K+C)*f).round().astype(np.int32)
v=np.zeros((g.shape[0]*f//2,g.shape[1]*f//2),np.uint8);q=lambda l:((np.array(l)/K+C)*2*8).round().astype(np.int32)
for e in out:
  cv2.fillPoly(v,[q(e['o'])]+[q(t) for t in e['h']],1,shift=3)
  if 'pupil' in e:
    b=np.zeros_like(v);x,y,r=e['pupil'];cv2.circle(b,tuple(q([x,y]).tolist()),int(r/K*16),1,-1,shift=3)
    hh=np.zeros_like(v);cv2.fillPoly(hh,[q(e['h'][0])],1,shift=3);b&=hh
    x,y,r=e['dot'];cv2.circle(b,tuple(q([x,y]).tolist()),int(r/K*16),0,-1,shift=3);v|=b
o=(cv2.resize(g,(v.shape[1],v.shape[0]),interpolation=cv2.INTER_CUBIC)<100).astype(np.uint8)
print('IoU',(v&o).sum()/(v|o).sum())
pad=12;a=np.clip((150-g.astype(float))/110,0,1);x0,y0=(lo-pad).astype(int);x1,y1=(hi+pad).astype(int)
a=(a[y0:y1,x0:x1]*255).astype(np.uint8);a=cv2.resize(a,(800,round(800*a.shape[0]/a.shape[1])),interpolation=cv2.INTER_AREA)
cv2.imwrite(site+'/aira-eyes.png',np.dstack([np.full_like(a,255)]*3+[a]),[cv2.IMWRITE_PNG_COMPRESSION,9]);print('png',a.shape[::-1])
cv2.imwrite('chk_logo.png',np.dstack([v*255,o*255,o*255])[700:2000])
