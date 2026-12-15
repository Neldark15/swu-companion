# Bitácora — HOLOCRON SWU (swu-companion)

Registro compartido entre Claude y ChatGPT. **La entrada más nueva va arriba.** Formato:

```
## AAAA-MM-DD · Claude | ChatGPT · <título corto>
**Qué cambió:** ...
**Archivos:** ...
**Cómo verificar:** ...
**Pendiente / notas para el siguiente:** ...
```

---

## 2026-12-15 · ChatGPT · Recuperar resultados y agenda externos de Meta (17)

**Qué cambió**

La revisión visual en producción detectó que la pestaña de torneos no podía leer el HTML nuevo de SWU Competitive Hub. El adaptador lee el período completo incluido en la página, normaliza fechas, distingue capacidad de inscripciones y reconoce los enlaces a mazos del Hub y de Melee. Resultados y agenda permiten nombres en varias líneas.

**Archivos**

`api/swu-events.ts`, `scripts/swu-events.test.mts`, `src/services/tournamentsService.ts` y `src/features/meta/TournamentsView.tsx`.

**Cómo verificar**

Ejecutar `npx tsx --test scripts/swu-events.test.mts`. Comparar Meta → Torneos a tres y seis meses, abrir el detalle de un evento, pasar a Próximos y probar Matchups. Con muestras de las páginas actuales se verificaron en móvil y escritorio 226 y 443 resultados respectivamente, 91 eventos en agenda y 24 enlaces de mazo en un torneo. Los totales varían con la fecha.

**Pendiente / notas para el siguiente**

La fuente sigue siendo externa. Si cambia la estructura, comprobar el total publicado antes de dar por válida la tabla visible. No se agregaron descargas ni consultas a la base de datos de jugadores.

---

## 2026-12-15 · ChatGPT · Guardado, acceso y lectura en móvil y escritorio (11–18)

**Qué cambió**

- 11. Mazos distingue copia local, subida en curso, confirmación y reintento. Los botones de cantidad tienen nombre y área táctil de 44 × 44 px.
- 12. Entrar por un enlace conserva la ruta interna, el torneo seleccionado o el código de invitación. Instalar es opcional y la inscripción sigue requiriendo confirmación.
- 13–14. La barra lateral abre el grupo de la ruta actual y queda una sola campana. Inicio de escritorio muestra el acceso junto a las herramientas. Ajustes enlaza avisos, apariencia, gestión de la colección y Archivo. Explica qué se conserva en cada dispositivo.
- 15–16. El Contador explica Casual y Duelo registrado al elegir. Se reservó el espacio de la acción fija. Mercado reúne En venta y Colecciones y muestra respuestas y reintentos en cada publicación.
- 17–18. Meta, Matchups y el índice bilingüe de Reglas ajustan los rótulos al espacio. En Sobredosis se puede abrir la mejor carta sin cambiar de sobre.

**Archivos**

`src/components/{AuthGate,layout/Header,layout/SideNav,ui/SegmentedControl}.tsx`, `src/features/{calculadora,collection,contador,decks,events,home,jugar,meta,profile,pwa,rulings,settings,sobres,torneos}`, `src/services/{guardadoMazo,sync}.ts` y pruebas en `scripts/{acceso-perfil,guardado-mazo}.test.mts`.

**Cómo verificar**

Ejecutar `npm run build`, `npm run lint`, `npm run misiones`, `npm run torneos-puerta` y `npx tsx --test scripts/{guardado-mazo,acceso-perfil,busqueda-mazo,perfil-completo,calculadora-*,jugar-mazos}.test.mts scripts/actualizacion-rutas.test.mjs`. Pasaron las 13 pruebas y los controles de misiones y torneos. ESLint conserva 12 avisos previos y el build avisa de paquetes grandes.

En Chrome a 390 × 844 y 1440 × 900 se probaron los ocho recorridos con datos de muestra para cuenta, fallos y sobres. Se revisaron también el Contador a 360 × 740, Mercado, Meta y Reglas a 320 px y el ingreso con iPhone emulado. Reprobar con dos vendedores, una subida de mazo rechazada y una tanda de diez en la que la destacada pertenezca a otro sobre.

**Pendiente / notas para el siguiente**

Sin migraciones ni cambios en el cálculo de puntos. La subida pendiente del mazo se puede reintentar en la misma cuenta. El orden de envíos se coordina por mazo en la pestaña actual. Las pruebas de cuenta, pedidos y sobres usaron respuestas simuladas.

---

## 2026-12-15 · ChatGPT · Inicio, Ranking, Perfil, Mi Botín y mazos (06–10)

**Qué cambió**
Inicio conserva la tarjeta y prioriza la mesa y las acciones rápidas. El menú móvil reúne los módulos con buscador. Ranking muestra el puesto y permite saltar a la fila propia. Perfil separa cuenta y vitrina y enlaza a Favoritas. Mi Botín recupera filtros y posición al volver de una carta, con el borrado dentro de Gestión. El constructor aplica los aspectos antes de paginar e incluye reintento.

**Archivos**
Header y MoreNav, pantallas de home, missions, rank, profile, cards, collection y decks, servicio swuApi y prueba de búsqueda de mazos.

**Cómo verificar**
Ejecutar `npm run build`, `npm run lint`, `npm run misiones`, `npm run torneos-puerta`, `npm run ranking-fuentes`, `npm run foto-perfil`, `npm run embebidos-perfil`, `npm run precon`, `npm run agrupar-coste` y `npx tsx scripts/busqueda-mazo.test.mts`. En móvil abrir Menú y buscar sin tildes. Probar «Ir a mi fila», editar ambos perfiles, quitar el filtro Favoritas y volver de una carta en Mi Botín. En mazos usar «De mis aspectos» y cargar más de 30.

**Notas**
Sin migraciones. Los flujos de cuenta, colección y mazos se verificaron con datos de prueba. La prueba del escáner cubre la entrada desde Mi Botín. Ver §5ab.

