import sys,os,json,time
import pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.fs as fs, shapely
from concurrent.futures import ThreadPoolExecutor
R='overturemaps-us-west-2/release/2026-12-16.0/theme=%s/type=%s/'
T=dict(building='buildings',building_part='buildings',segment='transportation',place='places',water='base',land='base',land_use='base',infrastructure='base')
W,S,E,N=-2.060,43.262,-1.905,43.342
px=os.environ.get('HTTPS_PROXY')
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=px,tls_ca_file_path='/root/.ccr/ca-bundle.crt') if 'tls_ca_file_path' in (fs.S3FileSystem.__init__.__doc__ or '') else fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=px)
def go(t):
    t0=time.time()
    d=ds.dataset(R%(T[t],t),filesystem=s3,format='parquet')
    f=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>S)
    tb=d.to_table(filter=f).to_pylist()
    out=[]
    for r in tb:
        g=shapely.from_wkb(r.pop('geometry'));out.append(dict(type='Feature',geometry=shapely.geometry.mapping(g),properties=r))
    json.dump(dict(type='FeatureCollection',features=out),open(f'raw/{t}.geojson','w'),default=str)
    print(t,len(out),round(time.time()-t0),flush=True)
for t in (sys.argv[1:] or T):
    try: go(t)
    except Exception as e: print(t,'ERR',str(e)[:300],flush=True)
