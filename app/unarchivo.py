"""Junta la web compilada en un solo HTML que se abre con doble clic. Uso: python unarchivo.py <salida.html>"""
import sys,re
from pathlib import Path
d=Path(__file__).parent/"dist";h=(d/"index.html").read_text("utf8");j=(d/"app.js").read_text("utf8").replace("</script","<\\/script")
t=re.search(r'<script defer src="\./app\.js"></script>',h);assert t,"no encuentro app.js"
h=h[:t.start()]+h[t.end():]
for m in re.findall(r'<link rel="stylesheet"[^>]*href="\./([^"]+)"[^>]*>',h):
    h=re.sub(r'<link rel="stylesheet"[^>]*href="\./'+re.escape(m)+r'"[^>]*>',lambda _:"<style>"+(d/m).read_text("utf8")+"</style>",h)
a,b=h.rsplit("</body>",1);Path(sys.argv[1]).write_text(a+"<script>"+j+"</script></body>"+b,"utf8")
