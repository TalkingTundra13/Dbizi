"""Une la app en un solo HTML que se abre con doble clic. Uso: python3 3_empaquetar.py <app> <salida.html>"""
import sys,re,gzip,base64
A,O=sys.argv[1:3]; t=lambda f:open(f"{A}/{f}",encoding="utf-8").read()
m=t("mundo.js").replace("export ","").replace("import * as THREE from 'three';\n","")
a=re.sub(r"import \{ crearMundo.*?\n","",t("app.js")).replace("import * as THREE from 'three';\n","")
imp=re.findall(r"^import .*$",m+"\n"+a,re.M); m,a=[re.sub(r"^import .*$","",x,flags=re.M) for x in(m,a)]
js="import * as THREE from 'three';\n"+"\n".join(imp)+"\nconst { U, crearMundo, crearEstaciones } = (() => {"+m+"\nreturn { U, crearMundo, crearEstaciones }; })();\n"+a
d="".join(f'<script type="text/plain" id="datos-{f}">{base64.b64encode(gzip.compress(t(f+".json").encode(),9)).decode()}</script>\n' for f in("terreno","entorno","edificios","suelo","arboles","estaciones"))
h=t("index.html"); s='<script type="module" src="app.js"></script>'; assert s in h and "</script" not in js
open(O,"w",encoding="utf-8").write(h.replace(s,d+'<script type="module">'+js+"</script>"))
