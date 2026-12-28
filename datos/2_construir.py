"""Convierte los datos en bruto (raw/) en los JSON ligeros que lee la app (app/*.json).
Uso: python3 2_construir.py <carpeta_raw> <carpeta_app>
Coordenadas locales en metros: x = este, z = sur, origen en ORIG."""
import json,sys,math,io,os,urllib.request,hashlib,re
import numpy as np, shapely
from shapely.geometry import shape,box,Polygon,LineString,Point
from shapely.ops import unary_union,transform,substring
from shapely import STRtree
from scipy import ndimage as nd
from PIL import Image
RAW,OUT=sys.argv[1:3]
ORIG=(-1.9735,43.3235); KX=111320*math.cos(math.radians(ORIG[1])); KZ=111100
BB=(-2.032,43.281,-1.908,43.334)
def loc(lon,lat): return (np.asarray(lon)-ORIG[0])*KX,-(np.asarray(lat)-ORIG[1])*KZ
def prj(g): return transform(lambda x,y,z=None:loc(x,y),g)
x0,z1=map(float,loc(BB[0],BB[1])); x1,z0=map(float,loc(BB[2],BB[3])); AREA=box(x0,z0,x1,z1)
def L(t):
    for f in json.load(open(f'{RAW}/{t}.geojson'))['features']:
        g=shape(f['geometry'])
        if t in('water','land'):
            g=(g if g.is_valid else g.buffer(0)).intersection(box(BB[0]-.004,BB[1]-.004,BB[2]+.004,BB[3]+.004))
        if not g.is_empty: yield f['properties'],prj(g)
def polys(g): return [q for q in getattr(g,'geoms',[g]) if q.geom_type=='Polygon' and q.area>.5]
def lines(g): return [q for q in getattr(g,'geoms',[g]) if q.geom_type=='LineString' and q.length>1]
def nm(p):
    n=p.get('names'); return n['primary'] if n else None
