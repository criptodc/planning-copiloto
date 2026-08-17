# Decisiones

El libro de por qué. Cada vez que se toma una decisión de planning —se sube un
forecast, se frena una producción, se acepta un bloque, se cambia un umbral—
entra acá con su supuesto y su responsable.

Sirve para una sola pregunta, y es la que hoy nadie puede contestar tres meses
después: **"¿por qué subimos el forecast de X en marzo?"**. Sin esto, la
respuesta es la memoria de quien estuvo en la reunión.

Se agrega al final. **No se edita ni se borra una decisión pasada**: si cambió,
entra una decisión nueva que dice que revierte a la anterior. El valor del
registro es que es fiel, no que esté al día.

**Formato:**

```markdown
## AAAA-MM-DD · <qué se decidió, en una línea>

- **Alcance:** <país / familia / SKU / mes afectado>
- **Decisión:** <qué se hizo, con el número>
- **Supuesto:** <bajo qué condición es correcta>
- **Quién:** <quién la tomó> · **Pidió:** <quién la pidió>
- **Cómo se comprueba:** <qué dato, cuándo, y qué resultado la confirmaría o la desmentiría>
- **Resultado:** <se llena después, al cierre del ciclo>
```

El campo **Resultado** es el que convierte esto en track record. Al correr
`/fva` al cierre, se vuelve acá y se llenan los resultados de las decisiones
del ciclo. Un libro de decisiones sin resultados es solo un archivo.

---
