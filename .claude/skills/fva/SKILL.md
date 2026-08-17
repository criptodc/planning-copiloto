---
name: fva
description: Mide si los ajustes del consenso mejoraron o empeoraron el pronóstico contra la venta real, y qué área sesga hacia arriba. Se corre al cerrar el ciclo, cuando ya hay venta real del mes que se pronosticó, o cuando ella pregunta por qué el forecast sale sobreestimado.
---

# FVA · Forecast Value Added

FVA mide si **cada ajuste al baseline mejoró o empeoró el pronóstico** contra la venta real, y
**qué área sesga sistemáticamente**. Casi ninguna empresa lo mide: por eso la reunión de consenso
se gana con la opinión más fuerte. Con FVA se gana con track record.

Es el cierre del ciclo y el remedio directo a su dolor #1: si el forecast sale sobreestimado, esto
dice **quién lo sube y si esa subida sirve para algo**.

## 0. Si todavía no hay historia, hoy no se corre el FVA: se guarda el snapshot

**Esta es la única skill que no puede correr el día 1, y la única que ataca directo el dolor #1.
Por eso hay que decirlo el día 1, no en noviembre.**

El FVA compara el consenso **tal como se cerró** contra la venta real. Si la herramienta de IBP
sobrescribe el consenso al abrir el ciclo siguiente, ese número **desaparece** y hacia atrás no se
reconstruye: no hay versión anterior de dónde sacarlo. Sin tres ciclos guardados no hay patrón, y
sin patrón no se sostiene ninguna afirmación sobre el sesgo de un área.

Si `datos/fva-historia.csv` no existe o trae menos de 3 meses cerrados, la acción de hoy **no** es
correr el motor: es **guardar el snapshot de este ciclo antes de que se edite**.

1. Exportar el consenso del ciclo **ya congelado**, antes de que arranque el ciclo siguiente.
2. Agregarlo a `datos/fva-historia.csv` con estas columnas: `baseline`, `consenso`, `area`,
   `familia`, `mes`, más `sku` y `pais` si el export los trae. La columna `real` se deja **vacía**
   (vacío no es cero).
3. Al cerrar el mes, volver al archivo y llenar `real` con la venta de ese mes.
4. Repetir cada ciclo: los snapshots se acumulan, no se pisan. Al tercero con venta real ya se
   puede hablar de patrón.

Mientras tanto el motor se puede correr sobre lo que haya, pero el resultado es una **observación
de un ciclo**, nunca un patrón (apartado 6).

## 1. El archivo

Necesita, por línea: **baseline**, **consenso** y **real (venta)**. Con `area`, `familia` y `mes`
el análisis vale cinco veces más — sin `area` no hay diagnóstico por área, solo el global.

Si no existe ese archivo, hay que ayudarla a armarlo: es cruzar el **forecast del ciclo tal como se
cerró** (baseline y consenso, antes del mes) contra la **venta real de ese mes**, por la llave SKU +
país + mes. En Power Query es un merge por esa llave. Reglas al armarlo:

- El consenso tiene que ser el **congelado al cerrar el ciclo**, no el último editado. Si se lee
  un consenso corregido después de ver la venta, el FVA sale falsamente bueno y no sirve.
- `area` es el área **dueña del building block** que movió esa línea. Si una línea la tocaron dos
  áreas, no se reparte por cuenta propia: preguntar cómo se atribuye y dejarlo anotado.
- No rellenar vacíos con cero. Celda vacía se queda vacía; el motor la descarta y la cuenta.

## 2. Correr el motor

```bash
# desde la raíz del proyecto
node scripts/planning.mjs fva <archivo.csv>
```

Si falla por columnas, leer el error y arreglar `config.json` (o correr `/configurar`). No calcular
MAPE a mano ni "aproximar" el sesgo leyendo el CSV.

Campos que devuelve — no usar otros, no existen:

- `global` y cada fila de `por_area` / `por_familia` / `por_mes` traen el mismo bloque:
  `lineas`, `mape_baseline_pct`, `mape_consenso_pct`, `fva_pp`, `wmape_baseline_pct`,
  `wmape_consenso_pct`, `wfva_pp`, `bias_agregado_pct`, `sesgo_promedio_pct`,
  `ajustes_que_mejoraron_pct`
