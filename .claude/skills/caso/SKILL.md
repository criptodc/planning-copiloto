---
name: caso
description: Armar un business case (lanzamiento, promoción, cambio de empaque, inversión) para comité. Primero entrevista por bloques, después el borrador con supuestos marcados, sensibilidad y recomendación.
---

# Caso

Un business case se hunde en revisión por dos cosas: un número que nadie sabe de dónde salió y
la canibalización que nadie preguntó. Esta skill existe para que ninguna de las dos pase.

**No se escribe ni una línea del documento hasta terminar la entrevista.** Si ella pide el caso
de X, la primera respuesta es el bloque 1 de preguntas, no un borrador.

---

## 1. La entrevista — siete bloques, uno a la vez

Un cuestionario de 20 preguntas no se contesta: se abandona. Mandar **un bloque, esperar la
respuesta, seguir**. Máximo 3 preguntas por bloque, una línea cada una.

| # | Bloque | Qué se pregunta |
|---|---|---|
| 1 | Qué y por qué ahora | Qué es (lanzamiento, promo, empaque, inversión). Qué lo dispara ahora. Qué país y qué familia. |
| 2 | Volumen | Cuántas unidades incrementales al mes/año. **De dónde sale ese número** (histórico de un SKU parecido, dato del cliente, meta comercial). Desde qué mes arranca. |
| 3 | Plata por unidad | Precio de venta. Costo variable unitario. Si no tiene margen unitario, pedir los dos por separado. |
| 4 | Canibalización | **A qué SKU le quita venta y cuánta.** Si dice "a ninguno", repreguntar una vez: mismo anaquel, mismo consumidor, mismo país. |
| 5 | Inversión | Cuánto y en qué se gasta (molde, arte, activación, inventario inicial, troquel). Si es de una vez o recurrente. |
| 6 | Horizonte y escenario base | A cuántos meses se evalúa. **Qué pasa si no se hace** — no siempre es cero: puede ser perder distribución. |
| 7 | Quién aprueba | Quién firma, qué indicador usa el comité (**payback, VPN, TIR, ROI, margen de contribución** — preguntar, no asumir), y qué le importa a esa persona. |

Al cerrar el bloque 7, repetirle en 5 líneas lo que quedó entendido y qué quedó sin dato. Recién
ahí se sigue al paso 2.

## 2. Los supuestos sin confirmar

Todo dato que ella no tenga se registra como **supuesto explícito con dueño**: qué falta, quién lo
tiene, para cuándo. Sin dueño, se escribe `dueño por definir` y es un pendiente del caso. Nunca
rellenarlo con un número plausible: un caso con un número inventado que nadie marcó es exactamente
cómo se aprueban proyectos malos.

Si faltan el volumen, el margen o la inversión — los tres pilares — **decirlo y ofrecer armar el
caso igual, marcado como preliminar**. No presentarlo como listo para comité.

## 3. Qué puede respaldar el motor

Correrlo solo cuando un supuesto se pueda contrastar con sus propios archivos:

```bash
node scripts/planning.mjs tracking  <archivo.csv>   # base histórica del SKU o familia
node scripts/planning.mjs cobertura <archivo.csv>   # si la inversión es inventario
node scripts/planning.mjs fva       <archivo.csv>   # track record del área que propone
```

Usar **solo** estos campos, no existen otros:

- `tracking` → `total.{venta,plan,brecha,cumplimiento_pct}`, `por_pais[]`, `por_familia[]` y
  `por_pais_familia[]` (los cuatro con `venta`, `plan`, `brecha`, `cumplimiento_pct`, `lineas`),
  `top_desviaciones[]` (`sku`, `pais`, `familia`, `venta`, `plan`, `brecha` — **sin porcentaje**,
  cortada en 15: si `top_desviaciones_es_parcial` es `true`, decir que la lista viene cortada),
  `calidad`.
  Para la base histórica de un SKU en un país concreto va **`por_pais_familia[]`**: `por_pais` y
  `por_familia` por separado no cruzan las dos cosas y sumarlos a mano es inventar el número.
