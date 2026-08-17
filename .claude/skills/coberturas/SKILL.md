---
name: coberturas
description: Análisis a fondo de inventarios: riesgo de quiebre, sobre-inventario, concentración y cruce contra el plan de venta. Se corre cuando el digest prendió una alerta de cobertura o antes de la reunión semanal de inventarios.
---

# Coberturas

Dos conversaciones distintas en un solo reporte, y **no se mezclan**: quiebre es nivel de
servicio (urgente, se resuelve produciendo o moviendo); sobre-inventario es capital parado y
riesgo de vencimiento (son alimentos: menos urgente, más caro). Van en secciones separadas
porque las decisiones son opuestas.

## 1. Config y umbrales

Leer `config.json`. Si no existe o no trae `columnas`, se para y se responde:

> No hay `config.json`. Basta con correr `/configurar` una vez y volvemos a esto en 2 minutos.

Revisar `umbrales_confirmados`. Si es `false` o no está, **el reporte abre con la advertencia de
umbrales provisionales** (arriba de todo, no al final): un SKU marcado en quiebre contra un
umbral inventado manda a alguien a producir de más, que es justo el problema que ella quiere
dejar de tener. Sin `umbrales`, el motor usa 15 / 60 / 30.

Leer la última entrada de `bitacora/`: qué SKU ya estaba en la lista y con cuántos días.

## 2. Correr el motor

```bash
# desde la raíz del proyecto
node scripts/planning.mjs cobertura <archivo de inventario>
node scripts/planning.mjs tracking  <archivo de tracking>   # solo si hay archivo, para el paso 4
```

**Los `datos/ejemplo-*.csv` no son datos suyos: se descartan al elegir archivo.** Solo se corren
si se piden a propósito, y en ese caso el reporte abre con `DATOS DE EJEMPLO` y no se escribe
bitácora con esos números. Si en `datos/` no queda ningún archivo real, decirlo y parar ahí.

Campos que devuelve `cobertura` — no usar otros, no existen:

- `umbrales.{dias_minimos, dias_maximos, dias_del_periodo}`
- `conteo.{total, quiebre, sobre_inventario, ok, dato_incompleto, demanda_en_cero, cerca_del_umbral}`
- `quiebre[]` — ordenado de menos días a más, **cortado en 25**
- `sobre_inventario[]` — ordenado de más días a menos, **cortado en 25**
- `cerca_del_umbral[]` — las líneas todavía en `ok` que están por cruzar, con `hacia`
  (`quiebre` | `sobre-inventario`) y `margen_dias`. **Cortada en 25.**
- `dato_incompleto[]` — con `falta`: `inventario` | `demanda` | `inventario y demanda`
- `demanda_en_cero[]` — demanda declarada en 0: SKU muerto o descontinuado
- `por_pais[]` y `por_familia[]` — `{clave, lineas, quiebre, sobre_inventario, ok,
  dato_incompleto, demanda_en_cero}`, **sobre todas las líneas del archivo**, sin corte
- `listas_cortadas.{quiebre, sobre_inventario, cerca_del_umbral}` — booleanos
- `calidad.{lineas, dato_incompleto, filas_incompletas[], demanda_en_cero, pct_incompletas}`
- cada línea: `fila`, `sku`, `pais`, `familia`, `inventario`, `transito`, `demanda_periodo`,
  `dias_cobertura`, `estado`

Los cinco estados son `riesgo de quiebre`, `sobre-inventario`, `ok`, `dato incompleto` y
`demanda en cero`. **Ya no existe `sin_demanda`**: eso mezclaba dato sucio con SKU muerto, que
son dos conversaciones distintas y con dueños distintos.

Dos trampas que hay que reflejar en el reporte:

- **Las listas de detalle están cortadas en 25.** `listas_cortadas` dice cuál viene recortada.
  Cuando sea `true`, escribir "se listan 25 de <n>". Nunca escribir "estos son todos".
- **Un inventario vacío sale como `dato incompleto`, no como quiebre** (antes era un bug del
  motor). Cada línea trae su `fila` del Excel: se cita esa fila para ir a arreglarlo al origen,
  no se supone un cero.

## 3. Tránsito

