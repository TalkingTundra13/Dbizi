"""Convierte los datos de OpenStreetMap y el relieve en app/src/city.json
Uso: python bake.py <carpeta con osm.json y t_*.png> <salida.json>"""
import json,sys,math,random
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from shapely.geometry import Polygon,LineString,box,Point,MultiLineString
from shapely.ops import unary_union,polygonize,linemerge
from shapely import make_valid
raw=Path(sys.argv[1]);out=Path(sys.argv[2]);random.seed(4)
LAT0,LON0=43.312,-1.974;KX=111320*math.cos(math.radians(LAT0));KY=110950
def P(lat,lon):return((lon-LON0)*KX,-(lat-LAT0)*KY)
S,W,N,E=43.246,-2.050,43.337,-1.914
x0,z0=P(N,W);x1,z1=P(S,E);B=box(x0,z0,x1,z1)
els=json.load(open(raw/"osm.json",encoding="utf8"))["elements"]
def pts(g):return[P(p["lat"],p["lon"])for p in g if p]
def polys(g):
    if g.is_empty:return[]
    if g.geom_type=="Polygon":return[g]
    return[q for h in getattr(g,"geoms",[])for q in polys(h)]
def lines(g):
    if g.is_empty:return[]
    if g.geom_type=="LineString":return[g]
    return[q for h in getattr(g,"geoms",[])for q in lines(h)]
def area(e):
    try:
        if e["type"]=="way":
            p=pts(e["geometry"]);return make_valid(Polygon(p))if len(p)>3 and p[0]==p[-1] else None
        o=[LineString(pts(m["geometry"]))for m in e["members"]if m.get("role")in("outer","")and len([p for p in m.get("geometry",[])if p])>1]
        i=[LineString(pts(m["geometry"]))for m in e["members"]if m.get("role")=="inner"and len([p for p in m.get("geometry",[])if p])>1]
        g=unary_union(list(polygonize(unary_union(o))))
        return g.difference(unary_union(list(polygonize(unary_union(i)))))if i else g
    except Exception:return None
# relieve
z=14;n=2**z;T={}
def dem(lat,lon):
    fx=(lon+180)/360*n;fy=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n;k=(int(fx),int(fy))
    if k not in T:
        a=np.asarray(Image.open(raw/f"t_{k[0]}_{k[1]}.png").convert("RGB")).astype(float);T[k]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    return T[k][int((fy%1)*256),int((fx%1)*256)]
CELL=36;gw=int((x1-x0)/CELL)+1;gh=int((z1-z0)/CELL)+1
H=np.array([[dem(N-(N-S)*j/(gh-1),W+(E-W)*i/(gw-1))for i in range(gw)]for j in range(gh)])
def blur(a,k):
    for _ in range(k):
        p=np.pad(a,1,mode="edge");a=(p[1:-1,1:-1]*2+p[:-2,1:-1]+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:])/6
    return a
# tierra: la costa OSM deja la tierra a la izquierda
coast=[LineString(pts(e["geometry"]))for e in els if e["type"]=="way"and e.get("tags",{}).get("natural")=="coastline"]
coast=[l for l in lines(unary_union(coast).intersection(B))]
cells=list(polygonize(unary_union(coast+[B.exterior])));print("celdas",[(int(c.area/1e4),)for c in cells])
def island(c):  # voto por la orientacion original de la costa
    v=0
    for l in coast:
        q=list(l.coords)
        for a,b in zip(q,q[1:]):
            L=math.dist(a,b)
            if L<.5:continue
            m=((a[0]+b[0])/2,(a[1]+b[1])/2);d=((b[0]-a[0])/L,(b[1]-a[1])/L)
            # z crece hacia el sur: la izquierda es (dy,-dx)
            for s in(1,-1):
                if c.contains(Point(m[0]+s*d[1]*.3,m[1]-s*d[0]*.3)):v+=s*L
    return v>0
