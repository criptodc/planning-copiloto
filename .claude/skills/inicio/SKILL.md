---
name: inicio
description: Wizard de arranque. Se corre UNA vez, la primera vez que ella abre el copiloto, para llenar la memoria (quién es, su alcance, su equipo, su calendario, sus indicadores y sus datos). Sin esto el copiloto no debe producir análisis.
---

# Wizard de arranque

Este wizard configura el copiloto por primera vez. Al terminar, `memoria/perfil.md` y
`config.json` quedan llenos y el copiloto ya sabe para quién trabaja.

**Antes de arrancar, correr `node scripts/memoria.mjs --estado`.** Si `configurado` es `true`,
NO se vuelve a correr el wizard entero: preguntarle qué quiere actualizar y editar solo esa parte
de `memoria/perfil.md`.

## Paso 0 — Crear los archivos de memoria

Del repositorio solo vienen las **plantillas**. Los archivos de trabajo se crean acá, y por eso
mismo nunca se suben a GitHub: llevan datos de la empresa.

Son tres, y cada uno se crea copiando su plantilla:

| Plantilla (viene del repo) | Archivo de trabajo (se crea acá) |
|---|---|
| `memoria/perfil.EJEMPLO.md` | `memoria/perfil.md` |
| `memoria/aprendizajes.EJEMPLO.md` | `memoria/aprendizajes.md` |
| `memoria/decisiones.EJEMPLO.md` | `memoria/decisiones.md` |

**Nunca se sobrescribe un archivo que ya existe.** Copiar con `cp -n`, que no pisa el destino:

```bash
cd memoria
cp -n perfil.EJEMPLO.md perfil.md
cp -n aprendizajes.EJEMPLO.md aprendizajes.md
cp -n decisiones.EJEMPLO.md decisiones.md
```

El `-n` no es una precaución de más: en un archivo que ya existe está la historia acumulada, y
una corrida del wizard para actualizar un solo dato **no puede borrar meses de aprendizajes y
decisiones**. Si los tres ya existían, este paso no hace nada y así tiene que ser — el wizard
sigue en «Cómo se conduce».

## Cómo se conduce

Esto lo va a contestar una gerente entre reuniones. Conducirlo así:

- **Un bloque a la vez.** Cinco bloques, 3-6 preguntas cada uno. Nunca las 25 juntas.
- **Preguntas numeradas**, para que pueda contestar `1) ... 2) ...` de corrido.
- **"No sé" es una respuesta válida.** Se anota en *Pendientes de confirmar* y se sigue.
  Trabar el wizard en un dato que ella no tiene a mano hace que abandone en el bloque 2.
- **No adivinar nada.** Un perfil con datos inventados es peor que un perfil vacío: el
  copiloto va a razonar sobre ellos durante meses sin que nadie se dé cuenta.
- Al cerrar cada bloque, **repetirle en una línea lo que se entendió** y continuar.
- Si dice "después", guardar lo que haya e indicarle con qué comando retomar.

---

## Bloque 1 — Quién es y qué maneja

> Arranquemos por lo básico, son 5 preguntas:
> 1. Su nombre, como prefiera que aparezca en los reportes.
> 2. ¿El cargo exacto y la empresa?
> 3. ¿Qué planifica: demanda, inventarios, producción, o las tres?
> 4. ¿En qué países? (conviene nombrarlos todos, aunque sean varios)
> 5. ¿Cuáles son las familias o categorías de producto, y cuántos SKUs maneja en total?

Cerrar preguntando la unidad, porque contamina todo reporte posterior:

> 6. ¿En qué unidad se habla de volumen: cajas, toneladas, unidades? ¿Y en qué moneda el valor?

## Bloque 2 — El equipo y el calendario

