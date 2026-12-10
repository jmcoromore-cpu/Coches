// Cálculos de la app Coches. Funciones puras, sin dependencias.

// Convierte texto con formato español ("1,489", "42,30 L", "1.234,5") en número.
export function num(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim().replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

// Para kilómetros: solo cifras ("128.540 km" -> 128540).
export function entero(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  const s = String(v).replace(/\D/g, '');
  return s ? parseInt(s, 10) : null;
}

export function ordenar(rs) {
  return [...rs].sort((a, b) => (+a.km_totales - +b.km_totales) || String(a.fecha).localeCompare(String(b.fecha)));
}

// Añade a cada repostaje: km recorridos, consumo (método depósito lleno a depósito lleno),
// coste por km y aviso de consumo alto.
export function enriquecer(rs) {
  const out = [];
  let prev = null;
  let ultLleno = null;
  let litrosAcum = 0;
  const consumos = [];
  for (const r of ordenar(rs)) {
    const litros = +r.litros;
    const total = +r.total;
    const km = +r.km_totales;
    const e = {
      ...r,
      litros,
      total,
      km_totales: km,
      precio_litro: r.precio_litro != null && r.precio_litro !== '' ? +r.precio_litro : (litros ? total / litros : null),
      km_recorridos: prev ? km - prev.km_totales : null,
      consumo: null,
      seg_km: null,
      seg_litros: null,
      media_ref: null,
      desvio: null,
      alerta: false,
      sin_apuntar: false,
    };
    e.coste_km = e.km_recorridos > 0 ? total / e.km_recorridos : null;
    litrosAcum += litros;
    if (r.deposito_lleno !== false) {
      if (ultLleno && km > ultLleno.km_totales) {
        e.seg_km = km - ultLleno.km_totales;
        e.seg_litros = litrosAcum;
        e.consumo = (litrosAcum / e.seg_km) * 100;
        const ref = consumos.slice(-5);
        if (ref.length >= 3) {
          const m = ref.reduce((a, b) => a + b, 0) / ref.length;
          e.media_ref = m;
          e.desvio = e.consumo / m - 1;
          e.alerta = e.desvio > 0.15;
          // Consumo imposiblemente bajo: casi seguro que falta apuntar un repostaje en ese tramo.
          // No se usa para el consumo medio (los km y el gasto sí cuentan).
          if (e.consumo < m * 0.65) {
            e.sin_apuntar = true;
            e.consumo = null;
            e.seg_km = null;
            e.seg_litros = null;
            e.alerta = false;
          }
        }
        if (e.consumo != null) consumos.push(e.consumo);
      }
      ultLleno = e;
      litrosAcum = 0;
    }
    out.push(e);
    prev = e;
  }
  return out;
}

export function resumen(es) {
  let km = 0, gasto = 0, litros = 0, segKm = 0, segLitros = 0;
  for (const e of es) {
    if (e.km_recorridos > 0) km += e.km_recorridos;
    gasto += e.total || 0;
    litros += e.litros || 0;
    if (e.consumo != null) { segKm += e.seg_km; segLitros += e.seg_litros; }
  }
  return {
    n: es.length,
    km,
    gasto,
    litros,
    precioMedio: litros > 0 ? gasto / litros : null,
    consumoMedio: segKm > 0 ? (segLitros / segKm) * 100 : null,
    costeKm: km > 0 ? gasto / km : null,
  };
}

export const mesDe = (e) => String(e.fecha).slice(0, 7);
export const anioDe = (e) => parseInt(String(e.fecha).slice(0, 4), 10);

export function delAnio(es, anio) {
  return anio ? es.filter((e) => anioDe(e) === anio) : es;
}

export function mensual(es, anio) {
  return Array.from({ length: 12 }, (_, i) => {
    const clave = `${anio}-${String(i + 1).padStart(2, '0')}`;
    return { mes: i + 1, clave, ...resumen(es.filter((e) => mesDe(e) === clave)) };
  });
}

export function anios(es) {
  return [...new Set(es.map(anioDe))].filter(Boolean).sort((a, b) => b - a);
}

// Consumo medio de los últimos n tramos con depósito lleno.
export function consumoReciente(es, n = 5) {
  const c = es.filter((e) => e.consumo != null).slice(-n);
  if (!c.length) return null;
  const km = c.reduce((a, e) => a + e.seg_km, 0);
  const l = c.reduce((a, e) => a + e.seg_litros, 0);
  return (l / km) * 100;
}

// Cálculo en vivo de un repostaje que aún no se ha guardado.
export function previsualizar(rs, nuevo) {
  const lista = enriquecer([...rs, { ...nuevo, id: '__nuevo' }]);
  return lista.find((e) => e.id === '__nuevo');
}

// Comprobaciones de coherencia antes de guardar. Devuelve avisos (no bloquean).
export function avisos(rs, nuevo) {
  const out = [];
  const { fecha, km_totales: km, litros, precio_litro: p, total } = nuevo;
  if (km != null && fecha) {
    const antes = rs.filter((r) => r.fecha <= fecha && +r.km_totales >= km);
    const despues = rs.filter((r) => r.fecha > fecha && +r.km_totales <= km);
    if (antes.length) out.push(`Los km (${fmtEntero(km)}) no son mayores que los de un repostaje anterior (${fmtEntero(Math.max(...antes.map((r) => +r.km_totales)))}). Revisa la cifra o la fecha.`);
    if (despues.length) out.push('Hay un repostaje posterior con menos km. Revisa la cifra o la fecha.');
  }
  if (litros && p && total) {
    const calc = litros * p;
    if (Math.abs(calc - total) / total > 0.02) out.push(`Litros × precio da ${fmtEur(calc)} y el total indicado es ${fmtEur(total)}.`);
  }
  if (litros > 150) out.push('Más de 150 litros parece demasiado para un turismo.');
  return out;
}

// ---- Formato (es-ES) ----
const nf = (d) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtNum = (v, d = 1) => (v == null || !Number.isFinite(+v) ? '—' : nf(d).format(+v));
export const fmtEntero = (v) => (v == null || !Number.isFinite(+v) ? '—' : new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(Math.round(+v)));
export const fmtEur = (v, d = 2) => (v == null || !Number.isFinite(+v) ? '—' : `${nf(d).format(+v)} €`);
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function fmtFecha(f, conAnio = false) {
  const [a, m, d] = String(f).split('-').map(Number);
  return `${d} ${MESES_CORTOS[m - 1]}${conAnio ? ` ${a}` : ''}`;
}
export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
