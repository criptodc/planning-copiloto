---
name: configurar
description: Se corre una sola vez, antes que cualquier otra skill: mapea las columnas reales de sus CSV y fija los umbrales de cobertura en config.json.
---

Escribir `config.json` para que el motor deje de adivinar columnas. Acá no se calcula nada:
solo se mapea, se pregunta lo ambiguo y se verifica corriendo el motor.

## 1. Revisar qué hay en datos/

```bash
ls -la datos/
```
Si está vacío, pedir los exports y parar hasta que existan. Se lo dice así, literal:
```
No hay archivos en datos/. Necesito al menos uno para configurar.

Cómo exportarlos:
- Desde Excel: Archivo > Guardar como > CSV UTF-8 (delimitado por comas), y guardarlo en datos/.
- Desde Power Query: clic derecho sobre la consulta > Exportar > CSV.
- Desde Power BI: en el visual, ... > Exportar datos > Datos resumidos > .csv.

Con cualquiera de estos arranco: venta vs plan del mes; existencia y demanda del período;
baseline/consenso/real por mes; o los building blocks del ciclo.
```

## 2. Leer cada archivo con el motor

Para CADA archivo, desde la raíz del proyecto:
```bash
node scripts/planning.mjs columnas datos/<archivo>.csv
```

Devuelve `{archivo, separador, filas, columnas:[{columna, muestra, parece_numerica}]}`. Anotar:

- `filas` — si son muchas menos de las que ella espera, el export salió filtrado. Preguntarle.
- `parece_numerica: false` en una columna que debería ser número → trae texto, unidades o
  vacíos. Anotarla para el paso 6.

## 3. Proponer el mapeo, preguntar solo lo ambiguo

Campos que conoce el motor y qué análisis los pide:

| análisis | obligatorios | opcionales |
|---|---|---|
| `tracking` | `venta`, `plan` | `pais`, `familia`, `sku` |
| `cobertura` | `inventario`, `demanda` | `sku`, `pais`, `familia`, `transito` |
| `fva` | `baseline`, `consenso`, `venta` (el real) | `area`, `familia`, `mes` |
| `bloques` | `monto` | `bloque`, `area`, `familia`, `mes` |

Lo obvio (`Pais` → `pais`, `SKU` → `sku`) lo mapea el copiloto y se lo muestra para que confirme.
**Lo ambiguo se pregunta, no se asume.**

La trampa real: una columna "Forecast" puede ser tres cosas, y el motor las trata distinto:

- `plan` — el número contra el que se mide la venta del mes (tracking).
- `demanda` — el consumo del período con el que se dividen los días de cobertura.
- `baseline` — el estadístico **antes** de los building blocks; `consenso` es el **después**.

Preguntar literal, una por cada columna dudosa:
```
En <archivo>.csv veo la columna "<nombre>" con valores como <muestra>.
¿Es el plan contra el que se mide la venta, la demanda para calcular días de inventario,
o el baseline del ciclo antes de los building blocks?
```

Si la misma columna cumple dos papeles, declararla en los dos campos y anotarlo en `notas`.

Dos cosas que el motor **no reporta como error**:

- Los alias se pisan (`demanda` puede engancharse a "Plan" y `plan` a "Forecast"). Declarar
  `plan`, `demanda`, `baseline` y `consenso` a mano siempre, aunque el alias parezca acertar.
- Un campo declarado que no existe en un archivo **rompe ese análisis**, aunque el campo sea
  opcional. Declarar solo columnas que existan en todos los archivos donde corre su análisis.

**Al mapear `demanda` (cobertura) hay una pregunta obligatoria.** El motor divide esa columna
entre `dias_del_periodo` para sacar el consumo diario. Si la columna trae demanda **diaria** y
`dias_del_periodo` queda en 30, los días de cobertura salen 30 veces más altos y el reporte
declara todo sobrado — sin dar ningún error. Preguntar literal:
```
En <archivo>.csv la columna "<nombre>" quedaría como demanda para los días de cobertura.
¿Ese número es el consumo de todo el período (el mes completo) o el consumo de un solo día?
Si es diario, dias_del_periodo va en 1, no en 30.
```

## 4. Preguntar los umbrales

Son política de la empresa. No se inventan. Preguntarle:
```
Tres números de política de la empresa, para los días de cobertura:
- dias_minimos: abajo de cuántos días se trata como riesgo de quiebre.
- dias_maximos: arriba de cuántos días se trata como sobre-inventario.
- dias_del_periodo: a cuántos días corresponde la columna de demanda (30 si es mensual,
  1 si esa columna ya trae el consumo de un solo día).
```

