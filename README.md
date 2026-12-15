# Sudo Render · CI4321 · Fase 03

Campo de tiro en TypeScript y WebGL2 con cinco familias de partículas y FixedFunction 1.2.

## Integrantes

- Baudilio Velasquez
- Luis Isea

## Ejecución

Requiere Node.js 20.19 o posterior en la rama 20, o Node.js 22.12 o posterior, npm y un navegador con WebGL2.

```bash
git clone https://github.com/baudiliovm/sudo_render_fase03_ci4321.git
cd sudo_render_fase03_ci4321
npm ci
npm run dev
```

Abre la dirección local que muestra Vite. Para compilar, ejecuta `npm run build`. Para revisar el resultado compilado, usa `npm run preview`.

## Controles

| Tecla           | Acción                                                                  |
| --------------- | ----------------------------------------------------------------------- |
| `W` / `S`       | Avanzar y retroceder; en primera persona siguen la dirección de la mira |
| `A` / `D`       | Girar el chasis                                                         |
| `←` / `→`       | Girar la torreta                                                        |
| `↑` / `↓`       | Cambiar la elevación del cañón                                          |
| `1` / `2` / `3` | Seleccionar el nivel de fuerza                                          |
| `Espacio`       | Disparar cuando la bala está disponible                                 |
| `R`             | Reiniciar la partida manteniendo la dificultad actual                   |
| `C`             | Alternar cámara de tercera persona, cenital y primera persona           |
| `V`             | Cambiar el color del metal del tanque                                   |
| `7` / `8` / `9` | Elegir dificultad Normal, Difícil o Extremo                             |
| `4`             | Lanzar una ráfaga de chispas frente al tanque                            |
| `5`             | Activar o apagar una columna de humo cercana                            |
| `6`             | Demostrar una estela sin disparar                                        |
| `L`             | Cambiar clima: despejado → atardecer → lluvia |
| `0`             | Demostrar Seek (azul) y Arrive (dorado) frente al tanque                             |

El objetivo es acertar a los tres blancos. La cámara inicial sigue al tanque y la interfaz muestra la cámara, los aciertos y la fuerza. La bala vuelve a estar disponible después de tocar un blanco, un sólido o el suelo. En las dificultades Difícil y Extremo los blancos se desplazan mientras se juega. El campo de batalla ya no usa una disposición fija: al comenzar se genera con una semilla reproducible, ruido interpolado para concentrar vegetación y un muestreo con distancia mínima para evitar solapes incómodos. Normal usa una semilla fija. En Difícil y Extremo, la semilla cambia con cada reinicio, por lo que se reubican obstáculos, arbustos y bases de los blancos. Además se añadieron tanques estacionados de dos bandos sugeridos por color, blancos esféricos con acabado metálico y un pequeño easter egg modelado con primitivas como homenaje a Hornet. Los arbustos se orientan hacia la cámara y el tanque y la bala pueden atravesarlos. Las cajas, muros y tanques estacionados son sólidos para el chasis, la torreta, el cañón y los proyectiles del jugador. Los trazadores ambientales no interactúan con la partida. Si el centro del tanque sale del terreno, comienza una caída por gravedad y la partida se reinicia al descender 12 unidades.

## Partículas

| Familia | Efecto en el campo de tiro |
| --- | --- |
| Ráfagas balísticas | Los impactos en obstáculos y suelo lanzan chispas; los aciertos tienen una confirmación de acierto: destello central, dos ondas doradas expansivas (billboards esféricos con máscara circular) y ráfaga radial de 24 chispas y 12 motas con amortiguación de velocidad. |
| Fluidos y gases | Los seis tanques estacionados emiten humo temporal al recibir un disparo ambiental. Cada bocanada asciende, se expande y pierde opacidad. |
| Estelas ancladas | El proyectil deja partículas azules en posiciones muestreadas de su trayectoria. Las partículas ya emitidas se disipan al concluir el disparo. |
| Enjambres | El último acierto añade el núcleo violeta con luciérnagas en órbita a la explosión radial de los blancos. `0` compara dos comportamientos cinemáticos. |
| Clima ambiental | Hojas con viento y turbulencia, o lluvia con caída inclinada; emisores en celdas del mundo. |

Las cinco familias comparten un paso de simulación de `1/120 s`; las cuatro originales reutilizan hasta 96 partículas por familia y el clima tiene 128 plazas independientes (512 en total). Reiniciar la partida o cambiar de dificultad limpia los efectos, incluida la columna de demostración. Los controles de demostración se pueden usar sin alterar el puntaje ni consumir disparos.

### Clima ambiental

