#!/usr/bin/env node
// Autocomprobación del motor. Se corre con:  node scripts/prueba.mjs
// Si esto pasa, los números del copiloto son confiables. Si falla, NO usar
// las salidas hasta arreglarlo.

import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { leerCSV, num, tracking, cobertura, fva, bloques } from './planning.mjs';
import { estado, seccion, ultimas } from './memoria.mjs';

let n = 0;
const ok = (cond, msg) => { n++; assert.ok(cond, msg); };
const igual = (a, b, msg) => { n++; assert.deepEqual(a, b, `${msg} — esperaba ${b}, llegó ${a}`); };

const dir = mkdtempSync(join(tmpdir(), 'planning-'));
const csv = (nombre, texto) => { const p = join(dir, nombre); writeFileSync(p, texto, 'utf8'); return p; };

try {

// ── num(): el formato de número es el bug silencioso más caro de todos ─────
igual(num('1.234,56'), 1234.56, 'formato español');
igual(num('1,234.56'), 1234.56, 'formato inglés');
igual(num('1.234.567,89'), 1234567.89, 'español con dos separadores de miles');
igual(num('1,5'), 1.5, 'coma decimal sin miles');
igual(num('1.5'), 1.5, 'punto decimal sin miles');
igual(num('1,234'), 1234, 'grupo exacto de 3 tras coma = miles');
igual(num('1.234'), 1234, 'grupo exacto de 3 tras punto = miles');
igual(num('12,45'), 12.45, 'dos decimales con coma');
igual(num('(500)'), -500, 'negativo contable entre paréntesis');
igual(num('-1.234,5'), -1234.5, 'negativo con signo');
igual(num('12,5%'), 0.125, 'porcentaje');
igual(num('Q 1,500.00'), 1500, 'con símbolo de moneda');
igual(num(''), null, 'vacío es null, no cero');
igual(num('n/a'), null, 'n/a es null');
igual(num('#N/A'), null, '#N/A de Excel es null');
igual(num('-'), null, 'guion suelto es null');
igual(num(0), 0, 'el cero numérico se conserva');
ok(num('') !== 0, 'vacío NUNCA puede colapsar a cero: inventaría inventario en cero');

// ── lectura de CSV: separador, BOM, comillas ──────────────────────────────
const p1 = csv('sep.csv', '﻿Pais;Familia;Venta;Plan\nGuatemala;Frijol;1.000,50;900\n');
const d1 = leerCSV(p1);
igual(d1.separador, ';', 'detecta el punto y coma de Excel en español');
igual(d1.columnas[0], 'Pais', 'el BOM no se pega al primer nombre de columna');
igual(num(d1.filas[0].Venta), 1000.5, 'el valor se lee con coma decimal');

const p2 = csv('comillas.csv', 'Pais,Familia,Venta,Plan\n"Costa Rica, sur",Frijol,"1,200",1000\n');
const d2 = leerCSV(p2);
igual(d2.filas[0].Pais, 'Costa Rica, sur', 'la coma dentro de comillas no parte el campo');
igual(num(d2.filas[0].Venta), 1200, 'número entrecomillado');

// ── tracking ──────────────────────────────────────────────────────────────
const pT = csv('tracking.csv', [
  'Pais,Familia,SKU,Venta,Plan',
  'Guatemala,Frijol,S1,100,80',
  'Guatemala,Salsa,S2,50,90',
  'Honduras,Frijol,S3,200,200',
  'Honduras,Salsa,S4,10,10',
].join('\n'));
const t = tracking(leerCSV(pT));
igual(t.total.venta, 360, 'venta total');
igual(t.total.plan, 380, 'plan total');
igual(t.total.brecha, -20, 'brecha total');
igual(t.por_pais.length, 2, 'dos países');
igual(t.por_pais[0].pais, 'Guatemala', 'ordena por brecha absoluta, Guatemala pesa más');
igual(t.por_pais.find(x => x.pais === 'Honduras').brecha, 0, 'Honduras cumple exacto');
igual(t.top_desviaciones[0].sku, 'S2', 'la peor desviación es S2 (-40)');
igual(t.top_desviaciones[0].brecha, -40, 'magnitud de la peor desviación');
ok(Math.abs(t.top_desviaciones[1].brecha) <= 40, 'las desviaciones vienen ordenadas de mayor a menor');
igual(t.por_familia.find(x => x.familia === 'Frijol').venta, 300, 'agregado por familia');

// El bug clásico: ordenar por % en vez de por volumen. Un -50% sobre 2 cajas
// no puede desplazar a un -40 sobre 90.
const pPct = csv('pct.csv', ['Pais,SKU,Venta,Plan', 'GT,Chico,1,2', 'GT,Grande,50,90'].join('\n'));
igual(tracking(leerCSV(pPct)).top_desviaciones[0].sku, 'Grande', 'ordena por volumen, no por porcentaje');

// ── cobertura ─────────────────────────────────────────────────────────────
const pC = csv('cob.csv', [
  'Pais,SKU,Inventario,Demanda,Transito',
  'GT,A,300,300,0',    // 30 días → ok
  'GT,B,50,300,0',     // 5 días  → quiebre
  'GT,C,900,300,0',    // 90 días → sobre-inventario
  'GT,D,50,300,250',   // 30 días contando tránsito → ok
  'GT,E,100,0,0',      // demanda en cero → SKU muerto, no quiebre
].join('\n'));
const c = cobertura(leerCSV(pC), {}, { dias_minimos: 15, dias_maximos: 60, dias_del_periodo: 30 });
igual(c.conteo.quiebre, 1, 'un solo quiebre');
igual(c.conteo.sobre_inventario, 1, 'un solo sobre-inventario');
igual(c.conteo.demanda_en_cero, 1, 'una línea con demanda en cero no se cuenta como quiebre');
igual(c.quiebre[0].sku, 'B', 'el quiebre es B');
igual(c.quiebre[0].dias_cobertura, 5, 'días de cobertura de B');
const lineaD = [...c.quiebre, ...c.sobre_inventario].find(l => l.sku === 'D');
ok(!lineaD, 'el tránsito salva a D: no aparece como quiebre ni como sobre-inventario');

// ── FVA ───────────────────────────────────────────────────────────────────
// Ventas infla siempre (+) y empeora; Mercadeo ajusta poco y mejora.
const pF = csv('fva.csv', [
  'Area,Familia,Mes,Baseline,Consenso,Venta',
  'Ventas,Frijol,2026-05,100,150,100',   // baseline perfecto, consenso +50%
  'Ventas,Frijol,2026-06,100,140,100',
  'Mercadeo,Salsa,2026-05,100,105,105',  // consenso perfecto, baseline -5%
  'Mercadeo,Salsa,2026-06,100,110,110',
].join('\n'));
const v = fva(leerCSV(pF));
igual(v.global.mape_baseline_pct, r(((0 + 0 + 5 / 105 + 10 / 110) / 4) * 100), 'MAPE del baseline');
igual(v.global.mape_consenso_pct, r(((50 / 100 + 40 / 100 + 0 + 0) / 4) * 100), 'MAPE del consenso');
ok(v.global.fva_pp < 0, 'FVA negativo: en conjunto los ajustes empeoraron');
ok(v.veredicto.includes('EMPEORARON'), 'el veredicto lo dice en palabras');
const ventas = v.por_area.find(a => a.area === 'Ventas');
const mercadeo = v.por_area.find(a => a.area === 'Mercadeo');
ok(ventas.fva_pp < 0, 'Ventas destruye valor');
ok(mercadeo.fva_pp > 0, 'Mercadeo agrega valor');
ok(ventas.sesgo_promedio_pct > 0, 'el sesgo de Ventas es positivo (sobreestima)');
igual(ventas.ajustes_que_mejoraron_pct, 0, 'ningún ajuste de Ventas mejoró');
igual(mercadeo.ajustes_que_mejoraron_pct, 100, 'todos los de Mercadeo mejoraron');
igual(v.por_area[0].area, 'Ventas', 'el peor área sale primero');

// Real = 0 rompe el MAPE (división entre cero): se descarta, no se infla.
const pF0 = csv('fva0.csv', [
  'Area,Baseline,Consenso,Venta',
  'Ventas,100,150,100',
  'Ventas,100,150,0',
].join('\n'));
const v0 = fva(leerCSV(pF0));
igual(v0.calidad.usables, 1, 'la fila con real 0 se descarta');
igual(v0.calidad.descartadas, 1, 'y se reporta cuántas se descartaron');
ok(Number.isFinite(v0.global.mape_consenso_pct), 'el MAPE no se va a infinito');

// ── bloques ───────────────────────────────────────────────────────────────
const pB = csv('bloques.csv', [
  'Bloque,Area,Familia,Mes,Monto',
  'Promo 2x1,Ventas,Frijol,2026-06,5000',
  'Activacion tienda,Mercadeo,Frijol,2026-06,3000',   // pisa con el anterior
  'Lanzamiento,Mercadeo,Salsa,2026-06,1000',
  'Ajuste climatico,Ventas,Salsa,2026-07,-200',
].join('\n'));
const b = bloques(leerCSV(pB));
igual(b.total_ajuste, 8800, 'suma de todos los bloques');
igual(b.posible_doble_conteo.length, 1, 'un solo cruce familia+mes con dos áreas');
igual(b.posible_doble_conteo[0].familia, 'Frijol', 'el cruce es en Frijol');
igual(b.posible_doble_conteo[0].monto_sumado, 8000, 'monto del cruce');
igual(b.posible_doble_conteo[0].areas.length, 2, 'dos áreas distintas en el cruce');
igual(b.por_area[0].area, 'Ventas', 'el área que más mueve va primero');
ok(b.explican_el_80_pct.length < 4, 'el 80% se explica con menos bloques que el total');
igual(b.explican_el_80_pct[0].monto, 5000, 'el bloque más grande abre la lista');

// Un bloque sin monto no se cuenta como cero: se reporta como fila incompleta.
const pB2 = csv('bloques2.csv', ['Bloque,Area,Familia,Mes,Monto', 'X,Ventas,Frijol,2026-06,'].join('\n'));
const b2 = bloques(leerCSV(pB2));
igual(b2.calidad.sin_monto.length, 1, 'la fila sin monto se marca');
igual(b2.calidad.sin_monto[0], 2, 'y dice el número de fila del Excel');

// ── memoria: si esto se rompe, el copiloto pierde el hilo en silencio ─────
const bitAyer = `# 2026-08-16 · digest

## Lo que vi
- Salsa Honduras -40 mil cajas

## Lo que cambió desde ayer
- nada

## Vigilar
- SKU-114 llega a 15 días el jueves

## Preguntas abiertas
- ¿el quiebre de SKU-114 es de planta? → Mynor
`;
igual(seccion(bitAyer, 'Vigilar'), '- SKU-114 llega a 15 días el jueves', 'extrae la sección Vigilar');
ok(seccion(bitAyer, 'Preguntas abiertas').includes('Mynor'), 'extrae Preguntas abiertas');
igual(seccion(bitAyer, 'Vigilar').includes('Preguntas'), false, 'una sección no se come la siguiente');
igual(seccion(bitAyer, 'No existe'), null, 'sección ausente devuelve null, no cadena vacía');
igual(seccion(null, 'Vigilar'), null, 'sin bitácora no revienta');

// Un día normal son /dia + /coberturas + /reunion: TRES entradas de nivel 1 en
// el mismo archivo. Devolver solo la primera pierde lo que anotaron las otras
// dos, y sin cortar también por `# ` la última sección arrastra el encabezado
// de la entrada siguiente. Las dos cosas pasaron y no daban ningún error.
const bitVarias = [
  '# 2026-08-16 · digest', '', '## Vigilar', '- A llega a 15 días el jueves', '',
  '## Preguntas abiertas', '- ¿el quiebre de A es de planta? → Mynor', '',
  '# 2026-08-16 · coberturas', '', '## Vigilar', '- B sube a 70 días', '',
  '## Preguntas abiertas', '- ¿se frena la corrida de B? → David', '',
].join('\n');
const vig = seccion(bitVarias, 'Vigilar');
ok(vig.includes('A llega a 15') && vig.includes('B sube a 70'),
   'junta el Vigilar de TODAS las entradas del día, no solo la primera');
const preg = seccion(bitVarias, 'Preguntas abiertas');
ok(preg.includes('Mynor') && preg.includes('David'), 'junta las preguntas de todas las entradas');
igual(preg.includes('#'), false, 'no arrastra el encabezado de la entrada siguiente');

const ledger = '# Decisiones\n\n## 2026-08-01 · A\ntexto\n\n## 2026-08-05 · B\ntexto\n\n## 2026-08-09 · C\ntexto\n';
igual(ultimas(ledger, 2).length, 2, 'trae las últimas N entradas');
ok(ultimas(ledger, 2)[1].startsWith('## 2026-08-09'), 'la última es la más reciente');
igual(ultimas(ledger, 99).length, 3, 'pedir de más devuelve todas, no falla');
igual(ultimas('# Solo encabezado\n', 5).length, 0, 'un archivo sin entradas devuelve lista vacía');

const e = estado();
ok(typeof e.configurado === 'boolean', 'estado() dice si está configurado');
ok('dias_bitacora' in e && 'aprendizajes' in e, 'estado() reporta el inventario de memoria');

// ── errores legibles, no stack traces ─────────────────────────────────────
const pMal = csv('mal.csv', 'Uno,Dos\n1,2\n');
try { tracking(leerCSV(pMal)); ok(false, 'debía fallar sin columna de venta'); }
catch (e) { ok(/venta/.test(e.message) && /configurar/.test(e.message), 'el error dice qué falta y cómo arreglarlo'); }


// ── vacío no es cero: los tres bugs que un auditor encontró y no daban error ─

// (1) tracking: una venta vacía entraba como 0, se llevaba toda la brecha del
// plan y encabezaba "las 3 desviaciones más grandes" — el número que la
// plantilla de /dia manda decir primero.
const pVacio = csv('vacio.csv', [
  'Pais,SKU,Venta,Plan',
  'GT,SIN-VENTA,,9000',
  'GT,REAL,8000,8500',
].join('\n'));
const tv = tracking(leerCSV(pVacio));
igual(tv.top_desviaciones.length, 1, 'la fila sin venta no entra a top_desviaciones');
igual(tv.top_desviaciones[0].sku, 'REAL', 'la desviación que se reporta es la de la fila completa');
igual(tv.total.cumplimiento_pct, 94.12, 'el cumplimiento sale de las filas completas, no diluido por la vacía');
igual(tv.por_pais[0].lineas, 1, 'el agregado por país cuenta solo las completas');
igual(tv.calidad.filas_incompletas, [2], 'la fila incompleta se reporta con su número de fila del Excel');
igual(tv.calidad.lineas_agregadas, 1, 'y se dice sobre cuántas líneas se agregó');

// (2) cobertura: un inventario vacío salía con 0 días y estado "riesgo de
// quiebre", o sea una orden de producción detrás de una celda en blanco.
const pInv = csv('inv.csv', [
  'Pais,SKU,Inventario,Demanda,Transito',
  'GT,SIN-INV,,3000,0',
  'GT,MUERTO,400,0,0',
  'GT,QUIEBRE,50,3000,0',
  'GT,SANO,3000,3000,0',
].join('\n'));
const cv = cobertura(leerCSV(pInv), {}, { dias_minimos: 15, dias_maximos: 60, dias_del_periodo: 30 });
igual(cv.conteo.quiebre, 1, 'solo la fila con inventario real y bajo es quiebre');
igual(cv.quiebre[0].sku, 'QUIEBRE', 'y es la que corresponde');
igual(cv.dato_incompleto.length, 1, 'la fila sin inventario va a dato incompleto');
igual(cv.dato_incompleto[0].falta, 'inventario', 'y dice qué le falta');
igual(cv.dato_incompleto[0].fila, 2, 'con su número de fila del Excel');
ok(!cv.quiebre.some(q => q.sku === 'SIN-INV'), 'un inventario vacío NUNCA es una alerta de quiebre');

// (3) demanda 0 (SKU muerto) y demanda vacía (dato sucio) son cosas distintas:
// una se descontinúa, la otra se va a buscar. Mezclarlas esconde las dos.
igual(cv.conteo.demanda_en_cero, 1, 'la demanda en cero se cuenta aparte');
igual(cv.demanda_en_cero[0].sku, 'MUERTO', 'y se lista con nombre, no como un número suelto');

// "Se está acercando": lo que hoy está verde pero se mueve al umbral. Sin este
// campo la sección proactiva del digest había que calcularla a mano.
const pCerca = csv('cerca.csv', [
  'Pais,SKU,Inventario,Demanda,Transito',
  'GT,CASI-QUIEBRE,2000,3000,0',
  'GT,CASI-SOBRE,5000,3000,0',
  'GT,SANO,3000,3000,0',
].join('\n'));
const cc = cobertura(leerCSV(pCerca), {}, { dias_minimos: 15, dias_maximos: 60, dias_del_periodo: 30 });
igual(cc.conteo.cerca_del_umbral, 2, 'dos líneas verdes pero cerca del umbral');
igual(cc.cerca_del_umbral[0].sku, 'CASI-QUIEBRE', 'primero la de menos margen');
igual(cc.cerca_del_umbral[0].hacia, 'quiebre', 'dice hacia qué lado se mueve');
igual(cc.cerca_del_umbral[0].margen_dias, 5, 'y cuántos días de margen le quedan');
igual(cc.cerca_del_umbral.find(x => x.sku === 'CASI-SOBRE').hacia, 'sobre-inventario', 'y el otro lado también');

// La concentración se cuenta sobre TODAS las líneas, no sobre las 25 listadas:
// "el sobre-inventario está concentrado en Honduras" contando los 25 peores
// describe el corte, no el dato.
ok(cc.por_pais && cc.por_pais[0].lineas === 3, 'por_pais agrega sobre todas las líneas');
igual(cc.listas_cortadas.quiebre, false, 'dice si la lista vino cortada');

// FVA: el cruce área × mes es lo único que permite afirmar "mismo signo en 3
// ciclos", que es la barra que la skill pone antes de señalar a un área.
const pCiclos = csv('ciclos.csv', [
  'Area,Familia,Mes,Baseline,Consenso,Venta',
  'Ventas,Frijol,2026-05,100,120,100',
  'Ventas,Frijol,2026-06,100,125,100',
  'Ventas,Frijol,2026-07,100,130,100',
].join('\n'));
const vc = fva(leerCSV(pCiclos));
igual(vc.por_area_mes.length, 3, 'un renglón por área y por mes');
ok(vc.por_area_mes.every(x => x.sesgo_promedio_pct > 0), 'los 3 ciclos con el mismo signo: eso es un patrón');
ok(vc.por_area_mes[0].mes < vc.por_area_mes[2].mes, 'vienen ordenados por mes');
ok(Number.isFinite(vc.global.wmape_baseline_pct), 'el MAPE ponderado se calcula');
ok(Number.isFinite(vc.global.bias_agregado_pct), 'y el BIAS agregado también');
igual(vc.calidad.descartadas_pct, 0, 'el % de descartadas va calculado, no a ojo');

// bloques: el corte del "80%" casi nunca cae en 80 exacto — rompe cuando ya lo
// pasó. Sin decir el porcentaje real, el reporte escribe 80 porque así se
// llama el campo.
const bb = bloques(leerCSV(pB));
ok(bb.movimiento_bruto >= Math.abs(bb.total_ajuste), 'el movimiento bruto suma los valores absolutos');
ok(bb.pct_del_corte >= 80, 'el corte informa el % real alcanzado, no un 80 nominal');
igual(bb.resumen.areas, 2, 'el resumen cuenta las áreas');
igual(bb.resumen.suben + bb.resumen.bajan, bb.resumen.bloques, 'suben + bajan = todos los bloques con monto');

// memoria: un "## " dentro de un bloque de código es un EJEMPLO de formato, no
// una entrada. Contarlo hacía que el arranque inyectara la plantilla vacía en
// cada sesión, anunciada como una decisión de verdad.
const conFence = [
  '# Decisiones', '', 'Formato:', '', '\u0060\u0060\u0060markdown',
  '## AAAA-MM-DD · <qué se decidió>', '- **Decisión:** <qué>', '\u0060\u0060\u0060', '',
].join('\n');
igual(ultimas(conFence, 9).length, 0, 'un encabezado dentro de un fence no cuenta como entrada');
igual(ultimas(conFence + '\n## 2026-08-17 · real\ntexto\n', 9).length, 1,
      'y una entrada de verdad después del fence sí cuenta');

// ── nada de voseo: registro neutro impersonal en todo el proyecto ─────────
// Solo formas ACENTUADAS o inequívocas: sin tilde, "marca", "llena", "para" y
// "pone" son palabras normales y el filtro marcaría medio diccionario.
const VOSEO = [
  'corré', 'leé', 'escribí', 'mirá', 'anotá', 'preguntá', 'pedí', 'poné', 'dejá', 'hacé',
  'armá', 'usá', 'cerrá', 'marcá', 'guardá', 'verificá', 'revisá', 'mostrá', 'decí',
  'contá', 'agregá', 'listá', 'buscá', 'avisá', 'aclará', 'tratá', 'separá', 'convertí',
  'llená', 'empezá', 'arrancá', 'seguí', 'sacá', 'traé', 'cruzá', 'compará', 'ordená',
  'elegí', 'aplicá', 'indicá', 'repetí', 'completá', 'corregí', 'actualizá', 'ejecutá',
  'parás', 'quedate', 'fijate', 'acordate', 'ponete', 'poneté', 'tenés', 'podés', 'querés',
  'sabés', 'hacés', 'ponés', 'escribís', 'necesitás', 'trabajás', 'manejás', 'usás', 'vos',
  'decile', 'preguntale', 'mostrale', 'avisale', 'contale', 'pedile', 'dale',
  'guardalo', 'anotalo', 'marcalo', 'hacelo', 'ponelo', 'usalo', 'pedilo', 'dejalo',
  'escribinos', 'dejanos', 'contanos', 'avisanos',
  // Tuteo. CLAUDE.md prohíbe el voseo Y el tuteo, y el guardián solo miraba el
  // primero: "Tú tienes que revisar el archivo" pasaba en verde.
  'tú', 'tu', 'tus', 'ti', 'contigo', 'tuyo', 'tuya', 'tuyos', 'tuyas',
  'tienes', 'puedes', 'quieres', 'sabes', 'debes', 'necesitas', 'trabajas',
  'manejas', 'usas', 'escribes', 'haces', 'pones', 'tomas', 'eliges',
  'haz', 'dile', 'dime', 'cuéntame', 'avísame', 'escríbeme',
];
// `\b` NO sirve: en JS solo cuenta [A-Za-z0-9_], así que la tilde rompe el límite
// de palabra y /\belegí\b/ no casa nunca — el guardián pasaría en verde con el
// voseo delante. Va con propiedades Unicode.
const RE_VOSEO = new RegExp(`(?<!\\p{L})(${VOSEO.join('|')})(?!\\p{L})`, 'giu');

const RAIZ_PROY = new URL('..', import.meta.url).pathname;
const docs = [
  'CLAUDE.md', 'LEEME.md', 'datos/EJEMPLOS.md',
  'memoria/perfil.EJEMPLO.md', 'memoria/aprendizajes.EJEMPLO.md', 'memoria/decisiones.EJEMPLO.md',
  ...['inicio', 'configurar', 'dia', 'coberturas', 'bloques', 'fva', 'caso', 'reunion']
    .map(s => `.claude/skills/${s}/SKILL.md`),
];
const conVoseo = [];
for (const d of docs) {
  const ruta = join(RAIZ_PROY, d);
  if (!existsSync(ruta)) { conVoseo.push(`${d}: NO EXISTE`); continue; }
  readFileSync(ruta, 'utf8').split('\n').forEach((linea, i) => {
    for (const m of linea.matchAll(RE_VOSEO)) conVoseo.push(`${d}:${i + 1} "${m[1]}"`);
  });
}
igual(conVoseo, [], `voseo encontrado (${conVoseo.length}):\n  ${conVoseo.slice(0, 40).join('\n  ')}\n`);

// El guardián probado en las dos direcciones: si no caza esto, no caza nada.
ok(RE_VOSEO.test('Corré el motor y anotá el resultado'), 'el guardián caza voseo con tilde');
ok(new RegExp(RE_VOSEO.source, 'giu').test('Fijate en el dato'), 'caza enclíticos sin tilde');
igual(new RegExp(RE_VOSEO.source, 'giu').test('La marca llena para el mes'), false,
      'no marca palabras normales sin tilde');
ok(new RegExp(RE_VOSEO.source, 'giu').test('Tú tienes que revisar tu archivo'), 'caza tuteo');
igual(new RegExp(RE_VOSEO.source, 'giu').test('El motor corre y la skill pregunta al agrupar'), false,
      'no confunde tercera persona con imperativo de tuteo');

function r(x) { return Math.round(x * 100) / 100; }

console.log(`\n✓ ${n} comprobaciones, todas bien.\n`);

} finally {
  rmSync(dir, { recursive: true, force: true });
}
