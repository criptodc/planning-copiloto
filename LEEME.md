# Copiloto de Planning

## 1. Qué es esto

Un copiloto que lee los reportes que ya se exportan y los analiza **siempre de la misma forma**:
venta contra plan, días de cobertura, FVA y building blocks. Dice qué cambió desde ayer,
qué se está saliendo del umbral y qué preguntarle a cada coordinador.
Corre en su computadora, dentro de su Claude Code. No es un dashboard más: es la lectura
del dashboard, hecha igual todos los días y con memoria de lo que pasó la semana pasada.

## 2. Qué hace falta (Windows)

Tres cosas. Claude Code ya está instalado; faltan dos y las dos son instalaciones estándar.

**a) Node.js** — es lo que ejecuta el motor de cálculo.
Descargar de [nodejs.org](https://nodejs.org): el botón grande que dice **LTS**, versión
**Windows Installer (.msi)**. Instalar con las opciones por defecto.

⚠️ **Después de instalarlo hay que cerrar y volver a abrir la terminal** (y Claude Code).
Windows solo actualiza el PATH en ventanas nuevas: si no, `node` sigue sin existir aunque
esté instalado, que es el tropiezo número uno.

**b) GitHub Desktop** — es como llega el proyecto y como llegan las mejoras después.
Descargar de [desktop.github.com](https://desktop.github.com). Se usa con botones, sin comandos.

Para confirmar que Node quedó bien, abrir **PowerShell** (tecla Windows, escribir `powershell`)
y escribir:

```powershell
node --version
```

- Si responde algo como `v22.11.0`, listo.
- Si dice *"no se reconoce como un comando interno o externo"*, la terminal es vieja: cerrarla
  y abrir una nueva. Si sigue igual, reinstalar Node.
- Si la laptop corporativa no deja instalar nada, hablar con Sistemas. Es software común y la
  petición es de dos minutos.

**Sin Node el motor de cálculo no corre**, y sin motor los números los tendría que estimar el
modelo leyendo la tabla. Eso es exactamente lo que este proyecto no hace.

## 3. Instalación

**Paso 1 — Aceptar la invitación al repositorio.** Llega un correo de GitHub. Hace falta una
cuenta de GitHub (gratis, con el correo que sea, no tiene que ser el del trabajo).

**Paso 2 — Traer el proyecto con GitHub Desktop.**
Abrir GitHub Desktop → iniciar sesión con la cuenta de GitHub →
`File > Clone repository` → pestaña **GitHub.com** → elegir **planning-copiloto** →
elegir dónde guardarlo (`Documentos` está bien) → **Clone**.

Anotar la carpeta donde quedó: es donde hay que abrir Claude Code.

**Paso 3 — Abrir Claude Code dentro de esa carpeta.** Esto es lo que más se equivoca: Claude
Code tiene que estar **parado adentro** de la carpeta del proyecto, no en el escritorio ni en
la carpeta de arriba. Si no, no encuentra ni las skills ni la memoria.

**Paso 4 — Comprobar que todo quedó sano:**

```powershell
node scripts/prueba.mjs
```

Tiene que terminar en `todas bien.` (el número de comprobaciones sube cada vez
que se agrega una; lo que importa es que termine bien y sin errores)

Si responde eso, el motor está sano y se puede confiar en los números que salgan de él.
Si falla, copiar el error y pegárselo a Claude Code.

### Cómo llegan las mejoras después

Cuando haya una versión nueva: abrir GitHub Desktop y tocar **Fetch origin** y después
**Pull origin**. Listo, nada más.

Nada de lo suyo se sube a GitHub. Están excluidas las carpetas enteras `datos/`,
`memoria/`, `bitacora/` y `casos/`, más `config.json` y `bloques.csv`. Lo único que
viaja son las plantillas `.EJEMPLO` y los `ejemplo-*.csv`. Una actualización nunca
pisa el trabajo propio.

## 4. Primer uso

**Paso 1 — Exportar los reportes a CSV y dejarlos en la carpeta `datos/`.**

En Excel: `Archivo > Guardar como > CSV UTF-8 (delimitado por comas)`.

No hace falta limpiar ni reformatear nada. El motor detecta solo si el archivo viene con
**punto y coma** como separador y **coma decimal** (que es lo que hace Excel en español),
o con coma y punto decimal. También aguanta el BOM de Excel, los paréntesis de negativo
contable `(1.234)`, los porcentajes y los `#N/A`. Exportar y ya.

**Paso 2 — Correr `/inicio`.** Una sola vez. Es la entrevista de arranque: quién es, su
alcance, su equipo, su calendario y sus indicadores. Sin esto el copiloto no sabe si el
trabajo va en cajas o en hectolitros ni cuáles son los umbrales, así que no debe entregar análisis.

**Paso 3 — Correr `/configurar`.** Lee los CSV, muestra qué columnas encontró y pregunta
cuál es cuál. Escribe el mapeo en `config.json` y ya no se vuelve a preguntar.

De ahí en adelante ya se puede correr cualquiera de los comandos de abajo.

## 5. El uso diario

| Comando | Cuándo |
|---|---|
| `/inicio` | Una sola vez, la primera vez. Llena la memoria del copiloto. |
| `/configurar` | Una sola vez, para que aprenda los nombres de las columnas. Se repite solo si cambia un reporte. |
| `/dia` | Cada mañana. El digest en 2 minutos antes de las reuniones. |
| `/coberturas` | Inventarios a fondo: quiebre, sobre-stock, concentración. |
| `/bloques` | Registrar y revisar los building blocks del ciclo. |
| `/fva` | Al cierre: qué ajustes mejoraron el pronóstico y qué área sesga. |
| `/caso` | Armar un business case para comité. |
| `/reunion` | Preparar la reunión con un coordinador. |

## 6. Los datos

Esta sección se lee completa antes de cargar el primer archivo real.

**Dónde queda qué.** Los archivos se quedan en su computadora: el copiloto no los sube a
ningún lado. Pero **lo que Claude Code lee se procesa en los servidores de Anthropic**. En una
empresa que tiene una lista de herramientas aprobadas, meter datos de venta e inventario en una
que no está en esa lista es un riesgo laboral real, no un tecnicismo — y más todavía durante
una integración corporativa, cuando las políticas se están rescribiendo.

Qué hacer, en este orden:

**a) Lo más seguro y ya útil: correrlo con datos anonimizados.**
Códigos en vez de nombres de SKU y de cliente, e índices o volúmenes escalados por un factor
en vez de cifras absolutas. El análisis funciona **idéntico**: desviación contra plan, días de
cobertura, FVA y doble conteo dependen de proporciones, no de la cifra absoluta. Un SKU con
32 días de cobertura tiene 32 días se llame como se llame y esté escalado o no.
Ese reemplazo se hace en Power Query con una tabla de equivalencias
(`SKU real → SKU-0417`) que se queda en su máquina y nunca se exporta.