El clima se elige automáticamente con una semilla aleatoria independiente de la partida (40 % despejado, 40 % atardecer y 20 % lluvia); cada 45–65 s se vuelve a sortear, pudiendo mantenerse. `L` recorre los tres estados y reinicia ese intervalo. Los cielos y las luces se interpolan en 2,4 s usando una curva seno. Las hojas y las gotas nacen en celdas fijas de 16 unidades del terreno, activando las celdas vecinas al tanque sin depender de su orientación ni de la cámara. Las partículas existentes conservan sus coordenadas de mundo hasta expirar. En tiempo seco se emiten 7–10 hojas/s con viento, turbulencia y giro; bajo lluvia, hasta 100 gotas/s, con billboards alargados. Ambos efectos comparten las 128 plazas independientes del clima; no intervienen en colisiones ni puntaje. Reiniciar limpia el sistema y vuelve a sortear el clima.

### Impactos ambientales y humo temporal

Los trazadores de los bandos y sus impactos comparten el período de siete segundos, el tiempo de vuelo de 1,2 segundos, los desfases de cada pareja y el receptor alternado. Al llegar un trazador se generan chispas y tres bocanadas iniciales; el emisor de ese tanque permanece activo 1,25 segundos a 12 emisiones por segundo. Después deja de emitir y las partículas vivas se disipan según su vida útil de 2,3–3,6 segundos. Cada tanque recibe un disparo cada 14 segundos: su humo puede desaparecer totalmente antes del próximo impacto. Los eventos se detectan al cruzar el instante de contacto en el paso fijo, no mediante igualdad de tiempos entre fotogramas. `5` conserva su demostración manual independiente. La animación no altera el puntaje, la física ni los disparos del jugador; `R` y el cambio de dificultad eliminan emisores y partículas.

### Identidad visual de las facciones

Los disparos ambientales del Vacío dejan una estela carmesí y oscura; los Magitek, una estela celeste y dorada. La trayectoria del trazador y el emisor se calcula con la misma función; las bocas de los cañones estáticos se almacenan por escenario. Cada comandante emite motas orbitales con su paleta cuando el jugador se acerca. Las estelas ambientales se muestrean a 30 Hz y las auras emiten tres motas cada 0,5 s, solo dentro de 36 unidades del jugador. Las motas tienen mayor tamaño y opacidad, y orbitan a entre 1,3 y 1,8 unidades del comandante. Se reutilizan las familias, sprites y límites originales; el humo reactivo, las teclas de demostración y el disparo del jugador se mantienen. Para probarlo, conduce hacia los bandos y visita ambos comandantes al fondo del terreno. Todos los efectos son decorativos y se limpian al reiniciar.

### Interpolaciones no lineales (punto extra)

El tamaño y la opacidad se calculan a partir de la edad normalizada de cada partícula, sin cambiar su trayectoria ni su tiempo de vida. El humo (`5`) crece con **Quad Out**, `1 - (1 - t)^2`, para expandirse rápido al nacer y más lentamente al final. Su opacidad y la de las estelas (`6` o un disparo real) usan **Sine In-Out**, `(1 - cos(pi * t)) / 2`, para suavizar la desaparición. El enjambre (`0`) también usa Sine In-Out en su tamaño. Cada preset puede escoger ambas curvas de forma independiente; los que no especifican una conservan la interpolación lineal. Las funciones usan únicamente Math.

### Steering behaviors cinemáticos (punto extra)

`0` muestra dos grupos simultáneos: las partículas azules ejecutan Seek (velocidad dirigida al núcleo, limitada por la velocidad máxima), y las doradas ejecutan Arrive (velocidad limitada también por la distancia restante dividida entre el tiempo de llegada). El último paso se limita para evitar sobrepasar el objetivo. La velocidad se calcula directamente en el paso fijo de 120 Hz, sin fuerzas ni dependencias adicionales. Seek y Arrive se muestran con `0`; los aciertos reales usan una explosión radial, y el último conserva también el enjambre orbital original. Los impactos y las demostraciones no modifican las reglas del puntaje.

Los billboards esféricos se orientan hacia el ojo en las cámaras de perspectiva y hacia el eje de vista en la cámara cenital ortográfica. Los quads usan los mismos shaders de FixedFunction que la escena. Se dibujan de fondo a frente, con prueba de profundidad y sin escribir en el búfer de profundidad. Así, los sólidos ocultan las partículas que quedan detrás. La estela usa el instante de contacto que devuelve el cálculo de colisión para detener la emisión.

## Verificación

```bash
npm test
```

Ejecuta las pruebas de FPS, estado y controles del juego, colisiones, generación procedural, frustum, geometría y partículas. Las pruebas de partículas cubren el paso fijo, los límites de emisión, la limpieza al reiniciar, el muestreo hasta el contacto y la orientación del billboard en cada cámara.

