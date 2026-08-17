# Copiloto de Planning

Un copiloto de Claude Code para gerencia de planning de demanda: lee los reportes que ya se
exportan, los analiza **siempre igual**, dice qué cambió desde ayer y qué preguntarle a cada
coordinador. Con memoria entre sesiones.

Está pensado para un rol de S&OP con catálogo grande y varios mercados: demanda, inventarios,
producción, forecast de consenso por *building blocks* y medición de FVA.

**→ Las instrucciones de instalación y uso están en [LEEME.md](LEEME.md).**

---

Lo que hay acá:

| | |
|---|---|
| `LEEME.md` | Instalación y uso. **Empezar por acá.** |
| `CLAUDE.md` | El contrato de comportamiento del copiloto. |
| `.claude/skills/` | Los comandos: `/inicio`, `/configurar`, `/dia`, `/coberturas`, `/bloques`, `/fva`, `/caso`, `/reunion`. |
| `scripts/planning.mjs` | El motor de cálculo. Node puro, sin dependencias. |
| `scripts/memoria.mjs` | La memoria persistente, que se carga sola al abrir cada sesión. |
| `scripts/prueba.mjs` | Autocomprobación. `node scripts/prueba.mjs` |
| `datos/EJEMPLOS.md` | Qué formato tienen que tener los archivos, con datos de ejemplo para probar. |

**Los datos de la empresa no viven en este repositorio y no se suben nunca.** Lo que viaja son
las plantillas `.EJEMPLO` y los `ejemplo-*.csv`. Todo lo demás —`datos/`, `memoria/`,
`bitacora/`, `casos/`, `config.json` y `bloques.csv`— está excluido en `.gitignore`, verificado
con `git check-ignore`.

El motor existe por una razón: con cientos de SKUs a la vista, un modelo de lenguaje que lee la tabla y
dice "las tres desviaciones más grandes" se equivoca. Acá los números salen de aritmética, son
los mismos todos los días, y el copiloto los lee en vez de estimarlos.