El motor **ya suma el tránsito a la cobertura** cuando existe la columna
(`dias_cobertura = (inventario + transito) / demanda diaria`). Se comprueba mirando si las líneas
traen `transito` distinto de 0.

Si el archivo no tiene columna de tránsito, todas las líneas salen con `transito: 0` y **la
cobertura sale subestimada** — que es justo lo que pasa hoy en el proceso manual, donde el
tránsito de terceros no entra. Indicarlo en el reporte con esas palabras: los quiebres pueden ser
menos de los que salen. No estimarlo por cuenta propia.

## 4. Cruce del sobre-inventario contra el plan de venta

Solo si hay archivo de tracking. Correr `tracking` y cruzar por `sku` (y `pais` si las dos
salidas lo traen) contra `sobre_inventario[]`.

Un SKU con sobre-inventario **que además viene abajo del plan de venta** es la firma exacta del
forecast sobreestimado: se planificó de más, se produjo contra ese plan, y la venta no llegó.
Ese es el dolor #1 de ella. Marcarlos en su propia subsección.

Ojo: `top_desviaciones` trae **solo 15 líneas** y `top_desviaciones_es_parcial` dice si hubo
más. Si un SKU no aparece ahí, **no afirmar que va
en plan** — escribir "no está entre las 15 desviaciones más grandes" y, si hace falta el dato
exacto, aclarar que hay que correr el tracking filtrado a esos SKU. `por_pais` y `por_familia`
sirven como señal de dirección, no como el dato del SKU.

## 5. Concentración

Indicarlo siempre: 3 SKU se resuelven con tres llamadas; 200 SKU son un problema de proceso de
forecast. **La concentración sale de `por_pais[]` y `por_familia[]`, nunca de contar `quiebre[]`
o `sobre_inventario[]`**: esas listas están cortadas en 25 y con un catálogo largo contar ahí describe el
corte, no el dato — y esa es justo la frase que un jefe desarma en la reunión.

- Países con quiebre: los de `por_pais[]` con `quiebre > 0`. Igual para sobre-inventario.
- Si una familia se lleva la mayoría, decirlo con el número de `por_familia[]` sobre
  `conteo.quiebre`.
- El detalle SKU por SKU sí sale de las listas, y lleva su aviso de corte cuando
  `listas_cortadas` lo marque.

## 5 bis. Lo que se está acercando

`cerca_del_umbral[]` son las líneas todavía en `ok` que están por cruzar. Cada una trae `hacia`
y `margen_dias`. Van en su propia sección y con las dos direcciones separadas: acercarse al
quiebre es nivel de servicio, acercarse al sobre-inventario es capital. Es lo que mañana llena
la parte proactiva del digest, así que cada línea se escribe con su margen numérico.

**No sumar inventario para expresar valor parado en dinero: el motor no devuelve valor**, y
multiplicar por un costo que no está en el archivo es inventar. Si lo pide, aclarar que ese
análisis no existe y proponer agregarlo.

## 6. Escribir el reporte

Plantilla literal. Copiarla y llenarla; borrar la sección que quede sin contenido real.