- `por_area_mes` — el mismo bloque, con `area` y `mes`. **Es el único campo que permite ver el
  signo del sesgo ciclo por ciclo**: `por_area` funde los meses y ahí un patrón de 3 ciclos y un
  mes malo se ven idénticos.
- `veredicto` — la frase del motor sobre el global
- `calidad.usables`, `calidad.descartadas` y `calidad.descartadas_pct` — **solo conteos**, no trae
  las filas. El porcentaje **ya viene calculado**: no se divide a mano.
- `por_area` / `por_familia` / `por_mes` vienen **ordenados de peor a mejor `fva_pp`**, y valen
  `null` si el archivo no traía esa columna. `por_area_mes` vale `null` si falta `area` **o** `mes`.

## 3. Leer el veredicto global PRIMERO

Antes de mirar áreas. Si `global.fva_pp` es **negativo**, el proceso de consenso está destruyendo
valor: el baseline estadístico solo pronosticaba mejor que el resultado de la reunión. **Ese es el
titular del reporte, no un detalle del anexo.** Va en la primera línea, con el número.

## 4. Cómo se traduce cada número

| Campo | Qué significa |
|---|---|
| `mape_baseline_pct` | Error promedio del baseline estadístico, en %. |
| `mape_consenso_pct` | Error promedio del número que se aprobó, en %. |
| `fva_pp` | Puntos porcentuales de error que quitó el consenso. **Positivo = el consenso le ganó al baseline. Negativo = el baseline solo era mejor.** |
| `wmape_*` y `wfva_pp` | Lo mismo **ponderado por volumen**: cada línea pesa lo que vende. |
| `bias_agregado_pct` | Sesgo suma sobre suma, no promedio de porcentajes. Es el que se parece al BIAS que reporta un IBP. |
| `sesgo_promedio_pct` | Dirección y tamaño del ajuste, promedio simple. **Positivo = esa área SUBE el número sistemáticamente.** Es el diagnóstico que ella busca. |
| `ajustes_que_mejoraron_pct` | Cuántos ajustes acertaron. **Cerca de 50% = esa área está tirando una moneda**, no aportando conocimiento. |

Tres precisiones que no se pueden saltar:

- **Simple o ponderado no es un detalle.** El MAPE simple deja que un SKU de 900 cajas pese igual
  que uno de 25,000: con un catálogo largo, la cola manda sobre el número y el error de lo que de
  verdad se produce queda escondido. Si el perfil dice que la empresa mide **WMAPE** o **BIAS**,
  el reporte se arma con `wmape_*`, `wfva_pp` y `bias_agregado_pct`, y el encabezado lo dice. Si el
  perfil no lo dice, se reporta el MAPE simple **advirtiendo que no es comparable con el número del
  IBP** — nunca presentado como «el error de forecast de la empresa».
- `sesgo_promedio_pct` mide **cuánto movió el ajuste** (consenso menos baseline), no cuánto se
  pasó contra el real. Un sesgo de +12% con `fva_pp` positivo es un área que sube el número **y
  acierta**: eso no se corrige, se aprende. Sesgo alto **con `fva_pp` negativo** es el problema.
- **`sesgo_promedio_pct` NO es un factor de corrección.** Se calcula
  `(consenso − baseline) / |real|`: el denominador es el **real**, no el baseline ni el monto del
  bloque. Restarle ese porcentaje a un baseline es aplicar un porcentaje calculado sobre otra base,
  y el resultado no es el número que se quería. El campo **describe la dirección y el tamaño del
  sesgo**, y ahí termina. La corrección se **acuerda con el área contra el baseline de su bloque** y
  se anota en `bloques.csv` como **monto absoluto**, con su supuesto.
- Sesgar y tirar una moneda son hallazgos **distintos**, y el segundo es más incómodo: un sesgo se
  puede calibrar conversándolo; 50% de aciertos significa que ese bloque no está agregando
  información.

## 5. Calidad antes que conclusiones

