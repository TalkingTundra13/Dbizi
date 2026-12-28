# Bicis San Sebastián en 3D

Mapa 3D con estilo de dibujo de las bicis públicas de San Sebastián, en directo. **Ya disponible en la web y para Android. iOS, próximamente.**

### [Abrir la web](https://talkingtundra13.github.io/Dbizi/)

**App no oficial.** No está hecha ni avalada por dBizi ni por PBSC. No inicia sesión ni desbloquea bicis: para eso, usa la [app oficial](https://www.dbizi.eus).

<p>
<img src="fotos/1-mapa.jpg" width="190" alt="Mapa de San Sebastián con las estaciones y sus bicis">
<img src="fotos/2-coger-bici.jpg" width="190" alt="Una persona se lleva una bici azul de la estación Andia">
<img src="fotos/3-noche.jpg" width="190" alt="El Centro de noche, con ventanas encendidas y luces de Navidad">
<img src="fotos/4-tormenta.jpg" width="190" alt="La ciudad bajo una tormenta, en modo oscuro">
<img src="fotos/5-lasarte.jpg" width="190" alt="Errekalde y, en oscuro, Lasarte-Oria">
</p>

<img src="fotos/6-pc.jpg" width="780" alt="La web en un ordenador, con la lista de estaciones a la izquierda y el mapa a la derecha">

## Tráiler

[<img src="fotos/trailer.jpg" width="260" alt="Ver el tráiler: San Sebastián en 3D">](trailer.mp4)

Un minuto, con música original. Tiene destellos breves en los cambios de tiempo.

## Descargar

| Sistema | Archivo | Cómo se instala |
|---|---|---|
| Ordenador, o cualquier móvil | [La web](https://talkingtundra13.github.io/Dbizi/) | No hay que instalar nada |
| Android 8 o superior | [BicisSanSebastian.apk](descargas/BicisSanSebastian.apk) | Ábrelo en el móvil y permite instalar apps de origen desconocido |
| iPhone | Próximamente | |

## Qué hace

- **Las 70 estaciones en directo**, con bicis normales, eléctricas y huecos.
- **Animaciones** cuando alguien coge o devuelve una bici de verdad. Los datos solo dicen cuántas bicis hay: la persona, el hueco y la ruta son inventados.
- **Empieza donde estás**, con un círculo de 100 metros y la estación más cercana con bicis, si das permiso de ubicación.
- **El tiempo real de la ciudad:** lluvia, tormenta, nieve y niebla, y se hace de noche a su hora.
- **La época del año:** árboles según la estación, luces en Navidad y fuegos artificiales en Semana Grande y Nochevieja.
- **En el ordenador**, la lista siempre a la vista, filtros por tipo de bici y atajos: `/` busca, `Intro` abre la primera y `Esc` vuelve.
- **Modo de bajos recursos** para móviles sencillos: el botón de la batería.
- **Bicis azules y verdes**: las azules son normales y las verdes, eléctricas.
- **Los controles se encogen** mientras mueves el mapa con el dedo, para que se vea mejor.
- **Tres modos**: claro, oscuro morado y negro puro. Se cambian con el botón de la luna.
- **Buscador** de estaciones y lista de últimos movimientos.
- **Lasarte-Oria** sale en oscuro, como «Próximamente».

## Gestos

Un dedo mueve el mapa. Dos dedos acercan y giran, y si los subes o bajas a la vez lo inclinan. Un doble toque acerca.

## Carpetas

- `index.html` y `app.js`: la web ya compilada.
- `app/`: el código. El mapa usa [three.js](https://threejs.org) y los proyectos de Android e iOS, [Capacitor](https://capacitorjs.com).
- `datos/`: los programas que convierten los mapas abiertos en `app/src/city.json` y `app/src/world.json`.
- `descargas/` y `fotos/`.

## Compilar

```sh
cd app
npm install
npm run dev      # verla en el navegador
npm run build    # compilar la web en dist/
npx cap copy     # llevarla a Android e iOS
cd android && ./gradlew assembleRelease
```

## Datos

- Bicis: GBFS público del servicio de San Sebastián.
- Mapa: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL.
- Relieve: Terrain Tiles.
- Tiempo: [Open-Meteo](https://open-meteo.com).
- Letra: Grandstander, licencia OFL.