land=unary_union([c for c in cells if island(c)])
water=unary_union([g for e in els if(t:=e.get("tags",{})).get("natural")=="water"or t.get("waterway")=="riverbank"for g in[area(e)]if g is not None])
# el agua cercana al mar es un hueco por el que se ve el mar; los ríos del interior se pintan
sea_z=P(43.297,0)[1];lake=water.buffer(0).intersection(box(x0,sea_z,x1,z1))
land=land.difference(water.buffer(0).intersection(box(x0,z0,x1,sea_z))).buffer(0)
lim=[]
for e in els:
    if e["type"]=="relation"and e.get("tags",{}).get("boundary")=="administrative"and e["tags"].get("name")=="Lasarte-Oria":
        for m in e["members"]:
            run=[]
            for p in m.get("geometry",[])+[None]:
                if p:run.append(P(p["lat"],p["lon"]))
                else:
                    if len(run)>1:lim.append(LineString(run))
                    run=[]
soon=unary_union([c for c in polygonize(unary_union(lines(unary_union(lim).intersection(B))+[B.exterior]))if c.contains(Point(P(43.2684,-2.0194)))])
assert soon.area>1e6,"falta Lasarte-Oria"
im=Image.new("L",(gw,gh),0);d=ImageDraw.Draw(im)
for p in polys(land):
    d.polygon([((x-x0)/(x1-x0)*(gw-1),(y-z0)/(z1-z0)*(gh-1))for x,y in p.exterior.coords],fill=1)
    for h in p.interiors:d.polygon([((x-x0)/(x1-x0)*(gw-1),(y-z0)/(z1-z0)*(gh-1))for x,y in h.coords],fill=0)
M=np.asarray(im).astype(float)
H=np.maximum(blur(np.clip(H,0,None),3),2.2);H=np.where(M>0,H,0.6);H=np.where(M>0,H,np.minimum(H,.6))
def R(ring,s=1.0):
    q=list(ring.simplify(s).coords)if s else list(ring.coords)
    o=[];px=py=0
    for x,y in q:
        a,b=round((x-x0)*2),round((y-z0)*2);o+=[a-px,b-py];px,py=a,b
    return o
def PG(g,s=1.5,amin=60):
    r=[]
    for p in polys(g.intersection(B)):
        if p.area<amin:continue
        r.append([R(p.exterior,s)]+[R(h,s)for h in p.interiors if Polygon(h).area>amin])
    return r
G={"wood":[],"grass":[],"beach":[],"pitch":[],"ind":[],"plaza":[]};roads=[];bl=[]
RW={"motorway":(5,16),"trunk":(5,14),"primary":(4,13),"secondary":(4,12),"tertiary":(3,10),"unclassified":(2,7),"residential":(2,8),"living_street":(2,7),"pedestrian":(1,6),"motorway_link":(4,8),"trunk_link":(4,8),"primary_link":(4,8),"secondary_link":(4,8),"cycleway":(6,3),"service":(0,4.5),"footway":(0,2.2)}
for e in els:
    t=e.get("tags",{})
    if"building"in t:
        g=area(e)
        if g is None:continue
        for p in polys(g):
            if p.area<35 or not B.contains(p.centroid):continue
            nm=t.get("name","");a=p.area;h=None
            try:h=float(t["height"].replace("m",""))
            except Exception:
                try:h=float(t["building:levels"])*3.1+1
                except Exception:pass
            cx,cz=p.centroid.x,p.centroid.y
            if h is None:
                u=random.random();h=(5+u*3)if a<130 else(10+u*7)if a<350 else(15+u*7)if a<1800 else 11+u*4
                if t["building"]in("garage","garages","shed","roof","hut","greenhouse"):h=3.5
            q=p.simplify(1.2)
            if q.geom_type!="Polygon"or len(q.exterior.coords)<4:continue
            q=Polygon(q.exterior);co=list(q.exterior.coords)
            if q.exterior.is_ccw:co=co[::-1]
            k=1 if"Kursaal"in nm else 2 if t["building"]in("church","cathedral","chapel")else 3 if t["building"]in("industrial","warehouse","retail","school","university","hospital")else 0
            bl.append([round(min(h,75)*2),k]+R(LineString(co[:-1]),0));
        continue
    if"highway"in t and e["type"]=="way":
        if t.get("area")=="yes":
            if(g:=area(e))is not None:G["plaza"].append(g)
            continue
        if t.get("tunnel")in("yes","building_passage"):continue
        c,w=RW[t["highway"]]
        for l in lines(LineString(pts(e["geometry"])).intersection(B)):
            if l.length>6:roads.append([c,w*2]+R(l,.8))
        continue
    if t.get("railway")=="rail"and e["type"]=="way"and t.get("tunnel")!="yes":
        for l in lines(LineString(pts(e["geometry"])).intersection(B)):roads.append([7,6]+R(l,.8))
        continue
    k=None
    if t.get("natural")in("wood","scrub")or t.get("landuse")=="forest":k="wood"
    elif t.get("leisure")in("park","garden","golf_course")or t.get("landuse")in("grass","meadow","recreation_ground"):k="grass"
    elif t.get("natural")in("beach","sand"):k="beach"
    elif t.get("leisure")in("pitch","stadium"):k="pitch"
    elif t.get("landuse")=="industrial":k="ind"
    if k and(g:=area(e))is not None:G[k].append(g)