def flat(c,k=1): return [int(round(v*k)) if k==1 else round(v,1) for q in c for v in q[:2]]
def write(name,rows):
    with open(f'{OUT}/{name}.json','w') as f: f.write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in rows)+'\n]\n')
    print(name,len(rows),os.path.getsize(f'{OUT}/{name}.json')//1024,'KB')
GROS=AREA
EST=[loc(q['lon'],q['lat']) for q in json.load(open(f'{RAW}/estaciones.json'))['data']['stations']]
EP=shapely.MultiPoint([(float(a),float(b)) for a,b in EST])
# ---- agua
W=list(L('water')); LD=list(L('land')); INF=list(L('infrastructure'))
sea=unary_union([g for p,g in W if p['class']=='ocean' or (p['class']=='river' and g.geom_type!='LineString') or (p['class']=='water' and nm(p) in('Donostia','Kirol portua'))])
breakw=unary_union([g for p,g in INF if p['class']=='breakwater'])
beach=unary_union([g for p,g in LD if p['class']=='beach' and nm(p) and re.search('Zurriola|La Concha|Ondarreta',nm(p))])
rocks=unary_union([g for p,g in LD if p['class'] in('bare_rock','shingle')])
water=sea.difference(beach).difference(breakw).buffer(0)
# ---- relieve
def dem(z,bb):
    n=2**z; tx=lambda lon:(lon+180)/360*n; ty=lambda lat:(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
    X0,Y0,X1,Y1=int(tx(bb[0])),int(ty(bb[3])),int(tx(bb[2])),int(ty(bb[1])); D=np.zeros(((Y1-Y0+1)*256,(X1-X0+1)*256))
    for x in range(X0,X1+1):
        for y in range(Y0,Y1+1):
            fn=f'{RAW}/t_{z}_{x}_{y}.png'
            if not os.path.exists(fn): open(fn,'wb').write(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png').read())
            a=np.array(Image.open(fn).convert('RGB')).astype(float); D[(y-Y0)*256:(y-Y0+1)*256,(x-X0)*256:(x-X0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    def s(x,zz):
        lon=ORIG[0]+x/KX; lat=ORIG[1]-zz/KZ
        px=((lon+180)/360*n-X0)*256-.5; py=((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n-Y0)*256-.5
        return nd.map_coordinates(D,[py,px],order=1,mode='nearest')
    return s
# El modelo de elevacion incluye tejados (Gros sale a ~20 m): se comprime la parte baja y se respeta el monte
def ground(d): return np.interp(d,[-10,0,12,22,45,75,400],[3.2,3.5,4.2,5.5,31,68,393])
S=15; nx=int((x1-x0)/S)+2; nz=int((z1-z0)/S)+2
gx,gz=np.meshgrid(x0+np.arange(nx)*S,z0+np.arange(nz)*S)
H=ground(nd.gaussian_filter(dem(14,BB)(gx,gz),1.5))
pts=shapely.points(gx,gz); shapely.prepare(water); shapely.prepare(beach); wet=shapely.contains(water,pts)
dw=shapely.distance(water,pts); H=np.minimum(H,3.6+dw*.9)
bw=shapely.contains(breakw.buffer(6),pts); H[bw]=np.minimum(H[bw],4.2)
idx=nd.distance_transform_edt(wet,return_indices=True)[1]
bz=shapely.distance(beach,pts); inb=bz<=0
H=np.where(wet,H[idx[0],idx[1]],H)
# playa: rampa desde el paseo hasta el agua
sl=np.clip((dw-4)*.036,-.2,3.4)-.15
near=np.clip(bz/14,0,1); H=np.where(inb,sl,np.where((bz<14)&~wet,H*near+(1-near)*np.minimum(H,sl),H))
swet=wet&(bz<40); H=np.where(swet,-.15-bz*.06,H)
H=np.round(H,1)
def hat(x,z):
    x,z=np.atleast_1d(x),np.atleast_1d(z)
    return nd.map_coordinates(H,[(z-z0)/S,(x-x0)/S],order=1,mode='nearest')
dl=np.where(wet,nd.distance_transform_edt(wet)*S,0); db=np.clip(bz,0,400)
write('terreno',[dict(x0=round(x0,1),z0=round(z0,1),s=S,nx=nx,nz=nz)]+[dict(h=[round(float(v),1) for v in H[i]],c=[int(min(250,v)) for v in dl[i]],b=[int(v) for v in db[i]]) for i in range(nz)])
# entorno lejano
S2=110; ox0,oz0,ox1,oz1=-12000,-5500,12500,10500
ax,az=np.meshgrid(np.arange(ox0,ox1,S2),np.arange(oz0,oz1,S2)); far=nd.gaussian_filter(dem(12,(-2.14,43.22,-1.80,43.38))(ax,az),.6)
write('entorno',[dict(x0=ox0,z0=oz0,s=S2,nx=ax.shape[1],nz=ax.shape[0])]+[[round(float(v)) if v>1.5 else -12 for v in np.where(r>1.5,np.where(r<75,ground(r),r-7),-12)] for r in far])
# ---- edificios
B=[(p,g) for p,g in L('building') if g.centroid.within(AREA) and not p.get('is_underground')]
P=[(p,g) for p,g in L('building_part') if g.centroid.within(AREA) and not p.get('is_underground')]
hasp={p['building_id'] for p,g in P if p.get('height') or p.get('num_floors')}
allg=[g for p,g in B]; tr=STRtree(allg)
roads=[(p,g) for p,g in L('segment') if p['subtype']=='road']
rn=[(nm(p),g) for p,g in roads if nm(p) and re.search('kalea|pasealekua|plaza|etorbidea|hiribidea|bidea|aldapa',nm(p))]
rt=STRtree([g for _,g in rn])
def osmh(p): return p.get('height') and not any((s.get('property') or '').endswith('height') or s['dataset']!='OpenStreetMap' for s in p['sources'])
def rnd(s): return int(hashlib.md5(s.encode()).hexdigest()[:8],16)/2**32
def height(p,g):
    """-> altura, plantas, origen (0 altura en OSM, 1 plantas en OSM, 2 estimada)"""
    n=p.get('num_floors')
    if osmh(p): return p['height'],n or round((p['height']-1.5)/3.1),0
    if n: return n*3.15+1.2,n,1
    c,a=p.get('class'),g.area; nb=[i for i in tr.query(g,predicate='dwithin',distance=.4) if allg[i] is not g and allg[i].area>60]
    r=rnd(p['id']); name=(nm(p) or '').lower(); h0=float(hat(g.centroid.x,g.centroid.y)[0])
    if c in('roof','garage','shed'): f=1
    elif a<45: f=1
    elif c in('church','chapel','religious'): return 15,1,2
    elif c in('school','college','sports_centre','sports_hall','industrial','civic','retail','kindergarten'): f=3 if a>250 else 2
    elif c in('house','detached','semidetached_house') or re.match(r'(v\.? |villa)',name): f=2+(r>.5)
    elif len(nb)>=1 and h0<14: f=5+int(r*2.99) if a>110 else 4+int(r*2)
    elif len(nb)>=1: f=4+int(r*2.5) if a>160 else 3
    elif a<330: f=3 if a>120 else 2
    else: f=5+int(r*2) if a>450 else 4
    return f*3.15+1.2,f,2
rows=[]; recs=[]
for p,g in B:
    if p['id'] in hasp: continue
    recs.append((p,g,None))
pb={p['id']:p for p,g in B}
for p,g in P:
    if p['building_id'] in hasp and (p.get('height') or p.get('num_floors')): recs.append((p,g,pb.get(p['building_id'],{})))
print('edificios',len(recs))
info=[]
for p,g,parent in recs:
    if parent is not None: h=p.get('height') or p['num_floors']*3.15+1.2; info.append((h,p.get('num_floors'),0))
    else: info.append(height(p,g))
# union de manzana por alturas parecidas -> cubiertas continuas entre medianeras
geo=[g.buffer(0) for _,g,_ in recs]; T=STRtree(geo); ga=[]
cnt=[0,0,0]
for i,((p,g,parent),(h,f,src)) in enumerate(zip(recs,info)):
    name=nm(p) or (nm(parent) if parent else None); cls=p.get('class') or (parent or {}).get('class')
    gros=geo[i].distance(EP)<170
    if gros and parent is None: cnt[src]+=1
    c=g.representative_point(); st=''
    if gros or name:
        j=rt.nearest(c); st=rn[j][0]
    for q in polys(geo[i].simplify(.25)):
        q=shapely.geometry.polygon.orient(q,1)
        pr=max(0,p.get('min_height') or 0); cs=np.array(q.exterior.coords); base=hat(cs[:,0],cs[:,1])
        y0=float(base.min())-.6; top=float(np.median(base))+h
        rs=p.get('roof_shape'); a=q.area; R=None
        pitched=(rs not in('flat','dome','onion') and parent is None and 45<a<9000 and cls not in('school','sports_centre','industrial','roof','train_station') and (rs or rnd(p['id']+'t')<.78))
        if pitched:
            near=[geo[k] for k in T.query(q,predicate='dwithin',distance=.3) if abs(info[k][0]-h)<4]
            blk=unary_union([n.buffer(.35,join_style=2) for n in near]+[q]).buffer(-.35,join_style=2)
            d=3.2 if a>90 else 2; rh=1.7
            inner=q.intersection(blk.buffer(-d,join_style=2)); slope=q.difference(inner)
            fl=lambda pt:0 if blk.boundary.distance(Point(pt))<.9 else rh
            if inner.area>4 and slope.area>4:
                def enc(pg): return [[round(v,1) for pt in ring.coords[:-1] for v in (pt[0],pt[1],fl(pt))] for ring in [pg.exterior,*pg.interiors]]
                pcs=[enc(x) for x in polys(slope)]; ins=[enc(x) for x in polys(inner)]
                # medianeras vistas: puntos del contorno con su altura
                rim=[]; ibd=inner.boundary
                for a1,b1 in zip(q.exterior.coords[:-1],q.exterior.coords[1:]):
                    seg=LineString([a1,b1]); cuts={0.,1.}
                    for r2 in inner.exterior.coords if inner.geom_type=='Polygon' else [c2 for o in polys(inner) for c2 in o.exterior.coords]:
                        if seg.distance(Point(r2))<.05: cuts.add(round(seg.project(Point(r2),normalized=True),4))
                    for t in sorted(cuts)[:-1]:
                        pt=seg.interpolate(t,normalized=True); rim+= [round(pt.x,1),round(pt.y,1),fl((pt.x,pt.y))]
                R=dict(s=pcs,i=ins,m=rim if any(rim[2::3]) else 0)
        o=dict(p=[flat(r.coords[:-1],10) for r in [q.exterior,*q.interiors]],y=round(y0+pr,1),t=round(top,1),h=round(h,1),f=f or 0,o=src,g=int(gros))
        if pr: o['e']=1
        if name:o['n']=name
        if cls:o['c']=cls
        if st:o['s']=st
        if R:o['r']=R
        if parent is not None:o['b']=1
        for k,v in(('facade_color','fc'),('roof_color','rc')):
            if p.get(k) and re.match('#[0-9A-Fa-f]{6}$',p[k]):o[v]=p[k]
        if rs in('dome','onion','pyramidal','hipped','round'):o['rs']=rs;o['rh']=p.get('roof_height') or 3
        rows.append(o)
print('Cerca de estaciones: altura OSM/plantas OSM/estimada',cnt); write('edificios',rows)
# ---- suelo: calles, parques, vias, puentes
def cuts(p,kind):
    r=[]
    for fl in p.get('road_flags') or p.get('rail_flags') or []:
        if kind in fl['values']: r.append(fl['between'] or [0,1])
    return r
def outside(g,cs):
    out=[];t=0
    for a,b in sorted(cs)+[[1,1]]:
        if a>t+1e-6: out.append(substring(g,t,a,normalized=True))
        t=max(t,b)
    return out
su=[]
WD=dict(motorway=8,trunk=9,primary=11,secondary=8,tertiary=8,residential=6.5,living_street=5.5,unclassified=6,service=4,pedestrian=6,footway=2.2,cycleway=2.4,path=1.8,steps=2.5,track=3,unknown=4)
for p,g in roads:
    if cuts(p,'is_under_construction'): continue
    for ln in lines(g):
        for q in outside(ln,cuts(p,'is_tunnel')):
            for c in lines(q.intersection(AREA.buffer(60)).simplify(.3)):
                o=dict(k='via',c=p['class'] or 'unknown',w=WD.get(p['class'],4),p=flat(c.coords,10))
                if nm(p):o['n']=nm(p)
                if p.get('subclass'):o['s']=p['subclass']
                su.append(o)
for p,g in L('segment'):
    if p['subtype']!='rail': continue
    for ln in lines(g):
        for q in outside(ln,cuts(p,'is_tunnel')+(cuts(p,'is_disused'))):
            for c in lines(q.intersection(AREA.buffer(400)).simplify(.3)): su.append(dict(k='tren',c=p['class'],w=3.4,p=flat(c.coords,10),l=round(ln.length)))
KEEP={'garden','grass','pedestrian','plaza','pitch','playground','park','school','meadow','farmland','track','village_green','cemetery','grave_yard','flowerbed','recreation_ground'}
for p,g in sorted(L('land_use'),key=lambda f:-f[1].area):
    if p['class'] in KEEP:
        for q in polys(g.intersection(AREA)): su.append(dict(k='uso',c=p['class'],p=flat(q.simplify(.3).exterior.coords,10),**({'n':nm(p)} if nm(p) else {})))
for p,g in LD:
    if p['class'] in('wood','forest','scrub','grass','grassland','bare_rock','shingle','shrubbery','heath'):
        for q in polys(g.intersection(AREA)): su.append(dict(k='uso',c=p['class'],p=flat(q.simplify(.4).exterior.coords,10)))
for c,G in(('beach',beach),('breakwater',breakw)):
    for q in polys(G.intersection(AREA)): su.append(dict(k='uso',c=c,p=flat(q.exterior.coords,10)))
for q in polys(water.intersection(AREA.buffer(30))): su.append(dict(k='agua',p=[flat(r.coords,10) for r in [q.exterior,*q.interiors] if r.length>25]))
for p,g in W:
    if p['class'] in('water','pond','swimming_pool') and g.within(AREA) and not g.intersects(sea):
        for q in polys(g): su.append(dict(k='uso',c='agua',p=flat(q.exterior.coords,10)))
PU=[]
for p,g in INF:
    if p['class']=='bridge' and g.geom_type=='Polygon' and g.within(AREA) and re.search('Zurriol|Santa Kat|Maria Kris',nm(p) or ''): PU.append(g); su.append(dict(k='puente',n=nm(p),p=flat(g.simplify(.3).exterior.coords,10)))
PB=unary_union(PU).buffer(3)
for p,g in roads: # puentes sin poligono propio: un tablero por cada via que cruza el agua
    br=cuts(p,'is_bridge')
    if not br: continue
    for ln in lines(g):
        for a,b in br:
            q=substring(ln,a,b,normalized=True)
            if q.intersects(water) and q.intersects(AREA):
                for c in lines(q.difference(PB)): su.append(dict(k='tablero',w=WD.get(p['class'],4)+(3 if p['class'] not in('footway','cycleway','path') else 1.5),p=flat(c.simplify(.3).coords,10)))
write('suelo',su)
# ---- arboles, farolas
rng=np.random.default_rng(7); bt=STRtree(geo); t=[]
rb=STRtree([g for p,g in roads])
for p,g in LD:
    if p['class']=='tree' and g.within(AREA): t.append((g.x,g.y,0))
    if p['class']=='tree_row' and g.geom_type=='LineString':
        for d in np.arange(0,g.length,8): q=g.interpolate(d); t.append((q.x,q.y,0))
NT=len(t)
green=[(g,.0021,1) for p,g in LD if p['class'] in('wood','forest','scrub')]+[(g,.003,0) for p,g in L('land_use') if p['class']=='park']+[(g,.002,0) for p,g in L('land_use') if p['class']=='garden']
for g,dens,k in green:
    g=g.intersection(AREA)
    if g.is_empty:continue
    bx=g.bounds;n=min(60000,int((bx[2]-bx[0])*(bx[3]-bx[1])*dens)); xs=rng.uniform(bx[0],bx[2],n);zs=rng.uniform(bx[1],bx[3],n)
    pt=shapely.points(xs,zs); ok=shapely.contains(g,pt)&~shapely.contains(water,pt)
    t+=[(a,b,k) for a,b in zip(xs[ok],zs[ok])]
al=shapely.points([(a,b) for a,b,_ in t]); bad=set(bt.query(al,predicate='dwithin',distance=1.5)[0])|{i for i in rb.query(al,predicate='dwithin',distance=4)[0] if t[i][2] or i>=NT}; t=[q for i,q in enumerate(t) if i not in bad]
write('arboles',[dict(k=k,p=[round(v,1) for a,b,c in t if c==k for v in(a,b)]) for k in(0,1)]+[dict(k='farola',p=[round(v,1) for p,g in INF if p['class']=='street_lamp' for v in(g.x,g.y)])])
write('estaciones',[dict(id=q['station_id'],n=q['name'],d=q.get('address') or '',x=round(float(loc(q['lon'],q['lat'])[0]),1),z=round(float(loc(q['lon'],q['lat'])[1]),1),c=q.get('capacity') or 0,lat=q['lat'],lon=q['lon']) for q in json.load(open(f'{RAW}/estaciones.json'))['data']['stations']])
