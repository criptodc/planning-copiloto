# Qué archivos van en esta carpeta

Acá van los reportes que el copiloto tiene que analizar, en **CSV**.
Desde Excel: **Archivo → Guardar como → CSV UTF-8**.

**Tres cosas antes de la lista:**

1. **Los nombres de las columnas no tienen que ser estos.** Los de abajo son solo el ejemplo.
   `/configurar` mapea los suyos una sola vez y ya.
2. **Las columnas de más no molestan.** El motor usa las que necesita e ignora el resto, así que
   se puede exportar el reporte tal como sale, sin limpiarlo. (En los ejemplos hay columnas de
   sobra a propósito: `Descripcion`, `Supuesto`, `Fecha`.)
3. **El formato de número se detecta solo.** Si el Excel exporta con punto y coma y coma decimal
   (`1.234,50`), funciona igual que si exporta con coma y punto (`1,234.50`). No hay que cambiar nada.

---

## 1 · `tracking.csv` — venta contra plan · lo usa `/dia`

| Pais | Familia | SKU | Descripcion | Venta | Plan |
|---|---|---|---|---|---|
| Guatemala | Frijol | FRJ-001 | Frijol Negro 24x400g | 12450 | 11800 |
| Honduras | Salsa | SAL-010 | Salsa de Tomate 12x210g | 1900 | 5800 |
| Costa Rica | Nectar | NEC-020 | Nectar de Durazno 12x1L | 5400 | 5200 |
| Mexico | Chile | CHL-030 | Chile Jalapeno 24x220g | 7600 | 7100 |

- **Venta**: lo vendido en el período que se está mirando (mes al día de hoy, normalmente).
- **Plan**: contra qué se compara. El forecast del mes, el presupuesto — lo que se use.

## 2 · `inventario.csv` — coberturas · lo usa `/coberturas`

| Pais | Familia | SKU | Inventario | Demanda | Transito |
|---|---|---|---|---|---|
| Guatemala | Salsa | SAL-010 | 1800 | 5200 | 0 |
| Honduras | Salsa | SAL-010 | 12800 | 5800 | 0 |
| Panama | Nectar | NEC-021 | 1400 | 3200 | 1900 |
| Guatemala | Chile | CHL-031 | 400 | | 0 |

- **Demanda**: la del **período**, no la diaria. Si es mensual, en `config.json` va
  `dias_del_periodo: 30` y el motor divide. Si se le pasa demanda diaria y se deja 30, la cobertura
  sale 30 veces más alta y el reporte dice que todo está sobrado.
- **Transito**: lo que viene en camino. **Suma a la cobertura.** Si no lo hay, se quita la columna.
  Vale la pena ver la fila de Panamá: sin el tránsito son 13 días (quiebre), con él son 31 (sano). Ese es
  justo el dato que hoy se pierde cuando el tránsito no viene de planta y se mete a mano.
- La fila de Chile con **Demanda vacía** es a propósito: vacío **no** es cero. Sale reportada
  como "sin demanda", que no es lo mismo que estar en quiebre.

## 3 · `fva-historia.csv` — forecast contra real · lo usa `/fva`

| Area | Familia | Mes | Baseline | Consenso | Venta |
|---|---|---|---|---|---|
| Ventas | Frijol | 2026-05 | 24000 | 27000 | 23500 |
| Ventas | Salsa | 2026-07 | 11000 | 14500 | 9900 |
| Mercadeo | Nectar | 2026-06 | 14500 | 15200 | 15400 |
| Operaciones | Frijol | 2026-07 | 25000 | 24800 | 24200 |

- **Baseline**: el estadístico, antes de que nadie lo tocara.
- **Consenso**: el número final aprobado, ya con los building blocks encima.
- **Venta**: el real de ese mes, ya cerrado.
- **Area**: **quién** hizo el ajuste. Sin esta columna el FVA dice que el proceso falla, pero
  no puede decir dónde. Es la columna que le da filo al reporte.
- Solo meses **cerrados**. Un mes en curso mete ruido y ensucia el sesgo.

## 4 · `bloques.csv` — building blocks del ciclo · lo mantiene `/bloques`

Este no se exporta: se le dicta al copiloto y él lo escribe.