`calidad.descartadas` son las filas con **real = 0** o con baseline / consenso / real vacío. El
MAPE divide entre el real: con real 0 el error se va al infinito, así que el motor las excluye.

**Si `descartadas` pesa contra `usables`, decirlo arriba de todo y antes de cualquier conclusión.**
El corte se lee de `calidad.descartadas_pct`, que ya viene calculado — no se divide de cabeza.
Regla: arriba del **10%** el resultado se reporta con reserva; arriba del **30%** no se sostiene
ninguna afirmación por área. El motor no dice **cuáles** son: si hace falta, abrir el CSV y citar fila y
columna. Un SKU nuevo con real 0 y un SKU que quebró y vendió 0 son cosas distintas y el motor no
las distingue.

## 6. Un ciclo no es evidencia

**Con un solo ciclo no se acusa a un área.** Un mes malo es un mes malo. Hace falta patrón: **3
ciclos o más** con el mismo signo de sesgo. Con un solo mes se escribe como **observación**, con
la palabra "observación", y la acción es medirlo otra vez el ciclo que viene.

El signo ciclo por ciclo **se verifica, no se supone**: sale de `por_area_mes[]`, filtrando por el
área y leyendo el `sesgo_promedio_pct` de cada `mes`. Patrón = tres meses distintos con el mismo
signo. `por_area` no sirve para esto: promedia los meses y +20 / −18 / +19 sale casi en cero.

**Si `por_area_mes` viene `null`** (falta la columna de `area` o la de `mes`), **no se declara
patrón**: se escribe OBSERVACIÓN, se anota qué columna falta y se mide el ciclo que viene.

Si ya hay 3+ ciclos con el mismo signo, eso **sí** va a `memoria/aprendizajes.md` (patrón
comprobado, con los ciclos y los números). Con menos, va a la bitácora del día.

## 7. Cómo se redacta esto

Se presenta como **aprendizaje del proceso, no como examen a personas**. Redactado como reproche,
el área deja de registrar sus building blocks o los registra sin firmar, y se pierde el
instrumento entero — que es el único que puede arreglar el sobre-inventario.

- Se nombra el **área y el bloque**, nunca a la persona.
- Se abre por lo que el proceso **sí** aporta: si un área tiene `fva_pp` positivo, se dice primero.
- El sesgo se escribe como **calibración pendiente**, no como error: "Comercial viene +15% arriba
  del baseline hace 3 ciclos" y no "Comercial infla el forecast".
- La pregunta cierra hacia adelante: *"¿qué está viendo Comercial que el baseline no ve?"* Puede
  haber una razón real (una promoción que el modelo no conoce) y esa razón es información valiosa.
- No se compara un área contra otra en público. Cada una contra su propio baseline.

## 8. El reporte

**Primer paso, antes de escribir una línea del reporte: cerrar el libro de decisiones.**

1. Abrir `memoria/decisiones.md`. Si no existe, crearlo copiando `memoria/decisiones.EJEMPLO.md`.
2. Buscar las decisiones cuyo **mes ya cerró** y tengan el campo **Resultado vacío**.
3. Llenar cada una con el número de este ciclo: qué pasó contra lo que decía el supuesto, con la
   cifra que sale del motor o de la celda citada. Si el dato de este ciclo no alcanza para
   contestarla, se anota **qué falta** — no se deja el campo en blanco otra vez.

Es el único momento del mes en que se sabe cómo salió lo que se decidió. Saltarlo deja vacío para
siempre el campo que convierte el libro en track record. Y **una decisión de un mes ya cerrado con
Resultado vacío es un hallazgo del reporte**, no una tarea administrativa: significa que se decidió
algo y nadie volvió a ver si sirvió.

Plantilla literal. Copiarla y llenarla; borrar la sección que quede sin contenido real.