## 2026-12-15 · ChatGPT · Ranking, Amistosas y torneos (01–05)

**Qué cambió**
Ranking descarta respuestas anteriores y recarga la pestaña abierta. Amistosas indica estado y puntos por partida. La agenda distingue torneos en juego, próximos, sin fecha y vencidos, y pide confirmación para la baja. Perfil lleva a comprobantes personales. Archivo permite buscar por torneo, sede o código. El organizador comparte los pareos del casero y, tras publicar, el enlace a la clasificación.

**Archivos**
Pantallas de rank, amistosas, torneos, events y profile, servicios agendaTorneos, events y sync, prueba de agenda.

**Cómo verificar**
Ejecutar `npm run build`, `npm run lint`, `npm run ranking-fuentes`, `npm run torneos-puerta`, `npm run torneo-vivo`, `npx tsx scripts/agenda-torneos.test.mts` y `npx tsx scripts/torneos-caseros-archivo.test.mts`. Alternar sedes con red lenta, probar código vencido y «Seguir inscrito», buscar en Archivo y volver del detalle. Desde un casero activo copiar la ronda.

**Notas**
Sin migraciones. Los cambios de inscripción y los estados privados se probaron con datos simulados. Ver §5aa.

## 2026-11-28 · ChatGPT · Archivo y ranking de torneos caseros

El listado casero ordena los torneos por su fecha después de leer IndexedDB. Las versiones anteriores intentaban consultar un índice inexistente y podían quedarse cargando. En **Torneos → Archivo**, el organizador puede abrir la clasificación guardada en su dispositivo. Las personas con cuenta pueden consultar sus propios comprobantes en **Mis resultados guardados**.

La migración `supabase/migrations/publicar-torneo-casero.sql` habilita la publicación por un operador. Guarda los pareos y la clasificación en las tablas que alimentan el ranking. Un mismo envío puede reintentarse sin repetir puntos ni premios. Los resultados individuales históricos sirven para consultar la participación. Para reconstruir el torneo completo hace falta el acta.

Verificación con `npx tsx scripts/torneos-caseros-archivo.test.mts`, `npm run ranking-fuentes` y `scripts/publicar-torneo-casero.test.sql` en PostgreSQL. Detalles en CLAUDE §5z.

---

## 2026-11-20 · ChatGPT · Galería Kyber e inspección de cartas en Sobredosis

**Qué cambió:** El Taller abre con nueve modelos 3D y once piezas incluidas. Elegir un modelo lo pasa a «Mi sable» y «Forjar mi sable» confirma el guardado. En Sobredosis, tocar una carta en el resumen abre el visor de ambas caras. El sobre usa una envoltura de foil con textura fotográfica, que se rasga por el cierre superior.
**Cómo verificar:** Probar la galería en `/banco-sable-3d` y correr `npx tsx scripts/kyber-galeria.test.mts`. En `/banco-sobres`, elegir Showcase, rasgar un sobre, abrir a Obi-Wan desde el resumen y darle la vuelta. Detalles en CLAUDE §5y.
**Datos:** `supabase/migrations/sable-modelos-galeria.sql` agrega las piezas gratuitas al catálogo existente.

---

## 2026-11-20 · ChatGPT · Rasgado del sobre y apertura de tandas en Sobredosis
**Qué cambió:** Se ve el vuelo del sobre elegido, la envoltura se separa al rasgarla y la carta gira sin mostrar la cara siguiente antes de tiempo. La bóveda permite abrir 1, 5 o 10 sobres. El resumen tiene un selector por sobre y muestra el XP de la tanda.
**Archivos:** `features/sobres`, `src/index.css`, saldo, servicios de sobres y misiones, `supabase/migrations/sobres-apertura-en-tandas.sql` y `scripts/sobres-tandas.test.sql`. Ver CLAUDE §5x.
**Cómo verificar:** Probar los tres tamaños en `/sobres` con una cuenta de prueba, incluyendo saldo insuficiente, movimiento reducido y una respuesta de red perdida. La prueba SQL se ejecuta en una transacción con rollback.
**Notas:** La compra en la tienda conserva su propio límite. Los botones de tanda consumen los sobres del saldo disponible.

---

## 2026-11-20 · ChatGPT · Puente 3 fuera de la vista de jugadores
**Qué cambió:** Inicio dejó de anunciar Puente 3. La portada de carga es neutra mientras se comprueba el acceso. El creador y su equipo conservan su panel y los enlaces de gestión.
**Archivos:** HomePage, CreadorPage, ProfilePage, componentes de liga y `supabase/migrations/liga-visibilidad-en-inicio.sql`. Ver CLAUDE §5w.
**Cómo verificar:** Con una cuenta común, abrir Inicio y un enlace guardado a la liga. Con una cuenta del equipo, entrar por su panel. Verificar otra liga sin imágenes propias y cambiar de cuenta mientras carga la página.
**Notas:** Puente 3 estaba en borrador y tenía cero inscripciones al retirar el anuncio.

---

## 2026-11-19 · ChatGPT · Modelos 3D e inspección de piezas del Taller Kyber
**Qué cambió:** Las piezas del catálogo ganan emisores con iris hundido, pomos con cavidades, cuero y trenzas helicoidales, placas perforadas y una cámara de cristal facetado. En Piezas, «Ver pieza de cerca» permite girar la selección alrededor de su centro. La miniatura de la barra de XP usa la nueva geometría.
**Archivos:** `src/features/sable/`, `scripts/kyber-geometria.test.mts`. Detalle en CLAUDE §5v.
**Cómo verificar:** `npm run build`, `npm run lint` y las pruebas `kyber-geometria`, `kyber-encuadre` y `sable-perfiles` con `npx tsx scripts/<nombre>.test.mts`. Banco local `/banco-sable-3d`. Elegir Faro y Blindaje, girar cada pieza de cerca y volver a encender el conjunto.
**Pendiente / notas:** Visor verificado en Chrome de escritorio y en emulación móvil de 390 × 844. Queda la comprobación de fluidez en un teléfono físico.