```markdown
# Coberturas · <archivo> · <AAAA-MM-DD>

> UMBRALES PROVISIONALES: mínimo <n> días, máximo <n> días, período <n> días.
> No están confirmados en `config.json`. Lo que sigue clasifica contra esos números;
> un SKU marcado en quiebre con un umbral que no es el de la empresa manda a producir
> de más. Conviene confirmarlos antes de decidir con esto.

**Foto:** <total> líneas · <n> en riesgo de quiebre · <n> en sobre-inventario · <n> ok · <n> con dato incompleto · <n> con demanda en cero.
**Concentración:** <los <n> quiebres están en <n> países y <n> familias; <familia> se lleva <n> de <n>>. (De `por_pais[]` y `por_familia[]`, sobre las <total> líneas.)
**Tránsito:** <ya sumado a la cobertura | el archivo no trae columna de tránsito: la cobertura sale subestimada>.
**Calidad:** <n> de <total> líneas incompletas (<pct_incompletas>%).

## 1. Riesgo de quiebre — nivel de servicio
<n> SKU debajo de <min> días (se listan <n> de <n>).

| SKU | País | Días | Inventario | Tránsito | Demanda período |
|---|---|---|---|---|---|
| <sku> | <país> | <n> | <n> | <n> | <n> |

Palancas: producción, adelantar tránsito, reasignar entre países.
- <sku> <país> a <n> días: <qué palanca aplica y por qué>
- HIPÓTESIS: <causa posible>. Se comprueba <cómo o con quién>.

## 2. Sobre-inventario — capital parado y vencimiento
<n> SKU arriba de <max> días (se listan <n> de <n>).

| SKU | País | Días | Inventario | Demanda período |
|---|---|---|---|---|
| <sku> | <país> | <n> | <n> | <n> |

### Sobre-inventario + venta abajo del plan
Firma del forecast sobreestimado: se planificó de más y la venta no llegó.

| SKU | País | Días cobertura | Venta | Plan | Brecha |
|---|---|---|---|---|---|
| <sku> | <país> | <n> | <n> | <n> | <n> |

- <si no hay archivo de tracking: "Sin archivo de tracking no se puede cruzar. Con el CSV de venta vs plan sale en una corrida.">

Palancas: frenar producción del SKU, empujar venta, revisar el building block que lo infló.

## 3. Se está acercando — todavía en verde
<n> líneas dentro de umbral pero por cruzar.

| SKU | País | Días | Hacia | Margen (días) |
|---|---|---|---|---|
| <sku> | <país> | <n> | <quiebre \| sobre-inventario> | <n> |

## 4. Dato incompleto — no es quiebre ni sobre-stock
<n> líneas sin clasificar: falta el dato, no el inventario. Se arregla en el origen.

| Fila | SKU | País | Qué falta |
|---|---|---|---|
| <n> | <sku> | <país> | <inventario \| demanda \| inventario y demanda> |

- <n> de <total> líneas (<pct_incompletas>%). <Qué no se puede afirmar sobre ese país/familia por eso.>

## 5. Demanda en cero — SKU muerto o descontinuado
<n> líneas con demanda declarada en 0. No es dato faltante: es un SKU que nadie planificó vender.
- <sku> <país>: inventario <n> sin demanda del período. ¿Descontinuado o falta el plan?

## 6. Lo que este reporte no dice
- <p.ej. valor monetario del inventario parado: no está en el archivo>
- <p.ej. fecha de vencimiento por lote: no está en el archivo>

## 7. Preguntas
- <Coordinador>: <país/familia>, <número exacto>. ¿<pregunta concreta>?
```

Reglas de la plantilla:

- Si `umbrales_confirmados` es `true`, quitar el bloque de advertencia y poner los umbrales en
  una línea normal. En cualquier otro caso el bloque va **arriba del todo**.
- Si el archivo corrido es un `ejemplo-*.csv`, la primera línea del reporte es `DATOS DE
  EJEMPLO — no son cifras de la empresa`.
- El "(se listan <n> de <n>)" solo va cuando `listas_cortadas` marca esa lista en `true`.
- Quiebre y sobre-inventario **nunca en la misma tabla ni en la misma lista de acciones**.
  Dato incompleto y demanda en cero, tampoco entre sí: uno se arregla en el archivo, el otro
  se decide con comercial.
- Toda hipótesis lleva la palabra HIPÓTESIS y cómo comprobarla. Sin eso, no se escribe.
- Volúmenes con separador de miles y sin decimales inútiles. Sin emoji. Sin relleno.
- Nada de esto es el número oficial de la empresa. Es la lectura del copiloto; ella decide.

## 7. Bitácora

Escribir `bitacora/<AAAA-MM-DD>.md` con el formato de `CLAUDE.md`. **Si el archivo del día ya
existe, se agrega dentro de sus secciones; no se reescribe** — otra corrida del mismo día borraría
lo que dejó la anterior.

En **Vigilar** van las líneas de `cerca_del_umbral[]`, **con su margen y el umbral que las
dispara** (`<sku> <país>: <n> d, hacia <quiebre|sobre-inventario>, margen <n> d`). Sin número esa
línea no sirve mañana. En **Preguntas abiertas** van las filas de `dato_incompleto[]` con su
número de fila y a quién le toca arreglarla.

Con `ejemplo-*.csv` no se escribe bitácora.
