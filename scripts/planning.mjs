#!/usr/bin/env node
// Motor de cálculo del copiloto de planning. Node puro, sin dependencias.
//
// Existe por una sola razón: con cientos de SKUs a la vista, un modelo de lenguaje
// mirando la tabla se equivoca al decir "las 3 desviaciones más grandes".
// Acá los números salen de aritmética, siempre iguales, y el agente los lee.
//
//   node scripts/planning.mjs tracking   datos/tracking.csv
//   node scripts/planning.mjs cobertura  datos/inventario.csv
//   node scripts/planning.mjs fva        datos/fva-historia.csv
//   node scripts/planning.mjs bloques    datos/bloques.csv
//   node scripts/planning.mjs columnas   <archivo.csv>
//
// Salida: JSON por stdout. Errores: mensaje legible por stderr y código 1.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ─────────────────────────────────────────────────────────── lectura de CSV

// Excel en Guatemala exporta con `;` y coma decimal; Excel en inglés con `,` y
// punto decimal. Adivinar mal no da error: da números 1000x mal. Se detecta.
function detectarSeparador(primeraLinea) {
  const fuera = { ',': 0, ';': 0, '\t': 0 };
  let enComillas = false;
  for (const c of primeraLinea) {
    if (c === '"') enComillas = !enComillas;
    else if (!enComillas && c in fuera) fuera[c]++;
  }
  const [mejor] = Object.entries(fuera).sort((a, b) => b[1] - a[1]);
  return mejor[1] > 0 ? mejor[0] : ',';
}

function partirCSV(texto, sep) {
  const filas = [];
  let fila = [], campo = '', enComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (enComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; }
        else enComillas = false;
      } else campo += c;
    } else if (c === '"') enComillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else if (c !== '\r') campo += c;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter(f => f.some(c => c.trim() !== ''));
}

export function leerCSV(ruta) {
  if (!existsSync(ruta)) throw new Error(`No existe el archivo: ${ruta}`);
  let texto = readFileSync(ruta, 'utf8');
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1); // BOM de Excel
  const lineas = texto.split('\n');
  const sep = detectarSeparador(lineas[0] || '');
  const filas = partirCSV(texto, sep);
  if (filas.length < 2) throw new Error(`El archivo ${ruta} no tiene filas de datos.`);
  const cabecera = filas[0].map(c => c.trim());
  return {
    separador: sep,
    columnas: cabecera,
    filas: filas.slice(1).map(f => Object.fromEntries(cabecera.map((c, i) => [c, (f[i] ?? '').trim()]))),
  };
}