---

## 2026-11-06 · ChatGPT · Continuidad de mesa, colección durable y navegación móvil
**Qué cambió:** Corrección completa de la revisión autorizada. Registro PWA en la raíz para que `/contador` directo pueda volver a abrir offline; actualización nativa por pestaña sin recargar una partida oculta aunque otra pestaña active la versión, con limpieza/reintentos. Precache por grafo de imports esenciales (~1,9 MB/93 entradas); 3D, laboratorio y módulos opcionales se guardan al visitarse. Dados del contador registrado se cargan bajo demanda con resultado numérico/reintento si falla 3D. Colección: cola durable por perfil en Dexie v11, guardado local+operación atómicos, borrados/reemplazos, reintentos, protección contra descargas antiguas y aviso pendiente/error. Contador: Continuar mesa, Revancha conservando bases/jugadores, configuración móvil sin solapes y acción accesible. Tracker anterior: guardado por cambio ordenado y recuperación, cuatro jugadores/bases/fecha preservados. Mapa compartido de navegación y nombres de misiones coherentes; Inicio/Cartas públicos en móvil con instalación opcional y controles de 44 px. Tarjeta de jugador y posición de ligas conservadas.
**Archivos:** `registroPwa`, `politicaActualizacion`, `UpdatePrompt`, `App`, `sw`, `vite.config`, `precache-esencial`, `collectionQueue/Sync/Service/Import`, `db` y `sync`, avisos de colección, calculadora/contador/Tracker, `guardadoPartidas`, `useMatchPersistence`, navegación/Inicio/Reglas/Cartas/PWA y pruebas nuevas. Detalle en CLAUDE §5u.
**Cómo verificar:** `npm run build`, `npm run lint` (0 errores; advertencias previas), `npm run misiones`, `npm run medir-precache`; `node scripts/{actualizacion-rutas,pwa-registro}.test.mjs`; `npx tsx scripts/{coleccion-cola,guardado-partidas,calculadora-revancha,calculadora-estado,calculadora-bases}.test.mts`. Navegador: 320×568, 390×844 y 812×375; revancha/recarga/continuar; Tracker real con IndexedDB fallido y reintento; paquete de producción con dos versiones del SW y dos pestañas, doble recarga offline y módulo opcional offline. Emulación Chrome en Mac, sin pruebas en teléfono físico.
**Pendiente / notas:** Sin SQL, datos de prueba cloud ni cambios de reglas de juego. La migración local v10→v11 es aditiva y está probada. Cambios simultáneos desde dispositivos distintos conservan última cantidad absoluta enviada, no fusionan inventarios automáticamente. Antes de investigar otro fallo de actualización, leer §5u: los comentarios históricos de §2g/5f describen el mecanismo anterior. Publicación por PR de `feature/mejoras-auditoria-holocron`.

---

## 2026-10-05 · Claude · Liga: equipo con roles, borrar inscripciones y ayuda del panel
**Qué cambió:** Alejo (y cualquier organizador) puede sumar y quitar **organizadores** y **árbitros** desde Ajustes → Equipo, borrar una inscripción del todo (solo si esa persona nunca jugó), y cada pestaña del panel trae un **tip de ayuda**. Antes de habilitar el equipo se separaron las puertas: hasta hoy cualquier fila de `liga_staff` tenía poder total sobre la liga; ahora un árbitro solo resuelve partidas y mueve plazos (de toda la liga o de un grupo) y todo lo demás es de organizador.
**Archivos:** `supabase/migrations/liga-equipo-roles-y-borrar-inscripcion.sql` (YA aplicada), `src/services/ligaService.ts`, `src/features/liga/{PanelLiga,BancoLobbyLiga}.tsx`, CLAUDE §5t.
**Cómo verificar:** transacción revertida 26/26 (árbitro de grupo rechazado al configurar, mover fechas, deshacer, sumar gente, borrar y dar plazo en otro grupo; organizador puede todo; creador no se puede quitar; Nel abre la inscripción). `npm run build`, `npm run lint` (0 errores), `npm run liga`. Banco `/banco-lobby-liga`.
**Pendiente / notas para el siguiente:** NO re-aplicar los `.sql` viejos de las funciones de la liga: todavía dicen `liga_es_staff` y le devolverían poder total a los árbitros (ver §5t). Siguen abiertos el empate circular en `tablaDe`, el reparto que no mira la zona horaria y el cierre que deja disputas abiertas.

---

## 2026-10-05 · Claude · Liga: todo editable desde el panel (fechas, reglas, imágenes, inscritos, grupos)
**Qué cambió:** Pedido de Nel: que Alejo y él puedan cambiar «las fechas y todo» desde el panel. Nuevo: pestaña **Ajustes** (nombre, descripción, cupo, formato, tamaño, cuántos suben/bajan por grupo, reglas de la casa, y **emblema/portada/banner subibles**); **Temporada** con fechas editables (cierre de inscripción, arranque, cierre) que recalcula los plazos pendientes y respeta las prórrogas manuales; **plazos por partida** en Grupos y Cola; **nivel y estado** de cada inscrito; **mover gente de grupo** y **deshacer grupos** antes de jugar; **editar avisos**. El cierre de temporada lee suben/bajan de la liga y el «Cómo funciona» los anuncia.
**Archivos:** `supabase/migrations/liga-personalizable-desde-el-panel.sql`, `supabase/migrations/liga-imagenes-storage.sql` (bucket `ligas`), `src/services/ligaService.ts`, `src/features/liga/{PanelLiga,LigaSeccion,PortadaLiga,BotonLigaInicio,BancoLobbyLiga}.tsx`, CLAUDE §5s.
**Cómo verificar:** migraciones YA aplicadas en producción. Prueba en transacción revertida como Alejo y como cuenta ajena: 26/26 + prórroga respetada al mover la temporada. `npm run build`, `npm run lint` (0 errores), `npm run liga`. En `/banco-lobby-liga` se ven todas las pantallas de edición a 390 px.
**Pendiente / notas para el siguiente:** La liga sigue en `borrador`, no pública. Quedan sin resolver las mejoras estructurales del 29/9 que NO son de configuración: el empate circular de tres decide el ascenso por el orden de las filas (comparador no transitivo en `tablaDe`), el reparto automático no mira la zona horaria (ahora se puede corregir a mano con «Mover a…»), y el cierre de temporada deja abiertas disputas y reportadas.

