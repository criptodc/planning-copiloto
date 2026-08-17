---
name: reunion
description: Prepara en 5 minutos la agenda de una reunión de 30 con uno de los coordinadores (por país o familia) o la reunión de consenso del ciclo. Trae el pendiente anterior, 5 puntos con dato y pregunta, y lo que ella decide sin más análisis.
---

# Reunión

Una reunión de 30 minutos sin agenda se va en que le cuenten qué pasó. Ella ya sabe qué pasó:
viene a decidir. El entregable es la agenda, no el reporte.

## 1. Preguntar el alcance (una sola vez, corto)

> ¿Con quién es y de qué? — (a) coordinador de un país, (b) coordinador de una familia,
> (c) reunión de consenso del ciclo.

Si el perfil (`memoria/perfil.md`) ya dice quién lleva qué país o familia, proponer el alcance
desde el copiloto y que ella solo confirme. No preguntar dos veces.

## 2. Correr el análisis que toca

**Tres guardas antes de correr nada:**

- **Si `/bloques` MODO B ya corrió hoy, no se vuelve a correr el motor.** Se toma ese paquete tal
  cual —doble conteo, `explican_el_80_pct[]`, sesgo por área— y esta skill le pone lo que el paquete
  no trae: tiempos, orden de la sesión y la decisión que se cierra. Dos salidas sobre una corrida.
- **`bloques.csv` puede no existir.** Está en `.gitignore` y no viene en una instalación nueva; el
  motor sale con error si falta. Comprobar primero. Si no está, decirlo en una línea —«No hay
  `bloques.csv`: la agenda va con tracking y FVA»—, armar la agenda con esos dos y ofrecer
  `/bloques` para empezar a registrarlos. No rodear el error ni suponer los building blocks.
- **Los archivos son los de ella.** Descartar los `datos/ejemplo-*.csv` salvo que se pidan a
  propósito; si la agenda sale de ellos, va rotulada `DATOS DE EJEMPLO — no son cifras de la empresa`.

```bash
# desde la raíz del proyecto
# (a) y (b) — reunión con un coordinador
node scripts/planning.mjs tracking  <archivo de tracking>
node scripts/planning.mjs cobertura <archivo de inventario>   # si hay archivo
# (c) — consenso del ciclo
node scripts/planning.mjs bloques   bloques.csv
node scripts/planning.mjs fva       <archivo de fva>          # si hay historia
```

**El filtrado se hace leyendo los campos que el motor ya devuelve. No se recalcula nada.**

| Alcance | De dónde sale cada número |
|---|---|
| País | `tracking.por_pais[]` con ese `pais`; para abrir cada punto, `por_pais_familia[]` de ese país |
| Familia | `tracking.por_familia[]` con esa `familia`; para abrir cada punto, `por_pais_familia[]` de esa familia |
| Consenso | `bloques.por_area[]`, `posible_doble_conteo[]`, `explican_el_80_pct[]`, `fva.por_area_mes[]` |

**La unidad de cada punto es país × familia.** `tracking.por_pais_familia[]` ya trae ese cruce
—`venta`, `plan`, `brecha`, `cumplimiento_pct`, `lineas`— y es como se reparte el equipo: un punto
de agenda es una celda de esa lista. `top_desviaciones[]` sirve para nombrar el SKU **dentro** del
punto, nunca para el número que lo encabeza.

**Prohibido sumar filas de `top_desviaciones[]`** para armar el total de un país o de una familia:
viene cortado en 15, así que esa suma no es el total de nada. El total ya está calculado en
`por_pais[]`, `por_familia[]` y `por_pais_familia[]`.

Cobertura filtrada: de `quiebre[]` y `sobre_inventario[]` se citan las filas cuyo `pais`/`familia`
sea el del alcance. Solo se puede decir "son N en quiebre en Honduras" si
`listas_cortadas.quiebre` es `false` (ahí la lista está completa y contarla es citar filas). Si es
`true`, escribir *"al menos N, la lista del motor viene cortada en 25"*. Lo mismo con
`top_desviaciones_es_parcial`. El reparto completo sobre **todas** las líneas, sin corte, está en
`cobertura.por_pais[]` y `cobertura.por_familia[]`: de ahí sale cuántas hay, no de contar la lista.

Si el alcance no aparece en ninguna lista, eso **no es cero**: es que no está entre los peores.
Decirlo así.

## 3. Leer la última bitácora

Listar `bitacora/` y abrir la entrada más reciente. Sacar **Preguntas abiertas** y **Vigilar** que
toquen a esa persona o a ese ciclo: eso es el punto 1 de la agenda, antes que cualquier hallazgo
nuevo. Si el pendiente anterior no se cierra, la reunión siguiente es la misma reunión.

Buscar también las 2 o 3 entradas anteriores por el mismo nombre o país: si algo lleva tres
bitácoras abierto, la agenda lo dice con el número de veces.

## 4. Escribir la agenda

Plantilla literal. Copiarla y llenarla. Borrar la sección vacía, no rellenarla.