// "1.234,56" (es) y "1,234.56" (en) y "(1.234)" (negativo contable) y "12,5%".
// La regla: manda el ÚLTIMO separador que aparece; el otro es de miles.
export function num(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  let s = String(valor).trim();
  if (s === '' || s === '-' || /^(n\/?a|nd|null|#n\/a|#¡n\/a!)$/i.test(s)) return null;
  let negativo = false;
  if (/^\(.*\)$/.test(s)) { negativo = true; s = s.slice(1, -1); }
  const porcentaje = s.includes('%');
  s = s.replace(/[^\d,.\-]/g, '');
  if (s.startsWith('-')) { negativo = true; s = s.slice(1); }
  s = s.replace(/-/g, '');
  const ultimaComa = s.lastIndexOf(','), ultimoPunto = s.lastIndexOf('.');
  if (ultimaComa >= 0 && ultimoPunto >= 0) {
    const [dec, mil] = ultimaComa > ultimoPunto ? [',', '.'] : ['.', ','];
    s = s.split(mil).join('').replace(dec, '.');
  } else if (ultimaComa >= 0) {
    // Una sola coma: decimal salvo que separe grupos exactos de 3 ("1,234").
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.split(',').join('') : s.replace(',', '.');
  } else if (ultimoPunto >= 0) {
    s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.split('.').join('') : s;
  }
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return null;
  return (negativo ? -n : n) / (porcentaje ? 100 : 1);
}

// ───────────────────────────────────────────────────── mapeo de columnas

// Los nombres reales de sus columnas no se adivinan: los escribe /configurar
// en config.json una sola vez. Sin config, se intenta por alias conocidos.
const ALIAS = {
  pais: ['pais', 'país', 'country', 'mercado', 'destino'],
  familia: ['familia', 'family', 'categoria', 'categoría', 'marca', 'linea', 'línea'],
  sku: ['sku', 'material', 'codigo', 'código', 'item', 'producto'],
  venta: ['venta', 'ventas', 'real', 'actual', 'sellout', 'sell out', 'facturado'],
  plan: ['plan', 'forecast', 'pronostico', 'pronóstico', 'presupuesto', 'budget', 'objetivo', 'meta'],
  inventario: ['inventario', 'stock', 'existencia', 'existencias', 'inventory', 'saldo'],
  demanda: ['demanda', 'forecast', 'pronostico', 'pronóstico', 'consumo', 'venta promedio', 'plan'],
  transito: ['transito', 'tránsito', 'in transit', 'en transito', 'en tránsito'],
  area: ['area', 'área', 'responsable', 'owner', 'departamento', 'funcion', 'función'],
  mes: ['mes', 'month', 'periodo', 'período', 'fecha'],
  bloque: ['bloque', 'block', 'building block', 'concepto', 'driver'],
  monto: ['monto', 'ajuste', 'valor', 'cantidad', 'impacto', 'delta'],
  baseline: ['baseline', 'linea base', 'línea base', 'estadistico', 'estadístico', 'base'],
  consenso: ['consenso', 'consensus', 'final', 'aprobado', 'forecast final'],
};

function cargarConfig() {
  const ruta = join(RAIZ, 'config.json');
  if (!existsSync(ruta)) return {};
  try { return JSON.parse(readFileSync(ruta, 'utf8')).columnas ?? {}; }
  catch { throw new Error('config.json existe pero no es JSON válido.'); }
}

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function col(campo, columnas, config = {}, obligatorio = true) {
  const declarada = config[campo];
  if (declarada) {
    const hit = columnas.find(c => norm(c) === norm(declarada));
    if (hit) return hit;
    throw new Error(
      `config.json dice que "${campo}" es la columna "${declarada}", y el archivo no la tiene.\n` +
      `Columnas del archivo: ${columnas.join(' | ')}`);
  }
  for (const a of ALIAS[campo] ?? []) {
    const hit = columnas.find(c => norm(c) === norm(a)) || columnas.find(c => norm(c).includes(norm(a)));
    if (hit) return hit;
  }
  if (!obligatorio) return null;
  throw new Error(
    `No encuentro la columna de "${campo}". Corré la skill /configurar, o agregá a config.json:\n` +
    `  "columnas": { "${campo}": "<nombre exacto de la columna>" }\n` +
    `Columnas del archivo: ${columnas.join(' | ')}`);
}

const r2 = n => (n === null || !Number.isFinite(n) ? null : Math.round(n * 100) / 100);

function agrupar(filas, claveFn) {
  const m = new Map();
  for (const f of filas) {
    const k = claveFn(f) || '(sin dato)';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(f);
  }
  return m;
}

// ─────────────────────────────────────────────────────────────── tracking

// Venta contra plan, agregada por país y por familia, y las desviaciones
// más grandes EN VOLUMEN (no en %: un -80% sobre 3 cajas no es noticia).
export function tracking(datos, config = {}) {
  const { columnas, filas } = datos;
  const cPais = col('pais', columnas, config, false);
  const cFam = col('familia', columnas, config, false);
  const cSku = col('sku', columnas, config, false);
  const cVenta = col('venta', columnas, config);
  const cPlan = col('plan', columnas, config);

  // Una venta o un plan vacíos NO son cero: son dato que falta. Sumarlos como
  // cero metía la fila incompleta a la cabeza de `top_desviaciones` con toda
  // la brecha del plan —el número que la plantilla de /dia manda poner como
  // "la desviación más grande"— y desviaba el cumplimiento del país entero.
  // La comparación venta contra plan solo significa algo donde están los dos:
  // se agrega sobre las filas completas y las incompletas se reportan aparte.
  const completas = [], incompletas = [];
  filas.forEach((f, i) => {
    (num(f[cVenta]) === null || num(f[cPlan]) === null ? incompletas : completas)
      .push({ f, fila: i + 2 });   // +2: la cabecera es la fila 1 del Excel
  });

  const resumen = (etiqueta, cCol) => {
    if (!cCol) return null;
    const out = [];
    for (const [clave, cs] of agrupar(completas, x => x.f[cCol])) {
      const venta = cs.reduce((a, x) => a + num(x.f[cVenta]), 0);
      const plan = cs.reduce((a, x) => a + num(x.f[cPlan]), 0);
      out.push({
        [etiqueta]: clave, venta: r2(venta), plan: r2(plan),
        brecha: r2(venta - plan),
        cumplimiento_pct: plan ? r2((venta / plan) * 100) : null,
        lineas: cs.length,
      });
    }
    return out.sort((a, b) => Math.abs(b.brecha) - Math.abs(a.brecha));
  };

  const totalVenta = completas.reduce((a, x) => a + num(x.f[cVenta]), 0);
  const totalPlan = completas.reduce((a, x) => a + num(x.f[cPlan]), 0);

  const detalle = completas.map(({ f }) => ({
    sku: cSku ? f[cSku] : null,
    pais: cPais ? f[cPais] : null,
    familia: cFam ? f[cFam] : null,
    venta: r2(num(f[cVenta])), plan: r2(num(f[cPlan])),
    brecha: r2(num(f[cVenta]) - num(f[cPlan])),
  })).sort((a, b) => Math.abs(b.brecha) - Math.abs(a.brecha));

  const sinDato = incompletas.length;

  // El cruce país × familia es como se reparten los coordinadores, así que es
  // la unidad en la que se redacta la pregunta ("Honduras, familia Salsa: …").
  // Sin este campo el agente la armaba sumando `top_desviaciones`, que viene
  // cortado en 15: un subconjunto presentado como total, y siempre corto.
  let porPaisFamilia = null;
  if (cPais && cFam) {
    porPaisFamilia = [];
    // Pais y familia salen de la PRIMERA FILA del grupo, no de partir la clave:
    // "Costa Rica" y "El Salvador" llevan espacio adentro, y cualquier separador
    // que se elija puede aparecer dentro de un nombre real.
    for (const [, cs] of agrupar(completas, x => `${x.f[cPais]} || ${x.f[cFam]}`)) {
      const pais = cs[0].f[cPais] || "(sin dato)";
      const familia = cs[0].f[cFam] || "(sin dato)";
      const venta = cs.reduce((a, x) => a + num(x.f[cVenta]), 0);
      const plan = cs.reduce((a, x) => a + num(x.f[cPlan]), 0);
      porPaisFamilia.push({
        pais, familia, venta: r2(venta), plan: r2(plan), brecha: r2(venta - plan),
        cumplimiento_pct: plan ? r2((venta / plan) * 100) : null, lineas: cs.length,
      });
    }
    porPaisFamilia.sort((a, b) => Math.abs(b.brecha) - Math.abs(a.brecha));
  }

  return {
    analisis: 'tracking',
    total: {
      venta: r2(totalVenta), plan: r2(totalPlan), brecha: r2(totalVenta - totalPlan),
      cumplimiento_pct: totalPlan ? r2((totalVenta / totalPlan) * 100) : null,
    },
    por_pais: resumen('pais', cPais),
    por_familia: resumen('familia', cFam),
    por_pais_familia: porPaisFamilia,
    top_desviaciones: detalle.slice(0, 15),
    top_desviaciones_es_parcial: detalle.length > 15,
    calidad: {
      lineas: filas.length,
      lineas_sin_venta_o_plan: sinDato,
      filas_incompletas: incompletas.map(x => x.fila),
      lineas_agregadas: completas.length,
      // El porcentaje va calculado: es el que dispara "la advertencia sube
      // arriba del titular", y un umbral que se evalúa de cabeza a veces no
      // se dispara.
      pct_sin_venta_o_plan: filas.length ? r2((sinDato / filas.length) * 100) : 0,
    },
  };
}

// ────────────────────────────────────────────────────────────── cobertura

// Días de inventario = inventario / demanda diaria. Los umbrales viven en
// config.json porque son política de la empresa, no una constante universal.
export function cobertura(datos, config = {}, umbrales = {}) {
  const { columnas, filas } = datos;
  const min = umbrales.dias_minimos ?? 15;
  const max = umbrales.dias_maximos ?? 60;
  const dias = umbrales.dias_del_periodo ?? 30;

  const cSku = col('sku', columnas, config, false);
  const cPais = col('pais', columnas, config, false);
  const cFam = col('familia', columnas, config, false);
  const cInv = col('inventario', columnas, config);
  const cDem = col('demanda', columnas, config);
  const cTran = col('transito', columnas, config, false);

  const lineas = filas.map((f, i) => {
    const inv = num(f[cInv]);
    // El tránsito vacío SÍ vale cero: la columna dice qué viene en camino, y
    // "no hay nada en camino" es la lectura normal de una celda en blanco.
    // El inventario no: en blanco es dato que falta, y darlo por cero manda
    // el SKU a la lista de quiebre con una orden de producción detrás.
    const tran = cTran ? (num(f[cTran]) ?? 0) : 0;
    const dem = num(f[cDem]);
    const base = {
      fila: i + 2,   // +2: la cabecera es la fila 1 del Excel
      sku: cSku ? f[cSku] : null, pais: cPais ? f[cPais] : null, familia: cFam ? f[cFam] : null,
      inventario: r2(inv), transito: r2(tran), demanda_periodo: r2(dem),
    };
    // Cuatro estados, no dos. Un dato que falta y una demanda de cero son
    // cosas distintas —dato sucio contra SKU muerto— y mezclarlas esconde las
    // dos: la primera hay que ir a buscarla, la segunda hay que descontinuarla.
    if (inv === null || dem === null) {
      return { ...base, dias_cobertura: null, estado: 'dato incompleto',
               falta: inv === null && dem === null ? 'inventario y demanda'
                    : inv === null ? 'inventario' : 'demanda' };
    }
    if (dem === 0) return { ...base, dias_cobertura: null, estado: 'demanda en cero' };
    const cob = (inv + tran) / (dem / dias);
    return {
      ...base, dias_cobertura: r2(cob),
      estado: cob < min ? 'riesgo de quiebre' : cob > max ? 'sobre-inventario' : 'ok',
    };
  });

  const de = e => lineas.filter(l => l.estado === e).sort((a, b) =>
    e === 'riesgo de quiebre' ? a.dias_cobertura - b.dias_cobertura : b.dias_cobertura - a.dias_cobertura);

  // Lo que hoy está en verde pero se mueve hacia el umbral. Es la mitad del
  // valor del digest —avisar antes, no después— y sin este campo había que
  // recorrer hasta 389 filas calculando días a mano, que está prohibido.
  const cerca = lineas
    .filter(l => l.estado === 'ok' &&
      (l.dias_cobertura < min * 1.5 || l.dias_cobertura > max * 0.75))
    .map(l => ({
      ...l,
      hacia: l.dias_cobertura < min * 1.5 ? 'quiebre' : 'sobre-inventario',
      margen_dias: r2(l.dias_cobertura < min * 1.5
        ? l.dias_cobertura - min
        : max - l.dias_cobertura),
    }))
    .sort((a, b) => a.margen_dias - b.margen_dias);

  // Los conteos por país y por familia van sobre TODAS las líneas, no sobre las
  // 25 que se listan: con un catálogo largo, decir "el sobre-inventario está concentrado
  // en Honduras" contando los 25 peores describe el corte, no el dato — y esa
  // frase es justo la que un jefe puede desarmar.
  const agrupado = (cCol) => {
    if (!cCol) return null;
    const pares = lineas.map((l, i) => ({ l, f: filas[i] }));
    const out = [];
    for (const [, ls] of agrupar(pares, x => x.f[cCol])) {
      const cuenta = e => ls.filter(x => x.l.estado === e).length;
      out.push({
        clave: ls[0].f[cCol] || '(sin dato)',
        lineas: ls.length,
        quiebre: cuenta('riesgo de quiebre'),
        sobre_inventario: cuenta('sobre-inventario'),
        ok: cuenta('ok'),
        dato_incompleto: cuenta('dato incompleto'),
        demanda_en_cero: cuenta('demanda en cero'),
      });
    }
    return out.sort((a, b) => (b.quiebre + b.sobre_inventario) - (a.quiebre + a.sobre_inventario));
  };

  const conEstado = e => lineas.filter(l => l.estado === e);
  const incompletas = conEstado('dato incompleto');
  const demandaCero = conEstado('demanda en cero');

  return {
    analisis: 'cobertura',
    umbrales: { dias_minimos: min, dias_maximos: max, dias_del_periodo: dias },
    conteo: {
      total: lineas.length,
      quiebre: de('riesgo de quiebre').length,
      sobre_inventario: de('sobre-inventario').length,
      ok: lineas.filter(l => l.estado === 'ok').length,
      dato_incompleto: incompletas.length,
      demanda_en_cero: demandaCero.length,
      cerca_del_umbral: cerca.length,
    },
    quiebre: de('riesgo de quiebre').slice(0, 25),
    sobre_inventario: de('sobre-inventario').slice(0, 25),
    cerca_del_umbral: cerca.slice(0, 25),
    // Si una lista viene cortada, no se puede contar sobre ella y presentar el
    // resultado como si fuera del universo. Para eso están por_pais y
    // por_familia, que sí miran todas las líneas.
    listas_cortadas: {
      quiebre: de('riesgo de quiebre').length > 25,
      sobre_inventario: de('sobre-inventario').length > 25,
      cerca_del_umbral: cerca.length > 25,
    },
    por_pais: agrupado(cPais),
    por_familia: agrupado(cFam),
    // Las incompletas y las de demanda cero se listan enteras: son pocas por
    // definicion y son las que hay que ir a arreglar al archivo de origen.
    dato_incompleto: incompletas,
    demanda_en_cero: demandaCero,
    calidad: {
      lineas: lineas.length,
      dato_incompleto: incompletas.length,
      filas_incompletas: incompletas.map(l => l.fila),
      demanda_en_cero: demandaCero.length,
      pct_incompletas: lineas.length ? r2((incompletas.length / lineas.length) * 100) : 0,
    },
  };
}

// ──────────────────────────────────────────────────────────────────── FVA

// Forecast Value Added: ¿cada ajuste al baseline mejoró o empeoró el número?
// MAPE se calcula sobre el REAL; las filas con real 0 o vacío se excluyen y
// se reportan aparte (dividir entre cero infla el error hasta el infinito).
export function fva(datos, config = {}) {
  const { columnas, filas } = datos;
  const cBase = col('baseline', columnas, config);
  const cCons = col('consenso', columnas, config);
  const cReal = col('venta', columnas, config);
  const cArea = col('area', columnas, config, false);
  const cFam = col('familia', columnas, config, false);
  const cMes = col('mes', columnas, config, false);

  const usables = [], descartadas = [];
  for (const f of filas) {
    const real = num(f[cReal]), base = num(f[cBase]), cons = num(f[cCons]);
    if (real === null || real === 0 || base === null || cons === null) { descartadas.push(f); continue; }
    usables.push({
      area: cArea ? f[cArea] : null, familia: cFam ? f[cFam] : null, mes: cMes ? f[cMes] : null,
      real, baseline: base, consenso: cons,
      ape_baseline: Math.abs(base - real) / Math.abs(real),
      ape_consenso: Math.abs(cons - real) / Math.abs(real),
      sesgo: (cons - base) / Math.abs(real), // + = el ajuste subió el número
      acerto: Math.abs(cons - real) < Math.abs(base - real),
    });
  }
  if (!usables.length) {
    throw new Error('Ninguna fila tiene baseline, consenso y real utilizables (real distinto de cero).');
  }

  const media = (arr, k) => arr.reduce((a, x) => a + x[k], 0) / arr.length;
  const suma = (arr, fn) => arr.reduce((a, x) => a + fn(x), 0);
  const bloque = arr => {
    const mb = media(arr, 'ape_baseline') * 100, mc = media(arr, 'ape_consenso') * 100;
    // MAPE simple y MAPE ponderado por volumen, los dos. El simple deja que un
    // SKU chico con 300% de error pese igual que la marca insignia; en consumo
    // masivo el indicador oficial suele ser el ponderado. Si el reporte lleva
    // uno y el corporativo mide el otro, los números no cuadran en la reunión
    // y la que queda mal parada es ella.
    const sReal = suma(arr, x => Math.abs(x.real));
    const wb = sReal ? (suma(arr, x => Math.abs(x.baseline - x.real)) / sReal) * 100 : null;
    const wc = sReal ? (suma(arr, x => Math.abs(x.consenso - x.real)) / sReal) * 100 : null;
    // BIAS agregado: suma sobre suma, que es la forma estándar. No es lo mismo
    // que `sesgo_promedio_pct`, que promedia razones línea por línea.
    const bias = sReal ? ((suma(arr, x => x.consenso) - suma(arr, x => x.real)) / sReal) * 100 : null;
    return {
      lineas: arr.length,
      mape_baseline_pct: r2(mb), mape_consenso_pct: r2(mc),
      fva_pp: r2(mb - mc), // positivo = el consenso le ganó al baseline
      wmape_baseline_pct: r2(wb), wmape_consenso_pct: r2(wc),
      wfva_pp: wb === null ? null : r2(wb - wc),
      bias_agregado_pct: r2(bias),
      sesgo_promedio_pct: r2(media(arr, 'sesgo') * 100),
      ajustes_que_mejoraron_pct: r2((arr.filter(x => x.acerto).length / arr.length) * 100),
    };
  };

  const porClave = (k) => {
    const m = agrupar(usables, x => x[k]);
    if (m.size <= 1 && [...m.keys()][0] === '(sin dato)') return null;
    return [...m].map(([clave, arr]) => ({ [k]: clave, ...bloque(arr) }))
                 .sort((a, b) => a.fva_pp - b.fva_pp); // lo peor primero
  };

  return {
    analisis: 'fva',
    global: bloque(usables),
    veredicto: bloque(usables).fva_pp >= 0
      ? 'Los ajustes del consenso mejoraron el pronóstico contra el baseline.'
      : 'Los ajustes del consenso EMPEORARON el pronóstico contra el baseline.',
    por_area: porClave('area'),
    // Un area x un mes. De aca sale el "mismo signo en 3 ciclos" que exige la
    // skill antes de declarar un patron; el promedio de `por_area` no sirve
    // para eso, porque funde los meses.
    por_area_mes: (cArea && cMes) ? (() => {
      const out = [];
      for (const [, arr] of agrupar(usables, x => `${x.area} || ${x.mes}`)) {
        out.push({ area: arr[0].area, mes: arr[0].mes, ...bloque(arr) });
      }
      return out.sort((a, b) => String(a.area + a.mes).localeCompare(String(b.area + b.mes)));
    })() : null,
    por_familia: porClave('familia'),
    por_mes: porClave('mes'),
    calidad: {
      usables: usables.length,
      descartadas: descartadas.length,
      // El porcentaje dispara un cambio de estructura del reporte (10% avisa,
      // 30% invalida las conclusiones por area): un umbral que se evalua de
      // cabeza es un umbral que a veces no se dispara.
      descartadas_pct: r2((descartadas.length / (usables.length + descartadas.length)) * 100),
    },
  };
}

// ──────────────────────────────────────────────────────────── bloques

// Building blocks: cuánto suma cada área, y qué bloques se pisan entre sí
// (misma familia + mismo mes desde dos áreas distintas = candidato a doble
// conteo). No lo decide el script: lo marca para que ella lo pregunte.
export function bloques(datos, config = {}) {
  const { columnas, filas } = datos;
  const cBloque = col('bloque', columnas, config, false);
  const cArea = col('area', columnas, config, false);
  const cFam = col('familia', columnas, config, false);
  const cMes = col('mes', columnas, config, false);
  const cMonto = col('monto', columnas, config);

  const lineas = filas.map((f, i) => ({
    fila: i + 2,
    bloque: cBloque ? f[cBloque] : null,
    area: cArea ? f[cArea] : '(sin área)',
    familia: cFam ? f[cFam] : '(sin familia)',
    mes: cMes ? f[cMes] : '(sin mes)',
    monto: num(f[cMonto]),
  }));

  const sinMonto = lineas.filter(l => l.monto === null);
  const conMonto = lineas.filter(l => l.monto !== null);

  const porArea = [...agrupar(conMonto, l => l.area)].map(([area, arr]) => ({
    area, bloques: arr.length,
    monto_total: r2(arr.reduce((a, l) => a + l.monto, 0)),
    sube: arr.filter(l => l.monto > 0).length,
    baja: arr.filter(l => l.monto < 0).length,
  })).sort((a, b) => Math.abs(b.monto_total) - Math.abs(a.monto_total));

  const solapes = [...agrupar(conMonto, l => `${l.familia} || ${l.mes}`)]
    .filter(([, arr]) => new Set(arr.map(l => l.area)).size > 1)
    .map(([clave, arr]) => ({
      familia: clave.split(' || ')[0], mes: clave.split(' || ')[1],
      areas: [...new Set(arr.map(l => l.area))],
      monto_sumado: r2(arr.reduce((a, l) => a + l.monto, 0)),
      detalle: arr.map(l => ({ fila: l.fila, area: l.area, bloque: l.bloque, monto: r2(l.monto) })),
    }))
    .sort((a, b) => Math.abs(b.monto_sumado) - Math.abs(a.monto_sumado));

  const total = conMonto.reduce((a, l) => a + l.monto, 0);
  const orden = [...conMonto].sort((a, b) => Math.abs(b.monto) - Math.abs(a.monto));
  let acum = 0; const explican80 = [];
  const absTotal = orden.reduce((a, l) => a + Math.abs(l.monto), 0);
  for (const l of orden) {
    explican80.push({ ...l, monto: r2(l.monto) });
    acum += Math.abs(l.monto);
    if (absTotal && acum / absTotal >= 0.8) break;
  }

  const sinSupuesto = (() => {
    const cSup = columnas.find(c => norm(c) === 'supuesto');
    if (!cSup) return null;   // la columna es opcional; sin ella no se afirma nada
    return filas.map((f, i) => (String(f[cSup] ?? '').trim() ? null : i + 2)).filter(Boolean);
  })();

  return {
    analisis: 'bloques',
    total_ajuste: r2(total),
    // El corte del 80% casi nunca cae en 80 exacto: rompe cuando YA lo paso.
    // Sin decir el porcentaje real, el reporte escribe "80%" porque asi se
    // llama el campo, y el numero de verdad es otro.
    movimiento_bruto: r2(absTotal),
    pct_del_corte: absTotal ? r2((acum / absTotal) * 100) : null,
    resto_neto: r2(total - explican80.reduce((a, l) => a + l.monto, 0)),
    resumen: {
      bloques: conMonto.length,
      areas: new Set(conMonto.map(l => l.area)).size,
      suben: conMonto.filter(l => l.monto > 0).length,
      bajan: conMonto.filter(l => l.monto < 0).length,
    },
    por_area: porArea,
    posible_doble_conteo: solapes,
    explican_el_80_pct: explican80,
    calidad: {
      lineas: lineas.length,
      sin_monto: sinMonto.map(l => l.fila),
      // El supuesto es obligatorio por politica, pero el motor no lee su texto:
      // solo cuenta cuales estan vacios, para no cargar prosa al JSON.
      sin_supuesto: sinSupuesto,
    },
  };
}

// ─────────────────────────────────────────────────────────────────── CLI

const ANALISIS = { tracking, cobertura, fva, bloques };

function main(argv) {
  const [comando, archivo] = argv;
  if (!comando || !archivo) {
    console.error('Uso: node scripts/planning.mjs <tracking|cobertura|fva|bloques|columnas> <archivo.csv>');
    process.exit(1);
  }
  const datos = leerCSV(archivo);
  if (comando === 'columnas') {
    return {
      archivo, separador: datos.separador, filas: datos.filas.length,
      columnas: datos.columnas.map(c => {
        const muestra = datos.filas.slice(0, 5).map(f => f[c]).filter(v => v !== '');
        const numericos = datos.filas.slice(0, 50).filter(f => num(f[c]) !== null).length;
        return { columna: c, muestra, parece_numerica: numericos > datos.filas.slice(0, 50).length / 2 };
      }),
    };
  }
  const fn = ANALISIS[comando];
  if (!fn) throw new Error(`Análisis desconocido: ${comando}`);
  const cfgArchivo = existsSync(join(RAIZ, 'config.json'))
    ? JSON.parse(readFileSync(join(RAIZ, 'config.json'), 'utf8')) : {};
  return fn(datos, cargarConfig(), cfgArchivo.umbrales ?? {});
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    console.log(JSON.stringify(main(process.argv.slice(2)), null, 2));
  } catch (e) {
    console.error(`\n✗ ${e.message}\n`);
    process.exit(1);
  }
}