G={k:unary_union([make_valid(g)for g in v])for k,v in G.items()}
G["wood"]=G["wood"].intersection(land);G["grass"]=G["grass"].intersection(land).difference(G["wood"])
# arboles fuera de calles y edificios
def ring(o):
    x=y=0;r=[]
    for i in range(0,len(o),2):x+=o[i];y+=o[i+1];r.append((x/2+x0,y/2+z0))
    return r
block=Image.new("L",(int(x1-x0)//2+2,int(z1-z0)//2+2),0);bd=ImageDraw.Draw(block)
sc=lambda r:[((x-x0)/2,(y-z0)/2)for x,y in r]
for b in bl:bd.polygon(sc(ring(b[2:])),fill=1);bd.line(sc(ring(b[2:])),fill=1,width=4)
for r in roads:bd.line(sc(ring(r[2:])),fill=1,width=int(r[1]/4+3))
trees=[]
for g,den in((G["wood"],2300),(G["grass"],2000)):
    for p in polys(g):
        a,b,c,dd=p.bounds
        for _ in range(int(p.area/den+random.random())):
            for _ in range(6):
                x,y=random.uniform(a,c),random.uniform(b,dd)
                if x0<x<x1 and z0<y<z1 and p.contains(Point(x,y))and not block.getpixel((int((x-x0)/2),int((y-z0)/2))):
                    trees+=[round(x-x0),round(y-z0)];break
J={"lat0":LAT0,"lon0":LON0,"kx":KX,"ky":KY,"x0":x0,"z0":z0,"x1":x1,"z1":z1,"gw":gw,"gh":gh,"h":[int(round(v*10))for v in H.flatten()],
"land":PG(land,1.2,30),"lake":PG(lake,1.2,30),"soon":PG(soon,3,30),"roads":sorted(roads,key=lambda r:r[0]),"b":bl,"trees":trees,**{k:PG(v)for k,v in G.items()}}
out.write_text(json.dumps(J,separators=(",",":")));print(gw,gh,"edif",len(bl),"calles",len(roads),"arboles",len(trees)//2,"KB",out.stat().st_size//1024,"tierra%",round(land.area/B.area,2),"hmax",H.max())
im=Image.new("RGB",(1160,int(1160*(z1-z0)/(x1-x0))),"#4cc9f0");d=ImageDraw.Draw(im);k=1160/(x1-x0)
for key,col in(("land","#fff1d6"),("grass","#a7e163"),("wood","#4fb35b"),("beach","#ffd166")):
    for p in J[key]:
        d.polygon([((x-x0)*k,(y-z0)*k)for x,y in ring(p[0])],fill=col)
for b in bl:d.polygon([((x-x0)*k,(y-z0)*k)for x,y in ring(b[2:])],fill="#ef476f")
im.save(raw/"prev.png")