```markdown
# Reunión · <Nombre> · <país/familia/consenso> · <AAAA-MM-DD> · 30 min

**Objetivo:** al salir queda decidido <la decisión concreta, una línea>.

## Pendientes de la vez pasada (<fecha de esa bitácora>) — <N> min
- <compromiso textual> · <quién> · **<cerrado | abierto desde hace N reuniones | sin respuesta>**
- <si no hay bitácora previa: "Primera reunión registrada. Desde hoy hay track record.">

## Puntos — <N> min

**1. <NÚMERO PRIMERO>: <p. ej. Salsa Honduras, -5,800 cajas (34.8% de cumplimiento)>** — <N> min
- Dato: <tracking.por_pais_familia — venta vs plan; el SKU que lo explica, de top_desviaciones[]>
- HIPÓTESIS: <si la hay>. Se comprueba <cómo>.
- Pregunta: <abierta y específica; "¿la caída arranca antes o después del quiebre del 3 de agosto?">

**2. <número>: <tema>** — <N> min
- Dato: <…>
- Pregunta: <…>

<hasta 5 puntos; los minutos suman 30 con pendientes y cierre>

## Decido hoy — <N> min
- <decisión que ella puede resolver sin más análisis, con el número que la sostiene>
- <si no hay ninguna: "Nada maduro. Todo lo de arriba necesita el dato que trae él/ella.">

## Le pido a <Nombre>
- <qué falta exactamente> · <quién lo trae> · <fecha comprometida>

## Calidad del dato
- <N> de <total> líneas sin venta o sin plan. <Qué no se puede afirmar por eso.>
```

## Reglas de la agenda

- **Cada punto arranca con el número, no con el tema.** "Salsa Honduras, -5,800 cajas
  (34.8% de cumplimiento — `tracking.por_pais_familia`)", nunca "revisar el desempeño de Honduras".
- **El porcentaje es `cumplimiento_pct` tal cual; no se convierte a «-n% vs plan».** El motor
  devuelve lo que se cumplió (34.8), no lo que faltó (-65.2), y `top_desviaciones[]` no trae
  ningún porcentaje. Restarle 100 para darle vuelta es calcular a ojo, que es justo lo prohibido:
  se escribe «34.8% de cumplimiento». La caída va en volumen, que sí es un campo: `brecha`.
- **Máximo 5 puntos y los minutos suman 30 incluyendo el cierre.** Si no cabe, algo se cae:
  escribirlo abajo como `Fuera de agenda (a la siguiente): <tema>`. No meter un sexto punto de 2
  minutos: eso es lo que hace que la reunión termine en 45.
- **Nada informativo.** Si el punto no requiere una decisión ni información que solo esa persona
  tiene, va por correo. Borrarlo de la agenda e indicar que va por correo.
- **Preguntas abiertas y específicas.** No "¿por qué vamos mal?" sino "¿los -40,000 son 2 clientes
  o está repartido en toda la ruta?".
- **Dato e hipótesis, distinto.** La hipótesis lleva la palabra HIPÓTESIS y cómo comprobarla.
  Si no se sabe la causa, escribir la pregunta; no adornarla de diagnóstico.
- **"Decido hoy" es lo que evita la reunión de seguimiento de la reunión.** Si sale vacío dos
  veces seguidas con la misma persona, decirlo: el problema no es el dato, es el ciclo.
- **"Le pido a" siempre lleva fecha.** Sin fecha no es un compromiso, es un comentario.
- Volúmenes con separador de miles, sin decimales. Sin emoji. Sin relleno.
- Nada de esto es el número oficial de la empresa. Es la lectura del copiloto; ella decide.

## 5. Después de la reunión

Al entregar la agenda, cerrar con esta oferta, literal:

> Al salir de la reunión, con dictarme los acuerdos los registro en la bitácora de hoy con
> responsable y fecha. Eso es lo que la próxima vez aparece como "Pendientes de la vez pasada".

Si ella dicta los acuerdos, escribirlos en `bitacora/<AAAA-MM-DD>.md` en el formato de
`CLAUDE.md`. **Si el archivo del día ya existe, agregar dentro de sus secciones, no reescribirlo:**
la sesión que armó la agenda ya dejó ahí su entrada y reescribirla la borra. Cada acuerdo así:

```markdown
## Preguntas abiertas
- <compromiso> → <responsable>, para el <AAAA-MM-DD>
```

Si el acuerdo tiene supuesto y responsable (un ajuste de plan, un corte de producción, un
building block que se cae), va **además** a `memoria/decisiones.md`, al final, sin editar lo
viejo. Ese archivo es el único lugar donde tres meses después se puede ver quién decidió qué y
si le atinó.

`memoria/decisiones.md` no existe en una instalación nueva (`memoria/` está en `.gitignore`): si
falta, crearlo copiando `memoria/decisiones.EJEMPLO.md` y agregar el acuerdo debajo. Sin ese paso
el acuerdo se escribe en un archivo que nadie más va a leer.