> 1. ¿Cuántos coordinadores tiene el equipo y cómo se reparten el trabajo? (nombre y qué lleva
>    cada uno: países, familias, o parte del proceso)
> 2. ¿Con qué frecuencia sale cada cosa? Con el día, si lo tiene fijo:
>    tracking de venta, inventarios, forecast, cierre de mes.
> 3. ¿Cuándo es la reunión de consenso del forecast? ¿Y cuál es la próxima?
> 4. ¿Quién aprueba sus decisiones y qué es lo que esa persona mira primero?
> 5. ¿Hay otros actores que tenga que tener en cuenta? (equipo de IBP, Sistemas, corporativo)

La pregunta 3 no es decorativa: la fecha del próximo ciclo es lo que le permite al copiloto
avisarle con tiempo en vez de reaccionar tarde. Si no la sabe, marcarla como pendiente.

## Bloque 3 — Cómo la miden

> 1. ¿Con qué indicadores la miden? (error de forecast, quiebres, días de inventario, nivel de
>    servicio, otros)
> 2. Del error de forecast: ¿lo calculan como MAPE, WMAPE, BIAS, o de otra forma? ¿Sobre qué
>    nivel: SKU, familia, país?

> 3. ¿Hay meta numérica en cada uno? ¿Cuál?
> 4. ¿Cuál de todos es el que más aprieta hoy?

La pregunta 2 no es para el archivo: se usa. El motor devuelve las tres formas a la vez
(`mape_*_pct`, `wmape_*_pct`, `bias_agregado_pct`), y el reporte de `/fva` tiene que encabezar
con **la que mide la empresa**. Con otra, los números no van a cuadrar contra el reporte del IBP
y la discusión se va a ir a por qué no coinciden, en vez de a qué área sesga. Anotar cuál es en
el perfil; las otras dos se pueden mostrar debajo como contraste.

Después, los umbrales de cobertura, que van a `config.json` y **son política de la empresa**:

> 5. En días de inventario: ¿debajo de cuántos días se considera riesgo de quiebre, y arriba de
>    cuántos se considera sobre-inventario?
> 6. La columna de demanda, ¿a cuántos días corresponde? (30 si es demanda mensual)

Si no los sabe, poner `15 / 60 / 30`, escribir `"umbrales_confirmados": false` en `config.json`,
anotarlo en *Pendientes* y **advertirlo en cada reporte de cobertura hasta que se confirmen**. Un
SKU marcado en quiebre con un umbral inventado manda a alguien a producir de más.

## Bloque 4 — Los datos

> 1. ¿Qué reportes va a querer que analice? (tracking diario, inventarios, forecast vs real,
>    building blocks)
> 2. ¿De dónde sale cada uno: SAP, Power Query, un Excel armado a mano?
> 3. ¿Hay algo que ya se sepa que viene sucio o incompleto en esos archivos?

Después:

1. **El primer pendiente del perfil, antes que cualquier otro: el snapshot de FVA.** Si quiere
   medir si el forecast sale sesgado —que es el dolor declarado—, hay que guardar el consenso de
   cada ciclo en `datos/fva-historia.csv` **desde este mes**. Una fila por área, familia y mes,
   con las columnas `Area,Familia,Mes,Baseline,Consenso,Venta` (formato en
   `datos/ejemplo-fva-historia.csv`); la venta se completa cuando cierre el mes.
   **Sin tres ciclos guardados no hay FVA, y hacia atrás no se reconstruye**: el consenso de un
   ciclo cerrado ya nadie lo tiene. Es la acción con más valor de todo el wizard y la que más
   tarda en rendir, así que se arranca hoy aunque el resto quede pendiente.
2. Pedirle que exporte esos reportes a CSV y los deje en `datos/`.
   Desde Excel: **Archivo → Guardar como → CSV UTF-8**. No tiene que limpiarlos ni quitar
   columnas: el motor usa las que necesita e ignora el resto.
3. Si todavía no tiene los suyos, se puede probar con los `datos/ejemplo-*.csv` y volver a
   correr `/inicio` cuando los tenga.
