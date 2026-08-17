#!/usr/bin/env node
// Memoria persistente del copiloto.
//
// Lo corre un hook de SessionStart, así que su salida entra en el contexto de
// CADA sesión sin que nadie tenga que acordarse de leer nada. Si esto dependiera
// de que el agente "recuerde" abrir un archivo, la memoria no existiría.
//
//   node scripts/memoria.mjs          -> el bloque de contexto de la sesión
//   node scripts/memoria.mjs --estado -> JSON con qué hay y qué falta
//
// Solo lee. Escribir la memoria es trabajo del agente con Edit/Write.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...t) => join(RAIZ, ...t);

const leer = ruta => (existsSync(ruta) ? readFileSync(ruta, 'utf8').trim() : null);

// Últimas N entradas de un archivo append-only con secciones "## ".
function ultimas(texto, n) {
  if (!texto) return [];
  // Los bloques de código se quitan ANTES de partir: las plantillas explican su
  // formato con un `## ejemplo` dentro de un fence, y contarlo como entrada
  // real hace que el arranque de cada sesión inyecte la plantilla vacía
  // anunciada como una decisión de verdad.
  const limpio = texto.replace(/```[\s\S]*?```/g, '');
  const bloques = limpio.split(/\n(?=## )/).map(b => b.trim()).filter(b => b.startsWith('## '));
  return bloques.slice(-n);
}

// La bitácora es un archivo por día; el nombre es AAAA-MM-DD.md, así que
// ordenar alfabéticamente ordena cronológicamente.
function ultimaBitacora() {
  const dir = p('bitacora');
  if (!existsSync(dir)) return null;
  const dias = readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort();
  if (!dias.length) return null;
  return { fecha: dias.at(-1).replace('.md', ''), texto: leer(join(dir, dias.at(-1))), total: dias.length };
}

// De la bitácora de ayer solo interesan dos secciones: son las que convierten
// el reporte de hoy en seguimiento en vez de una foto suelta.
function seccion(texto, titulo) {
  if (!texto) return null;
  // Dos cosas que se hicieron mal antes y las dos perdían datos sin avisar:
  //
  // 1. Con una expresión de rango: en JS no existe `\Z`, así que `(?=^## |\Z)`
  //    dejaba la ÚLTIMA sección sin cerrar — null justo en "Preguntas
  //    abiertas", que es la que va al final.
  // 2. Partiendo solo por `## ` y devolviendo la PRIMERA coincidencia: un día
  //    normal son /dia + /coberturas + /reunion escribiendo el mismo archivo,
  //    o sea varias entradas de nivel `# ` con las mismas secciones. Devolvía
  //    lo que anotó la primera corrida y se comía el resto, y "Preguntas
  //    abiertas" arrastraba el encabezado `# ` de la entrada siguiente.
  //
  // Se parte por encabezado de nivel 1 Y de nivel 2, y se juntan TODAS.
  const encontradas = [];
  for (const b of texto.split(/\n(?=#{1,2} )/)) {
    const m = b.match(/^## +([^\n]+)\n?([\s\S]*)$/);
    if (m && m[1].trim().toLowerCase() === titulo.trim().toLowerCase()) {
      const cuerpo = m[2].trim();
      if (cuerpo) encontradas.push(cuerpo);
    }
  }
  return encontradas.length ? encontradas.join('\n') : null;
}

const estado = () => {
  const perfil = leer(p('memoria', 'perfil.md'));
  return {
    configurado: Boolean(perfil) && !/^<|PENDIENTE DEL WIZARD/m.test(perfil ?? ''),
    perfil: Boolean(perfil),
    config: existsSync(p('config.json')),
    aprendizajes: ultimas(leer(p('memoria', 'aprendizajes.md')), 999).length,
    decisiones: ultimas(leer(p('memoria', 'decisiones.md')), 999).length,
    dias_bitacora: ultimaBitacora()?.total ?? 0,
  };
};

function bloque() {
  const e = estado();
  const L = [];

  if (!e.configurado) {
    return [
      '═══════════════════════════════════════════════════════════',
      '  COPILOTO DE PLANNING — SIN CONFIGURAR',
      '═══════════════════════════════════════════════════════════',
      '',
      'No hay perfil guardado todavía, así que no sé para quién trabajo',
      'ni cómo se llaman sus columnas.',
      '',
      'ACCION OBLIGATORIA antes de cualquier análisis: corré la skill /inicio.',
      'Es un cuestionario de una sola vez. Sin eso, cualquier número que',
      'produzca va a estar apoyado en supuestos que nadie confirmó.',
      '',
      `  perfil.md: ${e.perfil ? 'existe pero incompleto' : 'no existe'}`,
      `  config.json: ${e.config ? 'ok' : 'no existe'}`,
      '═══════════════════════════════════════════════════════════',
    ].join('\n');
  }

  L.push('═══════════════════════════════════════════════════════════');
  L.push('  MEMORIA DEL COPILOTO DE PLANNING');
  L.push('═══════════════════════════════════════════════════════════');
  L.push('');
  L.push('── PERFIL ──────────────────────────────────────────────────');
  L.push(leer(p('memoria', 'perfil.md')));

  const ap = ultimas(leer(p('memoria', 'aprendizajes.md')), 12);
  if (ap.length) {
    L.push('');
    L.push(`── APRENDIZAJES (los ${ap.length} más recientes de ${e.aprendizajes}) ──`);
    L.push(ap.join('\n\n'));
  }

  const dec = ultimas(leer(p('memoria', 'decisiones.md')), 6);
  if (dec.length) {
    L.push('');
    L.push(`── DECISIONES RECIENTES (${dec.length} de ${e.decisiones}) ──`);
    L.push(dec.join('\n\n'));
    L.push('');
    L.push('Para buscar una decisión vieja, leé memoria/decisiones.md completo.');
  }

  const bit = ultimaBitacora();
  if (bit) {
    L.push('');
    L.push(`── ULTIMA SESION: ${bit.fecha} (${bit.total} días en bitácora) ──`);
    const vigilar = seccion(bit.texto, 'Vigilar');
    const preguntas = seccion(bit.texto, 'Preguntas abiertas');
    if (vigilar) { L.push('Quedó dicho que había que vigilar:'); L.push(vigilar); }
    if (preguntas) { L.push('Preguntas que quedaron abiertas:'); L.push(preguntas); }
    if (!vigilar && !preguntas) L.push('(sin pendientes anotados)');
    L.push('');
    L.push(`Comparar contra esto antes de reportar nada. La bitácora entera: bitacora/${bit.fecha}.md`);
  } else {
    L.push('');
    L.push('── Sin bitácora todavía: hoy arranca la serie. ──');
  }

  L.push('═══════════════════════════════════════════════════════════');
  return L.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    console.log(process.argv.includes('--estado') ? JSON.stringify(estado(), null, 2) : bloque());
  } catch (e) {
    // Un hook que revienta no puede tumbar la sesión: se avisa y se sigue.
    console.log(`(No se pudo cargar la memoria del copiloto: ${e.message})`);
  }
}

export { estado, bloque, ultimaBitacora, seccion, ultimas };
