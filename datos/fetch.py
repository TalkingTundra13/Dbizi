import urllib.request,urllib.parse,time,sys
from pathlib import Path
out=Path(sys.argv[1]); B="43.244,-2.056,43.338,-1.912"
q=f"""[out:json][timeout:170];(
way["building"]({B});relation["building"]["type"="multipolygon"]({B});
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|motorway_link|trunk_link|primary_link|secondary_link|cycleway|service|footway)$"]["area"!="yes"]({B});
way["highway"="pedestrian"]["area"="yes"]({B});
way["railway"="rail"]({B});
way["natural"~"^(coastline|water|beach|wood|scrub|sand)$"]({B});relation["natural"~"^(water|beach|wood)$"]({B});
way["waterway"="riverbank"]({B});
way["leisure"~"^(park|garden|pitch|stadium|golf_course)$"]({B});relation["leisure"="park"]({B});
way["landuse"~"^(forest|grass|meadow|recreation_ground|industrial)$"]({B});relation["landuse"~"^(forest|meadow)$"]({B});
relation["boundary"="administrative"]["name"~"Lasarte"]({B});node["place"]["name"~"Errekalde|Rekalde|Lasarte|Zubieta|Añorga|Oria|Igara|Ugaldetxo"]({B});way["place"~"^(island|islet)$"]({B});
);out geom({B});"""
for u in ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass.private.coffee/api/interpreter"]:
    try:
        r=urllib.request.Request(u,urllib.parse.urlencode({"data":q}).encode(),{"User-Agent":"bike-map-bake/1.0"})
        d=urllib.request.urlopen(r,timeout=200).read(); assert b'"elements"' in d and len(d)>1e6 and b"Lasarte" in d
        (out/"osm.json").write_bytes(d);print(u,len(d));break
    except Exception as e:print(u,e)
import math
z=14;n=2**z
def t(lat,lon):return int((lon+180)/360*n),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
x0,y0=t(43.338,-2.056);x1,y1=t(43.244,-1.912);print(x0,x1,y0,y1)
for x in range(x0,x1+1):
    for y in range(y0,y1+1):
        (out/f"t_{x}_{y}.png").write_bytes(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",timeout=30).read())
