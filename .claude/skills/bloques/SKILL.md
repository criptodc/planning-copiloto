---
name: bloques
description: Building blocks del ciclo de forecast. Modo capturar (ella dicta un bloque y se escribe en bloques.csv) y modo revisar (correr el motor y armar el paquete de la reunión de consenso con doble conteo y sesgo por área).
---

# Bloques

El baseline es estadística; los bloques son opiniones con nombre y apellido. Este archivo es lo
único que después permite auditar quién ajustó qué y si acertó. Sin área y sin supuesto, el FVA
no puede señalar a nadie y el ejercicio pierde todo su filo.

**Dos modos.** Si ella dicta un bloque en lenguaje natural → MODO A. Si pide revisar, consolidar
o preparar la reunión de consenso → MODO B. Si dicta un bloque y además pide ver cómo va el
total, se hace A y se sigue con B.

`bloques.csv` vive en la raíz del proyecto. Sus columnas son **exactamente** estas y en este orden:

```
Bloque,Area,Familia,Mes,Monto,Supuesto,Fecha
```

---

## MODO A — Capturar

### A1. Leer el archivo antes de escribir

`cat bloques.csv`. Si no existe, crear el archivo con la línea de cabecera de arriba y nada más.

Del archivo sale **cómo se escriben ya** Familia, Mes y Area. El motor agrupa por **texto
exacto**: `Frijol` y `frijoles`, o `junio` y `2026-06`, son dos grupos distintos y el doble
conteo **no se detecta**. Reusar la ortografía que ya está. Si es la primera fila del ciclo, fijar
el formato de mes en `AAAA-MM` y no cambiarlo más.

### A2. Los tres datos que no se inventan

| Campo | Si falta |
|---|---|
| `Area` | **Preguntar quién lo pide.** Sin área, el FVA no puede medir sesgo por área. |
| `Monto` | **Preguntar el impacto.** Ver A3 si viene en porcentaje. |
| `Supuesto` | **Preguntar bajo qué condición se cumple.** Un bloque sin supuesto no se audita. |

No deducirlos del contexto, no completarlos con "Ventas" porque suena lógico, no poner
"pendiente". Preguntar las tres cosas de una sola vez, en una línea cada una, y esperar.

`Bloque` es qué es (promo, lanzamiento, cliente nuevo, activación, cambio de lista, quiebre).
`Fecha` es la de hoy, `AAAA-MM-DD`.

### A3. Porcentaje → absoluto, siempre

El motor **suma montos**. Sumar porcentajes de bases distintas no significa nada. Si ella dice
"subir 5%", preguntar: **¿5% sobre qué base?** (baseline de esa familia en ese mes, venta del año
pasado, plan vigente).

El número base **no se calcula a ojo**: sale del motor (`tracking` → `por_familia[].plan`) o de
una celda citada con fila y columna, o ella lo dicta. Con la base en mano, la operación se
escribe **dentro del Supuesto**, así queda auditable:

```
Monto: 6000
Supuesto: "5% sobre baseline junio Salsa (120,000 cajas, tracking por_familia) si la activación de tienda arranca la semana 1"
```

Si no hay base, no hay fila: se queda pendiente y se le indica.

### A4. Escribir la fila

- **Monto sin separador de miles y sin `%`**: `6000`, nunca `6,000` (parte el campo) ni `5%`
  (el motor lo lee como `0.05` y lo suma así, sin dar ningún error). Lo que resta va negativo: `-3000`.
- **Supuesto siempre entre comillas dobles**: lleva comas. Comilla interna se duplica (`""`).
- No renombrar las columnas: sin `Mes`, el motor toma `Fecha` como el mes.
- Agregar la fila al final con append. No reescribir el archivo entero.

Después de escribir, leer la fila de vuelta y confirmarla en dos líneas: qué quedó registrado y en
qué número de fila. Si con esta fila ya hay dos áreas sobre la misma familia y mes, indicarlo ahí
mismo y pasar a B.

---

## MODO B — Revisar y armar la reunión

**Qué arma esta skill y qué no.** Acá sale el **paquete de contenido** de la reunión de consenso:
qué bloques se discuten, cuáles se aprueban en bloque y qué cruces preguntar. La **agenda con
tiempos y el orden de la sesión** no se arma acá: para eso se corre `/reunion` después, que lee
este paquete y **no vuelve a correr el motor**. Dos salidas distintas sobre una sola corrida.