- `cobertura` → `umbrales`, `conteo.{total,quiebre,sobre_inventario,ok,dato_incompleto,demanda_en_cero,cerca_del_umbral}`,
  `quiebre[]` y `sobre_inventario[]` (`fila`, `sku`, `pais`, `familia`, `inventario`, `transito`,
  `demanda_periodo`, `dias_cobertura`, `estado`), `cerca_del_umbral[]` (los mismos más `hacia` y
  `margen_dias`), `dato_incompleto[]` (más `falta`), `demanda_en_cero[]`, `por_pais[]` y
  `por_familia[]` (`clave`, `lineas`, `quiebre`, `sobre_inventario`, `ok`, `dato_incompleto`,
  `demanda_en_cero`, sobre todas las líneas), `listas_cortadas` y **`calidad`**.
  ⚠ **El estado `sin demanda` ya no existe.** Los cinco estados son `riesgo de quiebre`,
  `sobre-inventario`, `ok`, `dato incompleto` y `demanda en cero`. Un inventario vacío sale
  `dato incompleto`, no quiebre: no sirve de respaldo de que falta inventario, sirve de pendiente
  de dato. Demanda 0 (SKU muerto) y demanda vacía (dato sucio) son cosas distintas.
- `fva` → `veredicto`, `calidad` y `global`, `por_area[]`, `por_familia[]`, `por_mes[]` y
  `por_area_mes[]`, todos con `lineas`, `mape_baseline_pct`, `mape_consenso_pct`, `fva_pp`,
  `wmape_baseline_pct`, `wmape_consenso_pct`, `wfva_pp`, `bias_agregado_pct`,
  `sesgo_promedio_pct` y `ajustes_que_mejoraron_pct`.
  Para sostener que el área que propone el caso sesga siempre hacia arriba va **`por_area_mes[]`**:
  es el único campo que deja ver si el signo se repitió en tres ciclos. `por_area[]` funde los
  meses y un sesgo que se alterna sale promediado en casi cero.

El motor **no** calcula VPN, TIR, payback ni margen: eso es aritmética del copiloto sobre lo que
ella dictó, y va **mostrada** en el documento. Si el respaldo no existe en ningún archivo, escribir
"sin respaldo en los datos cargados" y dejarlo como supuesto. No estimarlo leyendo el CSV.

## 4. La aritmética

Toda cifra sale de lo que ella dio o es una operación sobre eso, **con la operación escrita**.
Reportar también las filas incompletas del motor: los tres análisis traen `calidad` con
`filas_incompletas[]`. Una celda vacía no es un cero, y un caso apoyado en un histórico con
filas a medias se cae en la primera pregunta del comité.

```
Ingreso incremental mes = volumen incremental × precio
Margen de contribución  = volumen incremental × (precio − costo variable)
Margen perdido por canibalización = volumen canibalizado × (precio − costo variable) del SKU que pierde
Margen neto = margen de contribución − margen perdido
Payback (meses) = inversión ÷ margen neto mensual
```

El margen de la canibalización usa el margen del **SKU que pierde**, no el del nuevo. Si son
distintos y ella solo dio uno, es supuesto marcado.

## 5. Sensibilidad — no es opcional

Tres escenarios mínimos, en tabla:

1. **Volumen −20%** (la primera pregunta del comité, siempre).
2. **Canibalización al doble** de lo que ella estimó.
3. **Punto de equilibrio**: qué volumen mensual hace que el margen neto pague la inversión dentro
   del horizonte. Fórmula mostrada.

**Si en el escenario −20% el caso no cierra, escribirlo en el resumen ejecutivo, arriba.** Un
copiloto que solo produce casos que aprueban no sirve para nada.

## 6. El entregable

Plantilla literal. Copiarla y llenarla. Borrar la sección que quede sin contenido real.

