# Dibuja el icono (bici de cómic) y genera todos los tamaños
from PIL import Image,ImageDraw
from pathlib import Path
R=Path(__file__).parent.parent;S=2048;INK="#1c1646"
def bike(d,s,ox,oy):
    P=lambda x,y:(ox+x*s,oy+y*s)
    def L(a,b,w,c):
        for q in(a,b):x,y=P(*q);d.ellipse([x-w*s/2,y-w*s/2,x+w*s/2,y+w*s/2],fill=c)
        d.line([P(*a),P(*b)],fill=c,width=int(w*s))
    def W(x,y):
        for r,c in((.27,INK),(.215,"#ffffff"),(.05,INK)):d.ellipse([*P(x-r,y-r),*P(x+r,y+r)],fill=c)
    W(-.33,.18);W(.33,.18)
    seg=[((-.33,.18),(-.14,-.12)),((-.14,-.12),(.2,-.14)),((-.05,.18),(-.17,-.2)),((-.05,.18),(.2,-.14)),((-.33,.18),(-.05,.18)),((.33,.18),(.18,-.26))]
    for a,b in seg:L(a,b,.115,INK)
    for a,b in seg:L(a,b,.06,"#ff4d6d")
    L((-.26,-.22),(-.09,-.22),.085,INK);L((.18,-.28),(.07,-.31),.07,INK)
def bg(d):
    d.rectangle([0,0,S,S],fill="#22c7e3");d.ellipse([S*.56,S*.08,S*.9,S*.42],fill="#ffd21f")
    d.ellipse([-S*.3,S*.62,S*1.3,S*1.7],fill=INK);d.ellipse([-S*.3,S*.645,S*1.3,S*1.7],fill="#7a5cff")
full=Image.new("RGB",(S,S));d=ImageDraw.Draw(full);bg(d);bike(d,S*.78,S*.5,S*.53)
fg=Image.new("RGBA",(S,S),(0,0,0,0));bike(ImageDraw.Draw(fg),S*.52,S*.5,S*.51)
b=Image.new("RGB",(S,S));bg(ImageDraw.Draw(b))
res=R/"android/app/src/main/res"
for n,k in(("mdpi",1),("hdpi",1.5),("xhdpi",2),("xxhdpi",3),("xxxhdpi",4)):
    m=res/f"mipmap-{n}";m.mkdir(exist_ok=True);z=int(48*k)
    i=full.resize((z,z),Image.LANCZOS);i.save(m/"ic_launcher.png");a=Image.new("L",(S,S),0);ImageDraw.Draw(a).ellipse([0,0,S,S],fill=255);r=i.convert("RGBA");r.putalpha(a.resize((z,z),Image.LANCZOS));r.save(m/"ic_launcher_round.png")
    f=int(108*k);fg.resize((f,f),Image.LANCZOS).save(m/"ic_launcher_foreground.png");b.resize((f,f),Image.LANCZOS).save(m/"ic_launcher_background.png")
full.resize((512,512),Image.LANCZOS).save(R/"recursos/icono.png");full.resize((1024,1024),Image.LANCZOS).save(R/"recursos/icono-1024.png")
for p in(R/"ios/App/App/Assets.xcassets/AppIcon.appiconset").glob("*.png"):full.resize(Image.open(p).size,Image.LANCZOS).save(p)
spl=lambda z:(lambda i,f:(i.paste(f,((z[0]-f.width)//2,(z[1]-f.height)//2),f),i)[1])(Image.new("RGB",z,"#ffd21f"),fg.resize((min(z)*3//4,)*2,Image.LANCZOS))
for p in[*res.glob("drawable*/splash.png"),*(R/"ios/App/App/Assets.xcassets/Splash.imageset").glob("*.png")]:spl(Image.open(p).size).save(p)
for p in(res/"mipmap-anydpi-v26").glob("*.xml"):p.write_text(p.read_text().replace("@color/ic_launcher_background","@mipmap/ic_launcher_background"))