| Bloque | Area | Familia | Mes | Monto | Supuesto | Fecha |
|---|---|---|---|---|---|---|
| Promo 2x1 en supermercados | Ventas | Salsa | 2026-09 | 4200 | Se ejecuta en las 3 cadenas grandes desde el 1 de septiembre | 2026-08-12 |
| Activacion en punto de venta | Mercadeo | Salsa | 2026-09 | 2600 | Presupuesto aprobado, 40 tiendas con impulsadora | 2026-08-12 |
| Fin de temporada escolar | Ventas | Chile | 2026-10 | -900 | Cae la demanda institucional como todos los anios | 2026-08-14 |

- **Monto** en volumen absoluto, no en porcentaje: se suman bloques de bases distintas y sumar
  porcentajes de bases distintas no significa nada. Si está pensado en %, basta decírselo al copiloto: él
  pregunta contra qué base y lo convierte.
- **Supuesto** es obligatorio. Un bloque sin supuesto no se puede auditar tres meses después, y
  auditarlo después es todo el punto.
- Las dos primeras filas son el ejemplo de **doble conteo**: misma familia, mismo mes, dos áreas.
  El copiloto lo marca para que se pregunte si son dos efectos o el mismo contado dos veces. No lo
  decide él.

---

## Los archivos `ejemplo-*.csv`

Están para probar el sistema **hoy**, antes de tener los datos propios. Correr `/dia`, `/coberturas`,
`/fva` y `/bloques` sobre ellos apuntando a los `ejemplo-*.csv`.

Traen escondidos, a propósito, cinco hallazgos. Si el copiloto los encuentra, está bien instalado:

| Dónde | Qué debería encontrar |
|---|---|
| tracking | Honduras es el peor país: 54% de cumplimiento, −6,100 cajas |
| cobertura | 1 SKU en riesgo de quiebre (Guatemala/SAL-010, 10 días) |
| cobertura | 2 SKU en sobre-inventario (los dos de Honduras/Salsa, 66 y 76 días) |
| fva | Ventas sesga **+21.9%** y acertó **0 de 6** ajustes; Mercadeo agrega valor |
| bloques | Un posible doble conteo en Salsa septiembre entre Ventas y Mercadeo |

Vale la pena notar algo: **el sobre-inventario de Honduras/Salsa es el mismo SKU que viene abajo del
plan de venta.** Esa combinación —se pronosticó de más, se produjo de más, no se vendió— es la
firma exacta del problema que hay que resolver, y es lo que el copiloto tiene que saber señalar.

Cuando estén los propios, dejarlos acá con otro nombre (`tracking.csv`, `inventario.csv`…) y correr
`/configurar`. Los de ejemplo pueden quedarse: no estorban.

---

## Para trabajar anonimizado

Es lo más seguro mientras Sistemas no confirme nada, y **el análisis da exactamente igual**:
lo que importa son las proporciones, no las cifras absolutas.

El mismo `tracking.csv` de arriba, anonimizado:

| Pais | Familia | SKU | Venta | Plan |
|---|---|---|---|---|
| P1 | F1 | A-001 | 1245 | 1180 |
| P3 | F2 | A-010 | 190 | 580 |
| P5 | F4 | A-020 | 540 | 520 |
| P8 | F3 | A-030 | 760 | 710 |

Honduras sigue en 54% de cumplimiento, sigue siendo el peor país, y el SKU de salsa sigue
siendo el que hay que mirar. No se perdió nada del análisis.

**Cómo se hace, en Power Query, una sola vez:**

1. Armar una tabla de equivalencias (`Honduras → P3`, `SAL-010 → A-010`) y **guardarla solo en la
   máquina propia**. Es la llave: sin ella los códigos no significan nada para nadie.
2. Hacer un *merge* del reporte contra esa tabla y conservar la columna del código.
3. Para los volúmenes, dividir entre un factor fijo (10, 100, el que sea) o pasarlos a índice
   base 100. **Usar siempre el mismo factor** o las series dejan de ser comparables entre meses.
4. Exportar esa consulta a CSV. Esa es la que va acá.

Basta decírselo al copiloto en el wizard: queda anotado en el perfil y los reportes aclaran que
los absolutos no son los reales.