### B1. Correr el motor

```bash
# desde la raíz del proyecto
node scripts/planning.mjs bloques bloques.csv
node scripts/planning.mjs fva     <archivo de historia de FVA>   # solo si existe, para B4
```

Si `bloques.csv` no existe, el motor **sale con error**: crear el archivo con la línea de cabecera
de A1 y nada más, y decir que el ciclo arranca sin bloques cargados.

Campos que devuelve `bloques` — no usar otros, no existen:

- `total_ajuste` — suma **neta** de los montos.
- `movimiento_bruto` — suma de valores absolutos. Es el denominador del corte.
- `explican_el_80_pct[]` — `fila`, `bloque`, `area`, `familia`, `mes`, `monto`.
- `pct_del_corte` — el porcentaje **real** que alcanzan esos bloques. Casi nunca es 80 exacto: el
  corte rompe cuando ya lo pasó. Se escribe ese número, no «80%».
- `resto_neto` — el neto de todo lo que quedó fuera del corte.
- `resumen` — `bloques`, `areas`, `suben`, `bajan`. La cabecera del paquete sale de acá, no de
  contar filas a mano.
- `por_area[]` — `area`, `bloques`, `monto_total`, `sube`, `baja`.
- `posible_doble_conteo[]` — `familia`, `mes`, `areas[]`, `monto_sumado`,
  `detalle[]` con `fila`, `area`, `bloque`, `monto`.
- `calidad.lineas`, `calidad.sin_monto[]`, `calidad.sin_supuesto[]` (números de fila del CSV).

Dos cosas que el motor **no** hace y hay que cubrir a mano:

- **No devuelve el texto del `Supuesto` ni la `Fecha`.** `calidad.sin_supuesto[]` sí dice **qué
  filas** lo tienen vacío. Para citar el supuesto de un bloque, abrir el CSV y citarlo por fila.
  El supuesto es obligatorio por política: una fila sin él es un **hallazgo del reporte**, no un
  detalle de calidad.
- **No conoce el baseline.** `total_ajuste` es un absoluto suelto. El baseline sale de `tracking`
  (`total.plan`), de una celda citada o de ella. Si no lo hay, escribir "baseline no declarado" y
  no calcular ningún porcentaje sobre él.

### B2. El corte

Los bloques de `explican_el_80_pct[]` son los únicos que se discuten en la reunión. El resto se
aprueba en bloque, y eso se dice explícitamente: es lo que hace que la reunión dure 30 minutos y
no dos horas.

El porcentaje que se escribe es `pct_del_corte` y va **sobre `movimiento_bruto`** (suma de valores
absolutos), no sobre el neto. Decirlo así: no es «el 80% del ajuste final». Lo que queda fuera se
cuantifica con `resto_neto`.

### B3. Posible doble conteo

**El script no decide que sea doble conteo.** Marca cruces de misma familia + mismo mes desde dos
áreas distintas para que ella pregunte. Puede ser perfectamente dos efectos reales.

Redactar la pregunta lista para hacer, con los dos montos y las dos áreas:

> Ventas registró +5,000 por promo 2x1 en Frijol junio y Mercadeo +3,000 por activación de tienda
> en Frijol junio. ¿Son dos efectos distintos o el mismo evento contado dos veces?

Una pregunta por cruce, ordenadas por `monto_sumado`. Nunca escribir "hay doble conteo".

### B4. Sesgo histórico del área que propone

Si hay archivo de historia, correr `fva` y traer de `por_area[]` el área que propone cada bloque
grande: `sesgo_promedio_pct`, `fva_pp`, `ajustes_que_mejoraron_pct`, `lineas`. Eso convierte la
negociación de opiniones en una discusión con track record.

**El sesgo no se usa como factor de corrección.** No se descuenta un 12% al bloque porque el área
venga 12% arriba: el denominador de `sesgo_promedio_pct` es la venta real, no el baseline, así que
esa resta no significa nada. Se usa para **redactar la pregunta**, con el número delante:

> Ventas propone +5,000 en Frijol junio. En los últimos <n> ciclos esa área viene <n>% arriba
> (sesgo promedio, fva por_area). ¿Qué tiene este bloque que no tuvieran los anteriores?