```markdown
# FVA · <archivo> · ciclo <mes> · <AAAA-MM-DD>

> CALIDAD: <n> líneas usables, <n> descartadas (<n>%) por real en cero o campos vacíos.
> <Con más de 10%: "El resultado se lee con reserva." Con más de 30%: "No alcanza para afirmar nada por área.">

> MÉTRICA: <WMAPE y BIAS, ponderados por volumen — la misma métrica que mide la empresa (perfil). | MAPE simple: cada línea pesa igual, un SKU de 900 cajas pesa como uno de 25,000. **No es comparable con el número del IBP.**>

**Veredicto:** <el consenso quitó <n> pp de error al baseline | EL CONSENSO AGREGÓ <n> pp DE ERROR: el baseline solo pronosticaba mejor>.
MAPE baseline <n>% → MAPE consenso <n>%. <n> líneas.
**Sesgo global:** <+n>% <(el consenso sube el número contra el baseline) | (lo baja)>.
**Aciertos:** <n>% de los ajustes mejoraron el pronóstico.

## 1. Por área

| Área | Líneas | MAPE base | MAPE consenso | FVA (pp) | Sesgo | Aciertos |
|---|---|---|---|---|---|---|
| <área> | <n> | <n>% | <n>% | <+/-n> | <+/-n>% | <n>% |

- <área>, FVA <+/-n> pp: <qué dice ese número en una línea>.
- <área>, sesgo <+n>% con <n>% de aciertos: <sube el número y acierta → es conocimiento real | sube el número sin acertar → calibración pendiente | 50% de aciertos → ese bloque no está agregando información>.
- OBSERVACIÓN (1 ciclo, no es patrón): <hallazgo>. Se confirma midiendo los próximos 2 ciclos.
- PATRÓN (<n> ciclos, verificado en `por_area_mes`): <área> con sesgo <+/-n>% en <mes>, <+/-n>% en <mes>, <+/-n>% en <mes> — mismo signo.
- <Si `por_area_mes` viene null: "Falta la columna <area|mes>: no se puede ver el signo por ciclo, así que nada de esto se declara patrón.">
- <Decisiones de meses cerrados con Resultado vacío: <n>. Se llenaron <n> con el número de este ciclo; <n> quedan pendientes por <qué falta>.>

## 2. Por familia
| Familia | Líneas | FVA (pp) | Sesgo | Aciertos |
|---|---|---|---|---|
| <familia> | <n> | <+/-n> | <+/-n>% | <n>% |

## 3. Por mes
<Solo si el archivo trae varios meses. Con uno solo: "un solo ciclo, no hay tendencia todavía".>

## 4. Qué se cambia el próximo ciclo
- <área>, sesgo <+n>% medido en <n> ciclos: se acuerda con el área una corrección **contra el baseline de su bloque**, se anota en `bloques.csv` como monto absoluto y con supuesto. El <n>% describe el tamaño del sesgo; no se aplica como factor.
- <área> con aciertos cerca de 50%: su bloque se registra igual, pero pasa a revisión — o trae el supuesto escrito o no entra al consenso.
- <familia/país con el peor FVA>: el baseline se deja correr sin ajuste un ciclo y se compara.
- Se congela el consenso al cerrar el ciclo, con fecha, para poder volver a medir esto.

## 5. Lo que este reporte no dice
- Por qué cada área ajusta como ajusta: no está en el archivo. Es la pregunta, no la conclusión.
- <n> líneas descartadas: <no se sabe si son SKU nuevos o quiebres, hay que abrir el CSV>.
- <Si es un solo ciclo: "nada de esto es evidencia de sesgo todavía".>

## 6. Preguntas
- <Área/coordinador>: <número exacto del reporte>. ¿Qué están viendo que el baseline no ve?
```

Reglas de la plantilla: sin emoji, sin relleno, número primero y explicación después. Toda
hipótesis lleva cómo comprobarla. Nada de esto es el número oficial de la empresa: es la lectura
del copiloto y ella decide qué se lleva a la reunión.

## 9. Al terminar

Bitácora del día con el formato de `CLAUDE.md`. En **Vigilar** dejar el sesgo de cada área con su
número y cuántos ciclos lleva (`<área>: +<n>%, ciclo <n> de 3`), que es lo que permite decir el mes
que viene si el patrón se confirmó. Si se decidió algo con responsable, va a `memoria/decisiones.md`.
