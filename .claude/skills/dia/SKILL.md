---
name: dia
description: Digest diario de planning: cómo va el mes contra el plan, qué cambió desde ayer, alertas de cobertura y las preguntas para cada coordinador. Se corre cada mañana antes de las reuniones.
---

# Digest del día

Objetivo: que ella llegue a su primera reunión sabiendo qué pasó, qué se mueve y qué tiene
que decidir. **Máximo una pantalla.** Si no cabe, sobra algo.

## 1. Config

Leer `config.json`. Si no existe o no trae `columnas`, se para acá y se responde:

> No hay `config.json`. Basta con correr `/configurar` una vez y volvemos a esto en 2 minutos.

De `config.json` sale también qué archivos usar (`archivos.tracking`, `archivos.inventario`
si están declarados). Si no están, listar `datos/` y usar el CSV de tracking más reciente;
indicar en el digest cuál se usó. Si hay dos candidatos y no es obvio, preguntar antes de correr.

**Los archivos de ejemplo no son datos.** Al listar `datos/`, descartar todo lo que empiece por
`ejemplo-`. Si el único candidato es un `ejemplo-*.csv`, no se produce digest; se responde:

> En `datos/` solo hay archivos de ejemplo. Falta el export del mes para correr el digest.

Si se corre a propósito sobre un ejemplo (porque así se pidió), el digest abre con esta línea,
antes del titular:

> **DATOS DE EJEMPLO — no son cifras de la empresa.**

## 2. Bitácora anterior

Listar `bitacora/` y leer **la entrada de fecha más reciente** (no la de ayer calendario: la
última que exista). De ahí salen tres cosas, y son el músculo proactivo:

- lo que ya estaba observado (para comparar, no para repetir),
- lo que quedó en **Vigilar** con su umbral (¿lo cruzó hoy?),
- las **Preguntas abiertas** (¿siguen abiertas? no repetirlas sin decir que van dos días).

Si `bitacora/` está vacía, no se inventa comparación: se arranca la serie hoy.

## 3. Correr el motor

```bash
# desde la raíz del proyecto
node scripts/planning.mjs tracking  <archivo de tracking>
node scripts/planning.mjs cobertura <archivo de inventario>   # solo si hay archivo
```

Leer el JSON completo antes de escribir. Los campos que se usan:

- tracking: `total.{venta,plan,brecha,cumplimiento_pct}`, `por_pais`, `por_familia`,
  `por_pais_familia` (país × familia, ya sumado por el motor), `top_desviaciones` (ya viene
  ordenado por volumen, **cortado en 15**), `top_desviaciones_es_parcial`,
  `calidad.{lineas,lineas_sin_venta_o_plan,pct_sin_venta_o_plan}`.
- cobertura: `umbrales`, `conteo.{total,quiebre,sobre_inventario,ok,dato_incompleto,demanda_en_cero,cerca_del_umbral}`,
  `quiebre[]`, `sobre_inventario[]`, `cerca_del_umbral[]` (con `hacia` y `margen_dias`),
  `dato_incompleto[]` (con `falta`), `demanda_en_cero[]`, `listas_cortadas`,
  `calidad.{dato_incompleto,demanda_en_cero,pct_incompletas}`.

Si un comando falla, el error dice qué columna falta: arreglar el mapeo en `config.json` o
mandarla a `/configurar`. **No calcular nada a mano para rodear el error.**

### El corte del período — antes de escribir

El tracking normal es **el mes al día de hoy**. El primer día hábil del mes el acumulado
arranca casi en cero: un digest escrito sin mirar esto titula una caída del 90% que no existe.

Antes de redactar nada, deducir del archivo a qué período corresponde (el nombre del archivo,
la columna de mes, lo que diga `config.json`). Si no se deduce con certeza, **preguntar**:

> ¿A qué período corresponde este export: agosto al día de hoy, agosto cerrado, u otro?

El período elegido se anota en el encabezado de la bitácora y manda sobre la comparación:

- **Mismo período que la última bitácora** → se escribe «Lo que cambió desde <fecha>» normal.
- **Período distinto** → esa sección **no se escribe**. En su lugar va, literal:

  > Corte nuevo (<período anterior> → <período nuevo>): no hay comparación válida.

## 4. Escribir el digest

Plantilla literal. Copiarla y llenarla; borrar la sección que no tenga contenido real.