**b) Preguntarle a Sistemas antes de usarlo con datos reales.** Es una pregunta de cinco
minutos y da cobertura por escrito. Vale más que cualquier precaución técnica.

**c) Si aun así se decide usarlo con datos reales**, que sea una decisión consciente y propia,
y hablada con la jefatura directa. No es algo que se resuelve sin avisar.

**Lo que sí es siempre seguro:** los building blocks, los supuestos, los porcentajes, las
decisiones y las minutas. Eso es su cuaderno profesional, no la base de datos de la empresa.
Ahí no hay ni un dato de cliente ni una cifra de venta cruda.

**Nunca** subir estos archivos a nubes personales (Drive, Dropbox, OneDrive personal) ni
mandarlos por correo personal. Ese es el camino por el que se pierde el control de un archivo.

## 7. Cómo encaja con lo que ya hay

Esto **no reemplaza** el dashboard IBP de la empresa ni el proceso oficial de forecast.

- El dashboard muestra **qué pasó**.
- Esto explica **por qué**, **avisa antes** de que el número se vuelva un problema, y
  **audita** si los ajustes del consenso están mejorando o empeorando el pronóstico.

Todo lo que se corra acá va **en paralelo** al método oficial hasta que los números den igual.
Cuando den igual, queda una segunda lectura que avisa temprano. Cuando no den igual,
queda justo la pregunta que valía la pena hacer. Ninguna salida de acá es "el número oficial".

## 8. Si algo falla

**"No encuentro la columna de venta / inventario / …"**
El error dice exactamente qué columna falta y cómo declararla. Correr `/configurar` y volver
a intentar. Pasa cuando cambia el nombre de una columna en el reporte de origen.

**Los números se ven 1000 veces más grandes o más chicos.**
Es el separador decimal. Correr `node scripts/prueba.mjs`: si termina en `todas bien`,
el motor está sano y el problema es del archivo; avisarle a Claude Code y pasarle las primeras
filas del CSV para ver qué trae.

**"No existe el archivo".**
Revisar que el archivo esté dentro de `datos/`, que termine en `.csv` y que el nombre no lleve
tildes ni espacios raros.

**En cualquier otro caso:** copiar el error completo y pegárselo a Claude Code. Para eso está.
Mejor no arreglar el CSV a mano antes de preguntarle.

## 9. Qué NO hace

- **No decide los building blocks.** El conocimiento comercial es suyo y de su equipo.
  El copiloto los cuantifica con historia, detecta inconsistencias y audita.
- **No reemplaza el forecast oficial.** Lo de acá va en paralelo, para comparar.
- **No diagnostica causas.** Correlaciona y entrega la pregunta; el "por qué" lo confirma
  quien conoce el mercado.
- **No promete nada que el dato no sostenga.** Si no alcanza para afirmarlo, lo dice en vez
  de rellenar con una cifra bonita.