Para ejecutar únicamente las pruebas que comparan velocidades de simulación:

```bash
npm run test:fps
```

Esta prueba simula 30 y 144 FPS para comprobar los disparos en las tres dificultades y los impactos contra sólidos y drones en movimiento. No mide el FPS real del navegador.

## Implementación

- Las matrices del tanque se componen en orden chasis → torreta → cañón → boca. El disparo conserva la posición y velocidad iniciales en el mundo.
- La cámara de tercera persona sigue el chasis, la cenital usa proyección ortográfica y la del cañón toma sus ejes locales. El HUD se dibuja con el atlas de glifos y una segunda proyección ortográfica, sin HTML para los indicadores.
- El cielo es una esfera texturizada sin iluminación, centrada en la cámara y dibujada sin escritura de profundidad. El terreno usa repetición UV y las superficies 3D usan mipmaps. Las mallas se suben una vez y los modelos de obstáculos se preparan al iniciar.
- La colisión usa una AABB conservadora del chasis rotado; si una posición candidata se solapa con un obstáculo procedural, se rechaza ese componente del desplazamiento. Los subpasos reducen el riesgo de atravesar objetos con un frame lento. La torreta tiene su propia AABB y el cañón se comprueba mediante un segmento con margen de radio frente a las AABB de los sólidos; también se comprueba la rotación y la elevación. Los proyectiles comprueban las AABB de los sólidos ampliadas por su radio; intersectamos intervalos temporales lineales en X/Z y cuadráticos en Y para elegir el primer impacto entre blanco, sólido y suelo. La aproximación es conservadora en las esquinas.
- En el borde se comprueba el centro del tanque. Si sale del rectángulo del suelo, conserva su velocidad horizontal y cae con gravedad hasta reiniciar la partida.

## Video de defensa

La defensa dura de 5 a 10 minutos. La demostración empieza con las cuatro familias obligatorias (`4`, `5`, `6`, `0`) y un disparo real, y muestra la quinta familia ambiental con `L`. Después recorre las tres cámaras con `C` para enseñar los billboards. La explicación técnica cubre el paso fijo, la reutilización de partículas, el instante de impacto y el orden de dibujo de los quads transparentes.

## Referencias