Si no los sabe: poner `15 / 60 / 30`, dejar `"umbrales_confirmados": false`, escribirlo en `notas`
y avisar en **cada reporte** que los umbrales son provisionales hasta que ella los confirme.

## 5. Escribir config.json

En la raíz del proyecto, con esta forma exacta:
```json
{
  "columnas": { "<campo>": "<nombre exacto de la columna>" },
  "umbrales": { "dias_minimos": 15, "dias_maximos": 60, "dias_del_periodo": 30 },
  "umbrales_confirmados": false,
  "archivos": { "tracking": "datos/<archivo>.csv", "inventario": "datos/<archivo>.csv" },
  "notas": "<lo que quedó pendiente de confirmar>"
}
```

El nombre de la columna va **exacto** como sale en `columnas`, con sus tildes y espacios.

**Limitación que se le dice, no se esconde:** `columnas` es un solo bloque para todos los
archivos. Si un mismo campo se llama distinto en dos archivos, el mapeo no alcanza. Se lo dice así:

```
El campo <campo> se llama "<A>" en <archivo1> y "<B>" en <archivo2>, y el motor usa un solo
mapeo para todo. Opciones:
1. Renombrar la columna en el export para que coincida en los dos (lo recomiendo).
2. Dejarlo así: lo anoto en notas y cada análisis corre solo sobre el archivo que le toca.
```

## 6. Verificar corriendo el motor

Sobre cada archivo, el análisis que le toca:
```bash
node scripts/planning.mjs tracking  datos/<tracking>.csv
node scripts/planning.mjs cobertura datos/<inventario>.csv
node scripts/planning.mjs fva       datos/<historia>.csv
node scripts/planning.mjs bloques   bloques.csv
```

Si alguno falla, el error dice qué columna falta: arreglar `config.json` y volver a correr.

**Los cuatro análisis devuelven `calidad`, cobertura incluida.** Se cita campo por campo, no se
resume en «salió bien»:

- `tracking` — `calidad.lineas_agregadas` y `calidad.filas_incompletas[]`. Si hay líneas
  agregadas, el archivo repite el mismo SKU y el motor lo sumó: confirmarlo con ella.
- `cobertura` — `calidad.dato_incompleto` y `calidad.demanda_en_cero`. Son cosas distintas:
  incompleto es dato sucio (`dato_incompleto[].falta` dice si falta inventario, demanda o las
  dos); demanda en cero es un SKU sin movimiento. Ninguno de los dos entra en quiebre ni en
  sobre-inventario.
- `fva` — `calidad.descartadas` y `calidad.descartadas_pct`.
- `bloques` — `calidad.sin_monto[]` y `calidad.sin_supuesto[]`.

Y **preguntarle si el orden de magnitud cuadra**, sin darlo por bueno por cuenta propia. Es
obligatorio: una columna mapeada al campo equivocado devuelve números perfectos y sin ningún
error, y esta pregunta es la única forma de cazarla.
```
Con este mapeo el motor lee <N> líneas y suma <venta> de venta contra <plan> de plan.
¿Ese orden de magnitud cuadra con lo que se ve en el IBP? Si está 1000x arriba o abajo,
el separador decimal se leyó mal y lo corrijo.
```

## 7. Entregable

Cerrar con este mensaje y nada más:
```
config.json escrito.

Archivos leídos
- <archivo>.csv — <N> filas, separador "<sep>"
Mapeo
- <campo> -> "<columna>"
Umbrales
- <min>/<max>/<periodo> días — <confirmados por ella | PROVISIONALES, falta que los confirme>
Verificación
- tracking sobre <archivo>: <calidad.lineas> líneas, <calidad.lineas_agregadas> agregadas,
  <calidad.filas_incompletas> incompletas
- cobertura sobre <archivo>: <calidad.lineas> líneas, <calidad.dato_incompleto> con dato
  incompleto, <calidad.demanda_en_cero> con demanda en cero
- fva sobre <archivo>: <calidad.usables> usables, <calidad.descartadas> descartadas
- bloques sobre bloques.csv: <calidad.lineas> líneas, <sin_monto> sin monto,
  <sin_supuesto> sin supuesto
Pendiente
- <lo que quedó sin confirmar, o "nada">
```

## Reglas

- Ningún número de este reporte se calcula acá: todos salen de la salida del motor.
- Las filas incompletas de `calidad` se reportan siempre; celda vacía no es cero.
- No modificar `CLAUDE.md`, `scripts/planning.mjs` ni `scripts/prueba.mjs`.
- Nada sale de la carpeta.