```markdown
# Digest · <AAAA-MM-DD>

<Titular en UNA línea: mes contra plan, con número y porcentaje.
Ej.: "Agosto va 128,400 cajas abajo del plan (91% de cumplimiento) sobre 389 líneas.">

## Lo que cambió desde <fecha de la última bitácora>
- <comparación con número: qué empeoró, qué mejoró, qué cruzó un umbral que estaba en Vigilar>
- <si no hay bitácora previa: "Primera corrida. No hay contra qué comparar; desde mañana esta sección tiene la tendencia.">
- <si el período no es el mismo que el de la última bitácora, la sección entera se reemplaza por: "Corte nuevo (<período anterior> → <período nuevo>): no hay comparación válida.">

## Las 3 desviaciones más grandes (en volumen)
- <sku/país/familia>: <brecha> cajas contra plan (<venta> vs <plan>).
  HIPÓTESIS: <causa posible>. Se comprueba <cómo, con qué dato o a quién se le pregunta>.
- <ídem>
- <ídem>

## Cobertura
- <conteo.quiebre> SKU en riesgo de quiebre (< <min> días) · <conteo.sobre_inventario> en sobre-inventario (> <max> días) · <conteo.ok> ok.
- Peores por quiebre: <sku> <país> <días> d · <sku> <país> <días> d · <sku> <país> <días> d
- Peores por sobre-stock: <sku> <país> <días> d · <sku> <país> <días> d
- <conteo.dato_incompleto> líneas con dato incompleto (falta inventario, demanda o ambos) · <conteo.demanda_en_cero> con demanda en cero.

## Se está acercando
- <de `cerca_del_umbral[]`, ordenado por `margen_dias` de menor a mayor>: <sku> <país> <dias_cobertura> d, a <margen_dias> d de <hacia>.
- <si además estaba en Vigilar de la bitácora anterior, decirlo con el número de esa fecha>

## Para decidir hoy
- <decisión que ya se puede tomar sin más análisis, con el número que la sostiene>
- <si no hay: "Nada maduro para decidir hoy.">

## Preguntas para el equipo
- <Coordinador>: <país/familia>, <número exacto>. ¿<pregunta concreta>?

## Calidad del dato
- Tracking: <calidad.lineas_sin_venta_o_plan> de <calidad.lineas> líneas sin venta o sin plan (<pct_sin_venta_o_plan>%). <Qué no se puede afirmar por eso.>
- Cobertura: <calidad.dato_incompleto> líneas con dato incompleto (<calidad.pct_incompletas>%) · <calidad.demanda_en_cero> con demanda en cero (SKU sin movimiento, no es dato sucio).
- <si alguna lista vino cortada (`top_desviaciones_es_parcial`, `listas_cortadas`), decirlo: lo mostrado no es el universo completo.>
```

Reglas de la plantilla:

- **Nunca reordenar `top_desviaciones` por porcentaje.** El motor ya las ordena por volumen y
  hay una prueba que lo garantiza. Un -50% sobre 2 cajas no es noticia. Tampoco trae porcentaje:
  no se calcula acá.
- **Prohibido sumar `top_desviaciones` a mano.** Viene **cortada en 15** y
  `top_desviaciones_es_parcial` avisa cuándo hay más: sumar esas 15 da un total falso. El agregado
  por país y familia sale de **`por_pais_familia[]`**, que el motor calcula sobre todas las líneas.
- **Prohibido calcular días de cobertura o márgenes a mano.** «Se está acercando» sale entero de
  `cerca_del_umbral[]` (`dias_cobertura`, `margen_dias`, `hacia`) y del `conteo.cerca_del_umbral`.
  Restar umbral menos días leyendo el CSV es justo lo que la regla número uno prohíbe.
- **Toda hipótesis lleva la palabra HIPÓTESIS y cómo comprobarla.** Sin eso, no se escribe.
- La pregunta va **al coordinador exacto con el dato adjunto**: nunca un "revisar Honduras", sino
  "Honduras, familia Salsa: -40,000 cajas contra plan, concentrado en 2 SKU. ¿Es quiebre, es el
  cliente X, o el plan estaba inflado?". Ese número sale de la fila de `por_pais_familia[]`
  (país Honduras, familia Salsa) y los SKU que lo concentran, de `top_desviaciones`.
- Si `calidad.pct_sin_venta_o_plan` del tracking o `calidad.pct_incompletas` de cobertura pasa
  del 5%, **la advertencia va arriba del titular**, no al final: un digest impecable sobre datos
  a medias es peor que ninguno.
- **`dato incompleto` y `demanda en cero` no se mezclan.** Lo primero es dato sucio y se reporta
  con qué falta (`falta`); lo segundo es un SKU sin movimiento, que es un hecho del negocio.
  Un inventario vacío es dato incompleto, no riesgo de quiebre.
- Volúmenes con separador de miles, sin decimales. Sin emoji. Sin relleno.
- Si de verdad no hay nada: escribir **"Sin novedades que ameriten acción"** con el titular y la
  calidad del dato, y parar. Inventar hallazgos es la forma más rápida de que deje de leerlo.
- Nada de esto es el número oficial de la empresa. Es la lectura del copiloto; ella decide.

## 5. Bitácora del día

**Si `bitacora/<AAAA-MM-DD>.md` ya existe, no se reescribe.** Una mañana normal son `/dia`,
`/coberturas` y `/reunion` sobre el mismo día: se lee el archivo y las líneas nuevas se agregan
**dentro de las secciones que ya están**. Un día es un archivo con cuatro secciones, no cuatro
entradas. Si el encabezado ya declara un período distinto al de esta corrida, anotarlo en la
línea nueva en vez de cambiar el encabezado.

Escribir `bitacora/<AAAA-MM-DD>.md` con el formato de `CLAUDE.md`, con el período y el archivo
en el encabezado — sin eso, mañana no hay forma de saber si la comparación es válida:

```markdown
# <AAAA-MM-DD> · digest · período <cuál> · archivo <cuál>

## Lo que vi
- <hechos con número, uno por línea>

## Lo que cambió desde <fecha anterior>
- <comparación; "nada relevante" también es respuesta>

## Vigilar
- <cosa concreta> → dispara si <umbral con número>

## Preguntas abiertas
- <pregunta> → <a quién>
```

Lo que quede en **Vigilar** con su umbral es lo que mañana llena "Se está acercando".
Sin umbral numérico, esa línea no sirve: no se puede comprobar si lo cruzó.