- FixedFunction 1.2 y sus shaders provienen del [laboratorio de Jorge Palacios](https://github.com/jorge-codes/computer-graphics-usb/tree/main/ci4321-computer-graphics-i/lab/ff/v1.2).
- El sprite del arbusto proviene de los recursos de prueba del [laboratorio de texturas](https://github.com/jorge-codes/computer-graphics-usb/blob/main/ci4321-computer-graphics-i/lab/06_texture_webgl/src/textures/bush.png).
- El atlas de glifos y los iconos del HUD son recursos del proyecto.
- Los cuatro sprites PNG de partículas y las máscaras SVG de las ondas, hojas y lluvia se crearon para esta fase.
- Obstáculos: `Synth-Wood_13-256x256.png` y `Synth-Stone_14-256x256.png`, del paquete Synthetic Texture Pack (CC0 1.0).
- Metal del tanque: `Synth-Metal_13-256x256.png`, del mismo paquete de Screaming Brain Studios (CC0 1.0); adaptado a una textura gris neutral para modular el color.
- Terreno: `Synth-Ground_08-256x256.png`, [Synthetic Texture Pack de Screaming Brain Studios](https://screamingbrainstudios.itch.io/synthetic-texture-pack), CC0 1.0.
- Cielos diurno, atardecer y lluvia: `skybox-day.png` y `skybox-morning.png` (los dos nuevos panoramas se recolorearon para esta fase), [Skyboxes de Kenney](https://kenney.nl/assets/skyboxes), CC0 1.0; reducido a 2048 × 1024 y convertido a JPEG para el proyecto.

- La disposición del campo se genera con una semilla reproducible por dificultad. Para poblar el escenario usamos ruido interpolado en 2D para modular densidades y un muestreo por rechazo con separación mínima, lo que evita distribuciones demasiado arbitrarias y mantiene una zona libre alrededor del punto de inicio y de las líneas de tiro.
- Los blancos mantienen la forma esférica original, con acabado metálico, y el escenario incorpora tanques decorativos reutilizando la misma jerarquía del tanque principal. Los disparos de los bandos son trazadores visuales independientes del estado de la partida. El homenaje a Hornet se construyó con primitivas básicas del proyecto, sin recurrir a imágenes externas ni a un sprite 2D.

## Rendimiento y diagnóstico

Los pools mantienen índices activos ordenados y listas de plazas libres: solo se simulan y recorren las partículas vivas, conservando el orden anterior y sin crear slots durante el juego. Las estelas asignan a cada muestra la edad correspondiente al instante de su trayectoria dentro del fotograma; la diferencia temporal residual está acotada por el paso fijo en vuelo continuo. El renderizador reutiliza la lista de transparentes, calcula una profundidad por objeto y evita enlaces de textura/VAO repetidos dentro del render. Se mantiene el orden de mezcla de fondo a frente y no se modifica FixedFunction. Estas mejoras reducen trabajo de CPU, no garantizan una subida específica de FPS ni reducen por sí solas el número de draw calls.

El frustum culling descarta mallas 3D completamente fuera de las seis caras del volumen de visión; no afecta la física ni el HUD. Se reutilizan las matrices de la interfaz mientras sus datos no cambian. FixedFunction no se modifica: la opción `?debug=1` activa las validaciones por dibujo para verificar la consola; el modo normal realiza una comprobación periódica de errores GL.

Para medir durante movimiento continuo, abrir `/?perf=1` y observar los mensajes de consola cada dos segundos. `rafFPS` es la frecuencia de callbacks, `renderedFPS` son los renders efectivos (puede bajar al estar quieto), `drawsPerRender` y `culledPerRender` cuentan dibujos y descartes, `cpuMsPerTick` mide tiempo de CPU de la lógica y envío de comandos, no tiempo de GPU. Comparar `/?perf=1&cull=0` en la misma cámara y trayectoria. Si la carga de píxeles es alta, `/?scale=0.75&perf=1` reduce la resolución interna sin cambiar el tamaño lógico del HUD.

## Niveles ampliados

Normal conserva los blancos originales. Difícil hereda la oscilación lateral del antiguo Extremo, con posiciones iniciales más separadas y un escenario nuevo al reiniciar. Extremo utiliza puntos de paso reproducibles por semilla, con desplazamiento horizontal en X y Z, velocidad variable mediante una deformación temporal monótona, reloj de movimiento 2,4 veces más rápido, cambios de dirección y pausas ocasionales de unos 0,04 a 0,08 segundos dentro de los trayectos. El mismo cálculo temporal se utiliza al dibujar los objetivos y al detectar impactos. `R` mantiene el nivel seleccionado.

Los niveles superiores seleccionan obstáculos mediante un conjunto de candidatos con puntuación: proximidad al blanco, posición delante de él, alineación y variación por ruido. Se reservan las zonas de movimiento de los blancos, el inicio, las filas de tanques y el homenaje. En Difícil dos de los diez obstáculos y en Extremo cuatro de los doce son drones de reconocimiento en vuelo oscilante suave, modelados con cajas y cuatro rotores cilíndricos, reutilizando la textura metálica. La AABB se traslada junto con cada dron: el tanque puede pasar por debajo incluso con el cañón elevado, y un proyectil que toque su volumen se bloquea. Se reserva todo el recorrido de los drones al generar el terreno. Los impactos contra drones se calculan con tramos de movimiento relativo a 240 Hz o más, independientes del ritmo de renderizado. La AABB es conservadora e incluye los huecos entre las piezas del dron. Las matrices de los drones se almacenan en caché y solo se modifica su traslación por fotograma; no se animan los rotores. La separación de los sólidos facilita rutas alternativas, aunque no constituye una prueba formal de alcanzabilidad de todos los blancos para cualquier semilla.

## SHAW vs. KWEH

Un homenaje no oficial a Hollow Knight y Final Fantasy: dos facciones se enfrentan al fondo del campo de tiro. Hornet comanda la izquierda y Chocobo la derecha, identificados por estandartes con una máscara y un cristal geométricos. El jugador es un participante neutral que debe acertar a los tres blancos. Ambos comandantes son decorativos, se construyen con primitivas propias y tienen espacios reservados en la generación procedural.

Los tres tanques de la izquierda llevan armadura oscura, detalles carmesí y máscaras de marfil inspiradas en Hollow Knight. Los tres de la derecha llevan blindaje bronce/dorado y cristales celestes inspirados en Magitek de Final Fantasy. Son variantes visuales de la misma jerarquía chasis–torreta–cañón: conservan los colisionadores, las posiciones y los disparos ambientales. Las matrices de sus piezas se preparan una sola vez por escenario. El tanque del jugador conserva su apariencia y el selector de color `V`.

El tanque del jugador comienza con un camuflaje urbano original rojo, gris y negro, dibujado en SVG y cargado como textura una sola vez. `V` alterna entre ese camuflaje y los cuatro acabados anteriores sobre metal neutral. Los tanques del Vacío tienen cuernos cónicos curvados de pocos polígonos; su colisionador de torreta incluye la nueva altura.