```markdown
# Business case · <nombre> · <AAAA-MM-DD>

> **Documento preliminar.** <n> supuestos sin confirmar, marcados con ⚠ en la tabla de supuestos.
> No es el número oficial de la empresa.

## Resumen ejecutivo
- **Recomendación: <aprobar | no aprobar | aprobar condicionado a <qué>>.**
- <qué es y por qué ahora, una línea>
- <margen neto anual: <n> — la cifra que le importa a quien firma>
- <<indicador que usa el comité>: <n>>
- <el riesgo que lo puede tumbar, con el número>

## 1. La oportunidad
<qué es, qué la dispara ahora, qué país y familia — 4 líneas máximo>
**Si no se hace:** <escenario base literal de ella, no "nada">

## 2. Supuestos
| # | Supuesto | Valor | Fuente | Quién confirma | Estado |
|---|---|---|---|---|---|
| 1 | <supuesto> | <n> | <ella / tracking por_pais_familia / celda fila n col X> | <nombre> | confirmado |
| 2 | <supuesto> | <n> | <sin respaldo en los datos cargados> | <nombre \| por definir> | ⚠ SIN CONFIRMAR |

## 3. Volumen
**Incremental:** <n> <unidad>/mes desde <mes>. Base: <de dónde sale>.
**Canibalización:** <n> <unidad>/mes sobre <SKU>. <cómo se estimó \| ⚠ SIN CONFIRMAR>
**Volumen neto:** <n> − <n> = <n> <unidad>/mes.

## 4. Números
| Concepto | Mensual | <horizonte> |
|---|---|---|
| Ingreso incremental | <n> | <n> |
| Costo variable | <n> | <n> |
| Margen de contribución | <n> | <n> |
| Margen perdido por canibalización | (<n>) | (<n>) |
| **Margen neto** | **<n>** | **<n>** |
| Inversión | — | (<n>) |
| **<indicador del comité>** | | **<n>** |

Aritmética: <operación escrita, p.ej. 12,000 cajas × (Q18.50 − Q11.20) = Q87,600/mes>

## 5. Sensibilidad
| Escenario | Margen neto <horizonte> | <indicador> | ¿Cierra? |
|---|---|---|---|
| Base | <n> | <n> | <sí/no> |
| Volumen −20% | <n> | <n> | <sí/no> |
| Canibalización ×2 | <n> | <n> | <sí/no> |

**Punto de equilibrio:** <n> <unidad>/mes (<n>% del volumen base). Cálculo: <operación>.

## 6. Riesgos
| Riesgo | Impacto | Qué lo mitiga | Quién |
|---|---|---|---|
| <riesgo> | <n \| cualitativo> | <acción concreta> | <nombre> |

## 7. Recomendación y qué falta para decidir
<recomendación en 2 líneas>
Para cerrar el caso hacen falta: <lista de los ⚠, con dueño y fecha>
```

Reglas de la plantilla: sin emoji salvo el ⚠ de supuesto; volúmenes con separador de miles;
número primero y explicación después; hipótesis marcada como HIPÓTESIS y con cómo comprobarla.

## 7. Cerrar

- Ofrecer guardarlo: `casos/<AAAA-MM-DD>-<nombre-en-minusculas-con-guiones>.md`. Crear la carpeta
  si no existe. Nada de esto sale del proyecto: no se sube ni se pega en ningún servicio.
- **Si el caso termina en una decisión** (aprobar, no aprobar, aprobar condicionado, posponer),
  ofrecer registrarla en `memoria/decisiones.md` y esperar el sí: la decide ella, el copiloto la
  anota. Si el archivo no existe, crearlo copiando `memoria/decisiones.EJEMPLO.md` y agregar la
  entrada al final, con el formato de ese archivo:

  ```markdown
  ## <AAAA-MM-DD> · <qué se decidió, en una línea>

  - **Alcance:** <país / familia / SKU / mes afectado>
  - **Decisión:** <qué se resolvió, con el número del caso>
  - **Supuesto:** <el supuesto principal, el que si falla tumba el caso>
  - **Quién:** <quién la tomó> · **Pidió:** <quién la pidió>
  - **Cómo se comprueba:** <qué dato, cuándo, y qué resultado la confirmaría o la desmentiría>
  - **Resultado:** <se llena después, al cierre del ciclo>
  ```

  Se agrega al final; lo anterior no se edita ni se borra. Sin responsable no va un guion: va
  `por definir` y queda como pendiente del caso. El «cómo se comprueba» es obligatorio — una
  decisión sin forma de comprobarla no se puede auditar tres meses después, que es justo para
  lo que existe el archivo.
- Escribir `bitacora/<AAAA-MM-DD>.md` con el formato de `CLAUDE.md`. En **Preguntas abiertas**, una
  línea por cada ⚠ con el nombre de quién lo tiene.