---

## 2026-09-29 · Claude · Liga PUENTE 3 limpia para usarla, y «Ligas y torneos actuales» en Inicio
**Qué cambió:**
1. **Base (producción, a pedido de Nel):** se borró todo lo de prueba de `puente3` en una transacción acotada a su `liga_id` —el teardown del §5j borraba `liga_grupos` entero, sin filtro—: 121 inscripciones (las 120 `[demo]` y la de AlejoP3, que se hizo durante la prueba y cargaba `temporadas_jugadas = 1` de una temporada que nunca existió), 121 disponibilidades, 15 grupos, 121 plazas, 428 partidas, el anuncio «Arrancó la Temporada 1» y la **Temporada 1 de prueba** (cerrada el 28/9 al ensayar el cierre). **Edición 6** queda como temporada `#1` (el panel la mostraba como #2) y la liga en `borrador` + `publica = false`: con `activa`, el panel se saltaba «Abrir la inscripción» y ofrecía «Armar grupos» sobre cero inscritos. No se tocó `liga_staff`, `liga_probadores`, `creadores` ni la liga en sí. No hubo premios que revertir (`sable_bonos` sin motivos de liga).
2. **Inicio:** la liga y «Tu torneo» se mudan de debajo de La Galaxia a una sección **«Ligas y torneos actuales»** justo debajo de la tarjeta de jugador. El rótulo se calla solo cuando las dos piezas se callan (`.seccion-ligas:has(> .seccion-ligas-cuerpo:empty)` en `index.css`).
**Archivos:** `src/features/home/HomePage.tsx`, `src/index.css`. La limpieza no tiene migración: es DML de una sola vez sobre datos de prueba.
**Cómo verificar:** conteo después de la limpieza: 0 inscripciones, 0 grupos, 0 plazas, 0 partidas, 0 anuncios, una sola temporada (Edición 6, #1, `inscripcion`, arranca 16/10, cierra 20/12). La regla del rótulo medida con la hoja real: sin contenido mide 0 px, con la liga 84 px. `npm run build` y `npm run lint` (0 errores).
**Pendiente / notas para el siguiente:** La liga está a UN botón de abrirse: en el panel, «Qué sigue» ofrece «Abrir la inscripción», que pone `publica = true`. **Edición 6 no tiene fecha de cierre de inscripción** (`inscripcion_cierra` NULL): el lobby va a contar hacia el arranque del 16/10. Si hay que devolverle a Alejo su inscripción de prueba, está respaldada fuera del repo; lo normal es que se inscriba de nuevo por el alta.

---

## 2026-09-28 · ChatGPT · Membresía SWU para cuentas compartidas de MEMENTO
**Qué cambió:** Solo para cuentas con `user_metadata.origin_app === 'memento'`, restauración e inicio de sesión esperan `ensure_swu_membership(display_name, profile_avatar)` antes de abrir un perfil nuevo, leer permisos o descargar datos SWU. Las cuentas SWU históricas no llaman esa RPC ni dependen de su disponibilidad. La RPC determina la identidad en servidor; el cliente no envía IDs ni roles. Se comparten llamadas simultáneas y éxitos por usuario durante la carga; errores y vencimientos a los 8 s permiten reintento. Aviso visible en la app y administración. La caché existente de la misma cuenta conserva el uso offline; otra cuenta no hereda su perfil ni rol. Callbacks Auth salen del bloqueo antes de hacer RPC y respuestas tardías no restauran una sesión cerrada.
**Archivos:** `src/services/swuMembership.ts`, `src/hooks/useAuth.ts`, `src/components/AvisoMembresia.tsx`, ambos layouts, programas `scripts/swu-{membership,auth-membership}.test.*`.
**Cómo verificar:** `node --experimental-strip-types scripts/swu-membership.test.mts`, `node scripts/swu-auth-membership.test.mjs`, `npm run build`, `npm run lint`. Las pruebas usan RPC/Auth/Dexie simulados y no tocan producción. Lint conserva seis advertencias previas, sin errores.
**Publicación / notas para el siguiente:** La RPC idempotente SECURITY INVOKER con RLS para `auth.uid()` ya fue aplicada y verificada desde la integración de MEMENTO. PR [#6](https://github.com/Neldark15/swu-companion/pull/6): publicación mediante el webhook de `main`; verificar estado READY y SHA del merge en Vercel, sin sondear el dominio. Este cambio no incluye SQL, OAuth ni migración de cuentas. La configuración compartida de MEMENTO se prepara por separado.

## 2026-09-12 · ChatGPT · Usuarios, pulsación sostenida y sonido del contador
**Qué cambió:** Nel pidió recuperar la selección de usuarios al escribir nombres. Cada asiento de Premier y Twin Suns ofrece sugerencias con Avatar desde dos caracteres, reutilizando la búsqueda de perfiles de la app. Se conserva el nombre libre para invitados. Las respuestas antiguas se descartan al editar, elegir, cerrar o desmontar; teclado, estado de carga, sin resultados y error de red. Seleccionar completa el nombre sin enviar el formulario ni iniciar partida. Nel añadió pulsación sostenida y sonido: ±1/±5 repiten tras 350ms, cada 140ms, y se detienen al soltar/cancelar; la mesa evita selección de texto. Daño tiene más presencia y armónicos para altavoces pequeños, con volumen 0–100 y prueba de sonido en Ajustes.
**Archivos:** NombreJugadorCalculadora, integración de CalculadoraPage, CSS, BotonVidaCalculadora, useConsola/sonidoCalculadora y extensión opcional compatible de playerSearch; diseño y contexto CLAUDE §5q.
**Cómo verificar:** Build/lint y pruebas de calculadora; navegador con respuestas fuera de orden, selección con teclado/tap, Escape, errores/vacío, cuatro asientos, nombre largo, invitado y recarga. Consulta real de perfiles HTTP200 y selección sin escrituras a cuentas. Hold/tap/cancelación/límites/teclado y guardado; sonido renderizado en OfflineAudioContext con mayor señal que antes y sin recorte, volumen/mute/recarga verificados. Publicación por Vercel READY con SHA integrado.
**Pendiente / notas para el siguiente:** Seleccionar un nombre no vincula estadísticas ni crea duelos; el contador sigue guardando localmente y el flujo de Duelo registrado permanece separado. No llamar initAuth desde esta ruta: el SDK recupera la sesión; initAuth agrega sincronizaciones y efectos de entrada al shell. Sin SQL, permisos nuevos ni escrituras a perfiles.

## 2026-09-12 · ChatGPT · Fuerza en Premier y arte de bases protagonista
**Qué cambió:** Nel autorizó publicar el contador visual de PR #4, añadiendo Fuerza y mejorando el fondo. Las bases que crean Fuerza muestran un control propio por jugador en Premier: crear/gastar, una ficha como máximo, historial/deshacer y conservación entre rondas. Las bases se detectan por habilidad (12 canónicas, cuatro de 25 y ocho de 28 de vida), nunca solo por vida o nombre. Los guardados anteriores con esas bases migran sin reiniciar la mesa. El arte tiene mayor presencia, velos locales para legibilidad y orbe animado de Fuerza.
**Archivos:** CalculadoraPage, SelectorBaseCalculadora, estadoCalculadora, basesCalculadora, calculadora.css, pruebas y diseño; contexto nuevo CLAUDE §5p.
**Cómo verificar:** Build/lint, pruebas de estado y catálogo, Misiones/rutas. Navegador con Jedi Temple 28 y Vergence Temple 25: crear/gastar independiente, Deshacer, ronda, recarga, migración con historial, base normal sin Fuerza, Twin Suns conserva interfaz e imágenes reales cargadas. Móvil, horizontal y escritorio con controles táctiles de 44px; movimiento reducido y efectos opcionales. Publicación por merge de PR #4; verificar READY y SHA del merge en Vercel.
**Pendiente / notas para el siguiente:** Validación física de teléfono pendiente. Fuerza es un marcador manual: la mesa resuelve las condiciones y límites de cada habilidad, incluidas las tres activaciones de Mystic Monastery. No autoaplicar habilidades ni crear Fuerza cada ronda. Sin SQL, variables nuevas ni despliegue del servidor de juego online.

## 2026-09-12 · ChatGPT · Contador principal con selector de bases
**Qué cambió:** A pedido de Nel, la consola visual ocupa **Contador de daños** (`/contador`), con Twin Suns en `/contador/mesa`; se retira la casilla duplicada de Calculadora y `/calculadora` queda como alias. Cada jugador elige una base real: imagen, nombre y vida impresa se cargan automáticamente y se guardan con la partida. Selector local primero, búsqueda/paginación/actualización y alternativa manual. Completa cachés parciales sin quitar las bases ya guardadas, incluso ante un fallo de red. La imagen aparece de fondo; tocar la vida muestra la carta completa con ajustes. Los guardados previos del contador visual migran sin perder estado.
**Archivos:** Módulo calculadora, router, Home/SideNav/MoreNav, destinos de Amistosas/Misiones y dos contadores anteriores. Pruebas de estado/catálogo y de destinos de misiones. Diseño actualizado y contexto CLAUDE §5o.
**Cómo verificar:** Build/lint (0 errores, 6 advertencias previas), programas `calculadora-estado` y `calculadora-bases`, `npm run misiones` y `actualizacion-rutas`. Navegador con catálogo real: 91 bases, Energy Conversion Lab 25HP y Data Vault 33HP; selección no inicia partida, HP protegido, undo/recarga conservan base, cuatro jugadores, vista previa y caché offline; caché parcial de una base, descarga fallida y recuperación por reintento. Viewports 320×568, 390×844, 812×375 y 1280×900; se corrige el área táctil del número para evitar solapes en paneles con subtítulo.
**Pendiente / notas para el siguiente:** PR #4, pendiente de publicación. Se conserva **Duelo registrado** en `/contador/registrado` y su mesa en `/contador/registrado/mesa`, con acceso desde preparación/ajustes. Allí siguen el guardado previo, Amistosas y Misiones; no se acreditan resultados desde la consola manual. Sin SQL ni escrituras de prueba a usuarios reales. Validación física de teléfono pendiente.

## 2026-09-12 · ChatGPT · Cierre de ronda visible en la calculadora
**Qué cambió:** Nel no encontraba cómo restablecer las fichas. El acceso oculto en «Ronda 01» se reemplaza por «Siguiente ronda · Restablecer fichas», visible junto a los tokens y también dentro de su panel. Cada ficha muestra Tomada/Disponible según su reclamación de esta ronda; la iniciativa conservada aparece reclamable. La confirmación explica el reagrupamiento, las fichas y que las vidas se conservan. Se evita apilar diálogos y se bloquea avanzar tras una eliminación. Los paneles móviles pequeños reservan una fila propia para el número y otra para ±, sin solapes.
**Archivos:** `CalculadoraPage.tsx`, `calculadora.css` y nota en el diseño de la calculadora.
**Cómo verificar:** Build/lint y `scripts/calculadora-estado.test.mts`; prueba independiente en Chrome móvil: reclamar las tres fichas, abrir Plan bloqueado, cancelar/confirmar nueva ronda, conservar vidas/dueño de iniciativa, volver a reclamar y Deshacer. Ambos accesos quedan bloqueados en fase final. Cinco viewports sin recortes/solapes; en teléfonos cortos se oculta el botón deshabilitado durante la fase final para conservar espacio de los controles.
**Pendiente / notas para el siguiente:** Se actualiza la rama del PR #4; todavía no se publica en producción. No cambia el modelo ni el guardado de las partidas existentes.

## 2026-09-12 · ChatGPT · Calculadora casual animada a pantalla completa
**Qué cambió:** Nueva `/calculadora` pública para Premier (2) y Twin Suns (3/4), accesible desde Mini Juegos, menú lateral y Contador. Nombres y vida impresa configurables, display de siete segmentos, órbitas, encendido, ondas/partículas de daño, curación y sonido opcional. Vida ±1/±5 o cantidad exacta, frente a frente, fichas manuales, rondas, deshacer y guardado local validado. Confirmación antes de reemplazar partida. Se respetan movimiento reducido, pestaña oculta y safe areas; Fullscreen/Wake Lock opcionales con limpieza. Sin cambios en tarjeta de jugador, contadores previos, datos cloud ni juego online.
**Archivos:** `src/features/calculadora/`, `scripts/calculadora-estado.test.mts`, rutas y tres accesos. Diseño y verificación en `docs/superpowers/specs/2026-09-12-calculadora-casual.md`.
**Cómo verificar:** `npx tsx scripts/calculadora-estado.test.mts`, `npm run lint` y `npm run build`. Navegador: toques rápidos, vida personalizada, cantidades exactas, deshacer, recarga, fichas, eliminación, cancelación de nueva partida, red desconectada tras cargar, Escape y fallo de guardado. Cinco viewports (320×568, 360×740, 390×844, 812×375, 1280×900) sin solapes/recortes de botones. En paneles cortos los saltos de 5 están al tocar el número. Revisión independiente corrigió liberación de iniciativa al caer su dueño y una solicitud de Fullscreen terminada después de salir.
**Pendiente / notas para el siguiente:** Rama `feature/calculadora-casual`; revisión antes de publicar. Las fichas registran dueños, no aplican efectos automáticamente. Twin Suns termina al cerrar la fase de la primera eliminación; se informa curación de 5 al eliminador sin inventar autor. No se publican estadísticas. Emulación en Mac; rendimiento, sonido y comportamiento de Safari en teléfono físico aún por medir.

## 2026-09-09 · Claude · Jugar online publicado en Inicio, con el catálogo retenido
**Qué cambió:** Se integró `feature/jugar-online` a `main` (merge sin fast-forward) y con eso «Jugar online» queda visible en Inicio → Mini Juegos. Antes de publicar se revisó la rama entera con siete lentes y refutación adversarial de tres votos por hallazgo: **37 confirmados**, ninguno bloqueante para el cliente; los de gravedad alta viven en `services/juego/`, que no está desplegado. Tres cambios propios sobre lo que ChatGPT entregó:
1. **Se retiró `services/juego/fixtures/catalogo-cartas.json.gz` del repositorio** (y se agregó al `.gitignore`). `motor-lock.json:8` y `THIRD_PARTY_NOTICES.md` declaran por escrito que ese archivo salió de `admin.starwarsunlimited.com/api/cards` con el scraper de Forceteki — el sitio que el §3h-ter dice que **no se toca** porque los términos de FFG prohíben literalmente «bots, scrapers» y Nel decidió respetarlo. El repo es público y son 1,95 MB de texto de reglas de 2.358 cartas. Es una decisión de Nel, no de un agente; el archivo sigue en la rama y el motivo quedó escrito en `fixtures/LEEME.md`.
2. **Una `VITE_JUEGO_URL` mal escrita ya no tumba la app entera.** `normalizarUrlJuego` lanza, y se llamaba dentro del constructor del cliente sin nada debajo: `juego.swusv.com` sin protocolo mandaba toda la app al ErrorBoundary raíz, y en la PWA instalada no hay barra de direcciones para salir. Ahora cae en la misma pantalla de «todavía no está encendido», con un aviso que dice qué forma tiene que tener la variable.
3. **La pantalla sin servicio se ganó la baldosa:** dice qué va a ser el módulo y qué se puede ir haciendo, en vez de solo «no disponible».
**Archivos:** merge de la rama; `src/features/jugar/JugarPage.tsx`, `src/features/jugar/BancoJugar.tsx` (selector de estado del servicio en el banco DEV), `services/juego/fixtures/LEEME.md`, `services/juego/THIRD_PARTY_NOTICES.md`, `.gitignore`.
**Cómo verificar:** `npm run build` y `npm run lint` (0 errores, las 6 advertencias de siempre); las 4 pruebas del cliente (`jugar-cliente`, `jugar-conexion`, `jugar-mazos`, `jugar-vista`) y las **29 de motor+salas** pasan — `jugar-conexion` necesita `npm ci` dentro de `services/juego/`. `npm run liga` y `scripts/actualizacion-rutas.test.mjs` siguen pasando. En `/banco-jugar?servicio=vacio` y `?servicio=malo` se ven a 390×844 las dos pantallas que hoy sí puede alcanzar la gente. `socket.io-client` NO entra al bundle de entrada: vive solo en el chunk de `JugarPage` (92 KB). Precache 298 → 303 entradas.
**Pendiente / notas para el siguiente:** El servicio NO está desplegado y `VITE_JUEGO_URL` está vacía en Vercel: la baldosa lleva a la pantalla de «todavía no está encendido». **Antes de encenderlo** hay que resolver de dónde sale el catálogo de cartas (ver punto 1) y arreglar cuatro cosas del servicio que la revisión confirmó: el tope de recibos deja la partida muerta y a las dos cuentas fuera del módulo hasta reiniciar el proceso (`salas.mjs:156`, ni `concede` pasa); no hay salida si se cae el socket con la partida abierta (`JugarPage.tsx:164`); `/health` y el corte de OPTIONS están DEBAJO de `limitarIP` (`servidor.mjs:70`), así que 480 peticiones sin token dejan el healthcheck en 429 → Traefik lo marca unhealthy → 404 sin un error en los logs; y el servicio no escribe una sola línea de operación. Menores: los rótulos que deciden la jugada («Top», «Bottom», «Draw a card») salen en inglés; «El servicio se reinició» también se muestra cuando falló el motor con una carta; a 390 px quedan ~153 px por arena. Nunca se probó en un teléfono físico ni una partida completa contra el servicio real. El informe completo de los 37 hallazgos está en el resultado del workflow de esta sesión.

## 2026-09-09 · ChatGPT · Jugar online: módulo y uniones rápidas
**Qué cambió:** Se movió el acceso rápido a **Jugar online** dentro de **Mini Juegos** (`/jugar`) para que aparezca en esa grilla, y se mejoró el ingreso por código en sala para evitar intentos inválidos. El campo ahora acepta solo `A-Z2-9`, lo normaliza a 10 caracteres, muestra feedback cuando el formato no es correcto y bloquea el botón de unión hasta que el código sea válido y el mazo esté listo.
**Archivos:** `src/features/home/HomePage.tsx`, `src/features/jugar/JugarPage.tsx`.
**Cómo verificar:** `npm run lint` (0 errores, 6 advertencias preexistentes), `npm run build` exitoso; sin cambios de servicios ni schema. En móvil y escritorio, probar `/` → Mini Juegos → Jugar online y validar que el botón de “Entrar a la sala” no habilita hasta pegar un código de 10 chars válidos.
**Pendiente / notas para el siguiente:** Confirmar configuración de producción de juego en `services/juego` (`VITE_JUEGO_URL`, `JUEGO_ORIGENES`, SSL/proxy) y desplegar; el front ahora tiene la nueva ruta visual pero depende de ese servicio activo para funcionar.

## 2026-09-08 · ChatGPT · Jugar online Premier privado
**Qué cambió:** Primera beta aprobada por Nel: partidas reales Premier casual BO1 entre dos usuarios, salas por código, mazos propios o JSON, preparación, tablero móvil/escritorio y reconexión. Motor automático Forceteki fijado y servicio propio autenticado, con vistas privadas y resultado. Tarjeta de jugador, HomePage, módulos previos y estadísticas conservados.
**Archivos:** `services/juego/`, `src/features/jugar/`, rutas/menús, pruebas y fixtures, `scripts/vite-jugar.config.mts`, variables de ejemplo e ignores. Diseño/plan en `docs/superpowers/`; operación en README del servicio, reglas en CLAUDE §5n y AGENTS.
**Cómo verificar:** Node24: build y lint pasan (0 errores, 6 avisos previos); 29 pruebas motor+salas sin skips, programas mazos/cliente/vistas y 7 pruebas de reconexión Socket.IO pasan. Revisiones independientes cerraron fallos de comando por carta Improvise, cupo concurrente de sockets y respuesta vieja al iniciar otra partida. Dos usuarios en navegador: setup, recursos, unidades, habilidad Han, cambio de ronda, ataque/daño de base, ampliación, recarga, concesión y regreso al lobby. Móvil 390×844 y escritorio 1280×900 revisados; banco/identidades de prueba/servicio fuera del build.
**Pendiente / notas para el siguiente:** Rama `feature/jugar-online`, PR borrador [#3](https://github.com/Neldark15/swu-companion/pull/3), implementación `7bb3422` + `032db71`; no está publicado el servicio ni se aplicó SQL/DNS. Necesita proceso Node24 único con volumen, HTTPS, Auth/orígenes y VITE_JUEGO_URL para habilitar producción. Reinicios interrumpen partidas sin adjudicar ganador, mientras la desconexión de red sí permite volver al proceso vivo. Docker incluido, despliegue Docker no probado. Compatibilidad limitada al pin/sets y cartas implementadas; rechazos explícitos. Sin cuentas ni datos de prueba en Supabase real. No se midió teléfono físico.

## 2026-09-07 · ChatGPT · Publicación autorizada del escáner y funciones
**Qué cambió:** Nel autoriza explícitamente publicar la tanda del PR #2: escáner automático, faltantes del mazo y accesos. Se prepara la integración de `feature/escaner-y-funciones` en `main`, conservando la tarjeta de jugador. La autorización sustituye el estado de borrador descrito en la entrada anterior.
**Archivos:** Implementación `400ed32`, esta constancia y corrección del enlace a `/profile` en el estado sin perfil de PanelFaltantesMazo. Sin SQL ni cambios de configuración del servicio de datos.
**Cómo verificar:** Se repiten build y lint (0 errores; 6 advertencias previas), las cinco pruebas del escáner/acceso/faltantes y la exclusión de banco/fixtures del build. El preview de Vercel pasa. Antes de integrar se verifica que el proyecto `swu-companion` enlaza `Neldark15/swu-companion`, producción `main`, dominios `swusv.com` y `www.swusv.com`. La publicación se confirma por SHA integrado y estado READY/PROMOTED en la API de Vercel.
**Pendiente / notas para el siguiente:** La validación física de cámara, fundas y reflejos sigue pendiente; las pruebas simuladas no se presentan como precisión real en todos los móviles. No se crearon cuentas ni guardados cloud durante pruebas. La cola durable offline sigue fuera de esta tanda. El resultado final del despliegue se consulta en el PR #2 y sus comprobaciones.

## 2026-09-07 · ChatGPT · Escáner automático y funciones sin rediseño
**Qué cambió:** Se conserva la tarjeta de jugador. El escáner corrige el encuadre físico en móvil y separa arte/OCR, confirma con dos fotogramas, descarta lecturas antiguas, recupera cámara/lectores y evita reofrecer la misma carta hasta retirarla/cambiarla. El modal ahora usa Sheet para que la barra móvil no tape Agregar. Guardado local con resultado verificable y lectura de existencias por perfil. También: faltantes de copias físicas en mazos con enlaces a mercado filtrado, Mercado móvil correcto y formularios de registro/recuperación directos.
**Archivos:** ScanPage, cardScanner/cardHash, encuadreEscaner/cicloEscaner, collectionService, PanelFaltantesMazo/faltantesMazo, DeckBuilderPage, ExplorePage, TabBar, WelcomeHome y ProfilePage/accesoPerfil. BancoEscaner y cinco fixtures oficiales solo DEV; plan y reglas en CLAUDE §5m y AGENTS.
**Cómo verificar:** Build y lint completos pasan (0 errores, las mismas 6 advertencias previas). Pasan escaner-imagen, escaner-encuadre, escaner-ciclo, acceso-perfil y deck-faltantes. Reproducción antes: 2/20 fotogramas centrados reconocidos; después: 80/80 incluyendo pequeñas variaciones, más cinco imágenes recortadas. Banco a 390×844: detección automática de unidad/líder, confirmación y guardado en memoria, panel de faltantes y enlace a mercado; registro y recuperación directos. Se verifica que banco y cinco imágenes no entran en build/precache. Revisión independiente sin bloqueantes pendientes.
**Pendiente / notas para el siguiente:** No se ha publicado esta tanda en producción ni aplicado SQL. La cámara física, reflejos, fundas y latencia en teléfonos necesitan validación real. No se crearon cuentas ni escrituras cloud en pruebas; el mercado queda protegido por AuthGate. La cola durable offline se pospuso al priorizar el escáner; el envío de colección a nube sigue siendo de mejor esfuerzo. La precisión simulada no es una tasa real de reconocimiento de cualquier carta.

## 2026-09-07 · ChatGPT · Publicación autorizada del Taller Kyber
**Qué cambió:** Nel autorizó llevar las mejoras visuales a producción. Se prepara la integración de `feature/taller-kyber-materiales` mediante PR a `main`, que dispara el despliegue automático de Vercel. Alcance del código: el taller y su cabecera; sin SQL ni cambios de datos.
**Archivos:** Implementación de `836457c` y esta entrada de publicación.
**Cómo verificar:** Se repitieron build, lint (0 errores; 6 advertencias fuera del taller) y las tres pruebas de perfiles, geometría y encuadre; todas pasan. Revisión independiente confirmó el banco solo DEV. Antes de publicar se verificó que Vercel enlaza `Neldark15/swu-companion`, rama de producción `main`, con `swusv.com` entre sus dominios. Confirmar el SHA integrado y estado `READY`/`PROMOTED` mediante la API de Vercel.
**Pendiente / notas para el siguiente:** La entrada anterior describe el estado previo a esta autorización. La evidencia final del despliegue queda en el PR y sus comprobaciones de Vercel. El rendimiento en un teléfono físico aún no fue medido; no se realizaron compras ni guardados de cuenta durante las pruebas.

## 2026-09-07 · ChatGPT · Taller Kyber: materiales 3D y editor móvil
**Qué cambió:** Prueba limitada al taller, basada en la maqueta móvil aprobada. Metal cepillado y agarres con mapas deterministas, microbiseles, herrajes redondeados, alojamiento del cristal, iluminación de estudio y halo suave. Más detalle en Faro/Blindaje. Editor compartido con el banco DEV, cuatro pasos, carrusel horizontal y encuadres Detalle/Completo. Recuperación de saldo/inventario sin perder la edición. Se incorpora el contexto compartido creado por Claude conservando su entrada anterior.
**Archivos:** `src/features/sable/` (editor, escena, geometría, materiales, entorno y miniaturas); `Header.tsx` omite la cabecera duplicada solo en el taller; pruebas `kyber-geometria.test.mts` y `kyber-encuadre.test.mts`; plan en `docs/superpowers/plans/2026-09-07-taller-kyber.md`; contexto en CLAUDE.md §5l y AGENTS.md.
**Cómo verificar:** `npm run build`, `npm run lint` (0 errores; 6 advertencias preexistentes fuera del taller), `npx tsx scripts/sable-perfiles.test.mts`, `npx tsx scripts/kyber-geometria.test.mts`, `npx tsx scripts/kyber-encuadre.test.mts`. Todas pasan. Banco revisado a 360×740, 390×844, 820×1180 y 1280×900, con cambios de pieza/material/cristal/color, encuadre y guardado local. Revisión independiente sin bloqueantes pendientes.
**Pendiente / notas para el siguiente:** Rama `feature/taller-kyber-materiales`, prueba local en `/banco-sable-3d`; sin publicar ni aplicar SQL. No se hicieron compras ni guardados de cuenta reales. Medir rendimiento en un teléfono físico antes de prometer FPS; movimiento reducido, WebGL fallback y liberación GPU revisados en código. El shell exige `.env.local` válido incluso para el banco (detalle §5l). Catálogo oculto, reglas de créditos y RPC se conservan.

## 2026-09-07 · Claude · Se crea el contexto compartido para agentes
**Qué cambió:** Se agregan `AGENTS.md` (resumen autocontenido que remite al `CLAUDE.md` por §) y esta `BITACORA.md`; al `CLAUDE.md` solo se le antepone una cabecera que apunta a los dos. Sin cambios de código ni de base.
**Archivos:** `AGENTS.md`, `BITACORA.md`, cabecera de `CLAUDE.md`.
**Cómo verificar:** `npm run build` sigue pasando (no se tocó código); leer `AGENTS.md` §3–§5 y confirmar que los comandos existen en `package.json`.
**Pendiente / notas para el siguiente:** Estado al día de hoy: `main` == `origin/main` en 8b91159 (2026-09-06, «la tienda — repetidas a créditos y sobres que se compran»), árbol limpio. Liga PUENTE 3 en demo cerrado con `publica = false` y 120 inscritos `[demo]`: borrarlos con el SQL de CLAUDE.md §5j antes de abrirla. `docs/torneo-2026-08-15-datos.md` no se carga a Supabase hasta tener las 12 partidas. TODOs en código: QR real en `JoinEventPage.tsx` y Realtime en `EventLobbyPage.tsx`. Rama remota `claude/app-scifi-design-lkdx1i` sin merge (decidir). La «Estructura de carpetas» del `CLAUDE.md` está vieja; el resto del archivo es la fuente de verdad.