4. **Correr la skill `/configurar`** para el mapeo de columnas. No duplicar ese trabajo acá.

## Bloque 5 — Datos de la empresa y preferencias

Este bloque es corto pero es el que le puede ahorrar un problema. Plantearlo sin dramatismo:

> Dos cosas antes de terminar.
> 1. Los archivos se quedan en su computadora, pero lo que Claude Code lee se procesa en los
>    servidores de Anthropic. ¿Ya está aprobado por Sistemas usarlo con datos de la empresa,
>    o prefiere arrancar con datos anonimizados (códigos en vez de nombres, volúmenes
>    escalados)? El análisis funciona igual: lo que importa son las proporciones.
> 2. Del reporte diario: ¿qué largo prefiere? ¿Y hay algo que no le interesa ver?

Si elige anonimizado, anotarlo en el perfil: los reportes tienen que decirlo cuando el número
absoluto importe, porque no es el real.

---

## Antes de cerrar — la demostración de 2 minutos

Ofrecerla siempre, con estas palabras o parecidas:

> Antes de terminar: ¿le muestro en 2 minutos qué produce esto? Corro el análisis sobre un
> archivo de ejemplo que ya viene incluido, sin tocar ningún dato de la empresa.

Si acepta, correr `/dia` sobre `datos/ejemplo-tracking.csv` y **rotular toda la salida
`DATOS DE EJEMPLO — no son cifras de la empresa`**. Está permitido sobre los `ejemplo-*.csv`
aun sin perfil terminado; sobre cualquier otro archivo, no.

Sirve para dos cosas: enseñar la forma del reporte antes de pedirle más datos, y **cazar un
motor roto** —si la demostración falla, el problema es del entorno y no de su mapeo.

---

## Cerrar el wizard

1. **Escribir `memoria/perfil.md`** respetando la estructura que ya tiene la plantilla, y
   **borrar la línea `PENDIENTE DEL WIZARD`** — mientras esté, el copiloto sigue arrancando
   en modo sin configurar.
2. Todo lo que quedó sin respuesta va a **Pendientes de confirmar**, con la pregunta redactada
   tal cual para poder hacérsela después.
3. **Escribir o completar `config.json`** con el mapeo de `/configurar` y los umbrales del bloque 3.
4. **Verificar que funciona de verdad**, no darlo por hecho:
   ```bash
   node scripts/prueba.mjs                                    # el motor está sano
   node scripts/memoria.mjs --estado                          # configurado: true
   node scripts/planning.mjs tracking datos/<su archivo>.csv  # corre sobre SUS datos
   ```
   Si el tercero falla, el wizard **no está terminado**: arreglar el mapeo y repetir.
5. Mostrarle los totales del análisis y **preguntarle si el orden de magnitud le cuadra**. Es la
   única forma de cazar una columna mapeada al campo equivocado: los números salen sin error
   y están mal.
6. Primera entrada de `memoria/aprendizajes.md`: qué quedó configurado y qué quedó pendiente.
7. Cerrar con el menú de lo que ya puede hacer:

```
Listo. Desde ahora:

  /dia         cada mañana — qué pasó, qué cambió desde ayer, qué preguntar
  /coberturas  inventarios a fondo: quiebres y sobre-inventario
  /bloques     registrar y revisar los building blocks del ciclo
  /fva         al cierre — qué ajustes mejoraron y qué área sesga
  /caso        armar un business case
  /reunion     preparar la reunión con un coordinador

Pendiente de confirmar: <lista, o "nada">
```

## Si vuelve a correr el wizard

No arrancar de cero. Mostrarle el perfil actual, preguntar qué cambió y editar solo eso.
Si lo que cambió es estructural (entró un país, cambió el equipo, se movió una meta), anotarlo
también en `memoria/aprendizajes.md` con la fecha: saber **cuándo** cambió el alcance explica
después por qué una serie se quiebra en un mes.
