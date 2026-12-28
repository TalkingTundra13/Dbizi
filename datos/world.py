"""Alrededores (relieve y costa a 45 km) y mapamundi (Natural Earth, dominio público) -> app/src/world.json
Uso: python world.py <carpeta con e_*.png y ne_*.json> <city.json> <world.json>"""
import json,sys,math
from pathlib import Path
import numpy as np
from PIL import Image
from shapely.geometry import shape,box,Polygon,MultiPolygon
from shapely.ops import unary_union
from shapely import make_valid
R,CI,OUT=map(Path,sys.argv[1:4]);C=json.load(open(CI));KX,KY,LA,LO=C["kx"],C["ky"],C["lat0"],C["lon0"]
X0,Z0,X1,Z1=C["x0"],C["z0"],C["x1"],C["z1"];n=2**11
tx=range(1009,1017);ty=range(746,754)
def rd(p):a=np.asarray(Image.open(p).convert("RGB")).astype(float);return a[...,0]*256+a[...,1]+a[...,2]/256-32768
D=np.vstack([np.hstack([rd(R/f"e_{x}_{y}.png")for x in tx])for y in ty])
def dem(x,z):
    la=LA-z/KY;lo=LO+x/KX;fx=((lo+180)/360*n-tx[0])*256;fy=((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-ty[0])*256
    return D[min(max(int(fy),0),D.shape[0]-1),min(max(int(fx),0),D.shape[1]-1)]
S=45000
def axis(a,b):
    out=[];s=170.0;v=0.0
    while v<S:v+=s;s=min(720,s*1.055);out.append(v)
    k=round((b-a)/150);return[round(a-q)for q in out[::-1]]+[a+(b-a)*i/k for i in range(k+1)]+[round(b+q)for q in out]
ax,az=axis(X0,X1),axis(Z0,Z1);H=np.array([[dem(x,z)for x in ax]for z in az])
def blur(a):p=np.pad(a,1,mode="edge");return(p[1:-1,1:-1]*2+p[:-2,1:-1]+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:])/6
H=blur(H)
for j,z in enumerate(az):
    for i,x in enumerate(ax):
        o=max(X0-x,x-X1,Z0-z,z-Z1,0);t=min(1,max(0,(S-o)/12000));H[j,i]=(max(H[j,i],2.2)*t+2.2*(1-t))if H[j,i]>.5 else .4
# costa: contorno del relieve > 0,5 m, limpio de motas
step=70;w=int((ax[-1]-ax[0])/step);h=int((az[-1]-az[0])/step)
G=blur(np.array([[dem(ax[0]+(i+.5)*step,az[0]+(j+.5)*step)for i in range(w)]for j in range(h)]))>.5
rows=[]
for j in range(h):
    i=0
    while i<w:
        if G[j,i]:
            k=i
            while k<w and G[j,k]:k+=1
            rows.append(box(ax[0]+i*step,az[0]+j*step,ax[0]+k*step,az[0]+(j+1)*step+.5));i=k
        else:i+=1
land=unary_union(rows).buffer(40).buffer(-40)
def polys(g):return[g]if g.geom_type=="Polygon"else[p for q in getattr(g,"geoms",[])for p in polys(q)]
def enc(r,s,ox=0,oz=0):
    o=[];px=pz=0
    for x,z in list(r.coords)[:-1]:
        a,b=round((x-ox)/s),round((z-oz)/s)
        if o and a==px and b==pz:continue
        o+=[a-px,b-pz];px,pz=a,b
    return o
near=[[enc(q,10)for q in[p.exterior]+[i for i in p.interiors if Polygon(i).area>3e5]]for p in polys(land.simplify(45))if p.area>4e4]
# países: detalle fino en el oeste de Europa y medio en el resto
W=lambda g:[(lambda r:r)(g)]
F=lambda f:json.load(open(R/f,encoding="utf8"))["features"]
fine=box(-13,35,12,52);res=[];lab=[]
def add(g,p,tol,mn):
    for q in polys(make_valid(g)):
        if q.area<mn:continue
        q=q.simplify(tol)
        if q.is_empty or q.geom_type!="Polygon":continue
        f=lambda r:Polygon([((x-LO)*KX,-(y-LA)*KY)for x,y in r.coords]).exterior
        res.append([p]+[enc(f(r),100)for r in[q.exterior]+[i for i in q.interiors if Polygon(i).area>.02]])
for f in F("ne_10m_admin_0_countries.json"):
    g=make_valid(shape(f["geometry"])).intersection(fine)
    if not g.is_empty:add(g,(8 if f["properties"]["ADM0_A3"]in("ESP","FRA")else f["properties"]["MAPCOLOR7"]),.006,.0008)
for f in F("ne_50m_admin_0_countries.json"):
    P=f["properties"];g=make_valid(shape(f["geometry"]));d=g.difference(fine)
    if not d.is_empty:add(d,(8 if P["ADM0_A3"]in("ESP","FRA")else P["MAPCOLOR7"]),.03,.02)
    if P["LABELRANK"]<=4 or P["ADM0_A3"]=="PRT":lab.append([P["NAME_ES"],round(P["LABEL_X"],2),round(P["LABEL_Y"],2),P["LABELRANK"]])
json.dump({"ax":[round(v,1)for v in ax],"az":[round(v,1)for v in az],"h":[round(v)for v in H.flatten()],"near":near,"world":res,"labels":lab},open(OUT,"w",encoding="utf8"),separators=(",",":"),ensure_ascii=False)
print(len(ax),len(az),"cerca",len(near),"paises",len(res),"puntos",sum(len(r)//2 for p in res for r in p[1:]),"rotulos",len(lab),OUT.stat().st_size//1024,"KB",[l for l in lab if l[0]in("España","Francia","Japón")])