**Para decir «el mismo signo tres ciclos seguidos» va `por_area_mes[]`**, que es el único campo con
el mes desagregado: `por_area[]` funde los meses y un sesgo promedio positivo puede venir de dos
meses arriba y uno abajo. Se cuenta sobre los elementos de esa área en `por_area_mes[]` y se dice
el número de ciclos; si no alcanzan, no se dice.

`ajustes_que_mejoraron_pct` es el **porcentaje de líneas** que mejoraron, no ciclos. Sin archivo de
historia, escribir "sin historia de FVA cargada" y seguir.

### B5. El paquete

Plantilla literal. Copiarla y llenarla; borrar la sección que quede sin contenido real.

```markdown
# Bloques del ciclo · <AAAA-MM-DD>

**Total de bloques:** <total_ajuste> neto sobre un baseline de <n | no declarado> (<n>% | —).
**Movimiento bruto:** <movimiento_bruto>.
**Composición:** <resumen.bloques> bloques de <resumen.areas> áreas · <resumen.suben> suben ·
<resumen.bajan> bajan.
**Calidad:** <calidad.lineas> filas · <n> sin monto (filas <calidad.sin_monto>) · <n> sin supuesto
(filas <calidad.sin_supuesto>).

## 1. Los que se discuten — <n> bloques, <pct_del_corte>% del movimiento bruto
| Fila | Bloque | Área | Familia | Mes | Monto | Supuesto |
|---|---|---|---|---|---|---|
| <n> | <bloque> | <área> | <familia> | <mes> | <n> | <supuesto citado de la fila> |

El resto (<n> bloques, <resto_neto> netos) se aprueba en bloque sin discusión.

## 2. Posible doble conteo — <n> cruces
El motor los marca por coincidencia de familia y mes, **no decide** que estén repetidos.

- **<Familia> <mes>** — suma <n>:
  > <área A> registró <+n> por <bloque A> en <familia> <mes> y <área B> <+n> por <bloque B> en
  > <familia> <mes>. ¿Son dos efectos distintos o el mismo evento contado dos veces?

## 3. Quién propone y con qué historial
| Área | Bloques | Monto | Sesgo histórico | FVA | Ajustes que mejoraron |
|---|---|---|---|---|---|
| <área> | <n> | <n> | <n>% | <n> pp | <n>% |

- <área>: <lectura en una línea, con el número delante. El sesgo es contexto para preguntar, no
  un descuento que se le aplique al bloque>
- <n ciclos del mismo signo, contados en fva por_area_mes | omitir la línea si no alcanzan>
- <sin historia de FVA cargada: la columna de historial queda fuera>

## 4. Bloques sin supuesto o sin monto
Filas de `calidad.sin_supuesto` y `calidad.sin_monto`. No se pueden auditar después: el supuesto
es obligatorio por política. Van a la reunión como pregunta, no como número.
- Fila <n> · <bloque> · <área>: falta <supuesto | monto>.

## 5. Lo que este paquete no dice
- <p.ej. si el supuesto es realista: es juicio comercial, no sale del motor>
- <p.ej. el efecto sobre inventario: hay que correr cobertura con el consenso ya cargado>
- La agenda con tiempos y el orden de la sesión: eso sale de `/reunion`, que lee este paquete.
```

Reglas de la plantilla: el número primero y la explicación después; sin emoji; volúmenes con
separador de miles; toda hipótesis marcada como HIPÓTESIS y con cómo comprobarla. Esto no es el
número oficial de la empresa: es el paquete para que ella conduzca la reunión.

### B6. Bitácora

Escribir `bitacora/<AAAA-MM-DD>.md` con el formato de `CLAUDE.md`. En **Vigilar**, el cruce de
doble conteo con su monto y quién tiene que contestarlo. En **Preguntas abiertas**, una línea por
bloque sin supuesto, con el área a la que se le pide.

---

## Lo honesto

La IA no decide los bloques. El conocimiento comercial es de ella y de su equipo: qué promoción
va a jalar, qué cliente entra, qué activación mueve la aguja. Acá se **cuantifica** (el monto en
absoluto, contra una base citada), se **recuerda** (queda escrito con área, supuesto y fecha), se
**detectan inconsistencias** (cruces de familia y mes, filas incompletas) y se **audita después**
(el FVA dice si el ajuste mejoró o empeoró el pronóstico). Nada más, y nada menos.
