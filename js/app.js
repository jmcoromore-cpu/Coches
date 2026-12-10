import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import * as C from './calculos.js';

// ------------------------------------------------------------------
// Estado
// ------------------------------------------------------------------
const st = {
  session: null,
  miembros: [],
  vehiculos: [],
  repostajes: [],
  vista: leer('coches.vista') || 'garaje',
  vehiculoId: leer('coches.vehiculo'),
  anioHist: null,
  anioEst: new Date().getFullYear(),
  form: nuevoForm(),
  graficas: [],
  arrancado: false,
};

function nuevoForm(editando = null) {
  return { editando, fotos: { surtidor: null, cuadro: null } };
}
function leer(k) { try { return localStorage.getItem(k); } catch { return null; } }
function guardarLocal(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } }

const raiz = document.getElementById('raiz');
const dialogo = document.getElementById('dialogo');
const configurado = !SUPABASE_URL.includes('TU-PROYECTO') && !SUPABASE_KEY.includes('PEGA_AQUI');
const sb = configurado ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// ------------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const RUTAS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  coche: 'M5 17h14v-5l-2-5H7l-2 5zM5 12h14M8 17a2 2 0 1 1-4 0M20 17a2 2 0 1 1-4 0',
  surtidor: 'M4 20V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M3 20h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 8h4',
  lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  graf: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  casa: 'M3 11l9-7 9 7M5 10v10h14V10',
  mas: 'M12 5v14M5 12h14',
  lapiz: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  gente: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6',
  salir: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3',
  camara: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  cuadro: 'M12 20a8 8 0 1 1 8-8M12 12l4-3M4 20h16',
  descarga: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  papelera: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  x: 'M6 6l12 12M18 6L6 18',
};
const ico = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${RUTAS[n]}"/></svg>`;

const COLORES = ['#D7263D', '#2563EB', '#16A34A', '#F59E0B', '#7C3AED', '#0D9488', '#6B7280', '#16181B'];

function aviso(msg, error = false) {
  const a = $('#aviso');
  a.textContent = msg;
  a.classList.toggle('error', error);
  a.classList.add('visible');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => a.classList.remove('visible'), error ? 5000 : 2600);
}

function nombreDe(email) {
  if (!email) return '';
  const m = st.miembros.find((x) => x.email.toLowerCase() === String(email).toLowerCase());
  return m?.nombre || String(email).split('@')[0];
}

const vehiculo = () => st.vehiculos.find((v) => v.id === st.vehiculoId);
const repsDe = (vid) => st.repostajes.filter((r) => r.vehiculo_id === vid);
const enr = (vid) => C.enriquecer(repsDe(vid));

function limpiarGraficas() {
  st.graficas.forEach((g) => g.destroy());
  st.graficas = [];
}

// ------------------------------------------------------------------
// Arranque y sesión
// ------------------------------------------------------------------
async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!configurado) return pintarSinConfigurar();

  sb.auth.onAuthStateChange((evento, session) => {
    const cambio = (session?.user?.id || null) !== (st.session?.user?.id || null);
    st.session = session;
    if (cambio || !st.arrancado) setTimeout(arrancar, 0);
  });
  const { data } = await sb.auth.getSession();
  st.session = data.session;
  arrancar();

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && st.session && st.arrancado && st.vista !== 'repostar') {
      await cargarDatos();
      pintarApp();
    }
  });
}

let arrancando = false;
async function arrancar() {
  if (arrancando) return;
  arrancando = true;
  try {
    if (!st.session) { st.arrancado = false; return pintarLogin(); }
    const { data: ok, error } = await sb.rpc('es_miembro');
    if (error) throw error;
    if (!ok) { st.arrancado = false; return pintarNoAutorizado(); }
    await cargarDatos();
    st.arrancado = true;
    pintarApp();
  } catch (e) {
    console.error(e);
    raiz.innerHTML = `<div class="login"><div class="login-caja"><h1>Algo ha fallado</h1><p class="apagado">No se ha podido conectar con la base de datos. Revisa la conexión y que el archivo <code>js/config.js</code> tenga bien la URL y la clave.</p><p class="peq apagado">${esc(e.message || e)}</p><button class="btn btn-primario" onclick="location.reload()">Reintentar</button></div></div>`;
  } finally {
    arrancando = false;
  }
}

async function todos(tabla, orden) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from(tabla).select('*').order(orden).range(desde, desde + 999);
    if (error) throw error;
    filas.push(...data);
    if (data.length < 1000) break;
  }
  return filas;
}

async function cargarDatos() {
  const [vehiculos, repostajes, miembros] = await Promise.all([
    todos('vehiculos', 'creado'),
    todos('repostajes', 'fecha'),
    todos('miembros', 'creado'),
  ]);
  st.vehiculos = vehiculos;
  st.repostajes = repostajes;
  st.miembros = miembros;
  if (st.vehiculoId && !vehiculo()) st.vehiculoId = null;
  if (!st.vehiculoId && st.vista !== 'garaje') st.vista = 'garaje';
}

// ------------------------------------------------------------------
// Pantallas sin sesión
// ------------------------------------------------------------------
function pintarSinConfigurar() {
  raiz.innerHTML = `<div class="login"><div class="login-caja">
    <img src="icons/icon-192.png" alt="">
    <h1>Falta un paso</h1>
    <p class="apagado">La app aún no está conectada a la base de datos. Abre el archivo <code>js/config.js</code> en GitHub y pega la URL y la clave <em>publishable</em> de tu proyecto de Supabase (sigue la guía del README).</p>
  </div></div>`;
}

function pintarLogin(paso = 'email', email = '') {
  raiz.innerHTML = `<div class="login"><form class="login-caja" id="f-login" novalidate>
    <img src="icons/icon-192.png" alt="">
    <h1>Coches</h1>
    ${paso === 'email' ? `
      <p class="apagado">Entra con tu email. Te mandaremos un código (y un enlace) para acceder, sin contraseña.</p>
      <label class="campo">Email<input type="email" name="email" autocomplete="email" required placeholder="nombre@gmail.com" value="${esc(email)}"></label>
      <button class="btn btn-primario btn-ancho" type="submit">Enviarme el código</button>
    ` : `
      <p class="apagado">Te hemos enviado un correo a <strong>${esc(email)}</strong>. Escribe aquí el código o pulsa el enlace del correo.</p>
      <label class="campo">Código<input name="codigo" inputmode="numeric" autocomplete="one-time-code" required placeholder="123456" maxlength="10"></label>
      <button class="btn btn-primario btn-ancho" type="submit">Entrar</button>
      <button class="btn btn-fantasma" type="button" id="otro-email">Usar otro email</button>
    `}
    <p class="peq apagado" id="login-error" role="alert"></p>
  </form></div>`;
  const f = $('#f-login');
  $('input', f).focus();
  $('#otro-email')?.addEventListener('click', () => pintarLogin('email', email));
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('button[type=submit]', f);
    const err = $('#login-error');
    err.textContent = '';
    btn.disabled = true;
    try {
      if (paso === 'email') {
        const correo = f.email.value.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(correo)) { err.textContent = 'Escribe un email válido.'; return; }
        const redireccion = location.origin + location.pathname;
        const { error } = await sb.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: redireccion } });
        if (error) throw error;
        pintarLogin('codigo', correo);
      } else {
        const token = f.codigo.value.replace(/\D/g, '');
        const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
        if (error) throw error;
      }
    } catch (e) {
      const m = String(e.message || e);
      err.textContent = /rate|seconds|limit/i.test(m)
        ? 'Has pedido demasiados correos seguidos. Espera un rato y vuelve a intentarlo.'
        : paso === 'codigo' && /expired|invalid/i.test(m) ? 'El código no es correcto o ha caducado. Pide uno nuevo.' : `No se ha podido: ${m}`;
    } finally {
      btn.disabled = false;
    }
  });
}

function pintarNoAutorizado() {
  const email = st.session?.user?.email;
  raiz.innerHTML = `<div class="login"><div class="login-caja">
    <img src="icons/icon-192.png" alt="">
    <h1>Casi estás</h1>
    <p class="apagado">Has entrado como <strong>${esc(email)}</strong>, pero este email aún no está en la familia. Pide a quien gestiona la app que te añada desde <em>Familia</em> y vuelve a entrar.</p>
    <button class="btn btn-primario" id="reintentar">Ya me han añadido</button>
    <button class="btn btn-fantasma" id="salir">Salir</button>
  </div></div>`;
  $('#reintentar').onclick = () => arrancar();
  $('#salir').onclick = () => sb.auth.signOut();
}

// ------------------------------------------------------------------
// Estructura principal
// ------------------------------------------------------------------
function navegar(vista, vehiculoId = st.vehiculoId) {
  if (vista !== 'repostar' || vehiculoId !== st.vehiculoId) st.form = nuevoForm();
  st.vista = vista;
  st.vehiculoId = vehiculoId;
  guardarLocal('coches.vista', vista);
  guardarLocal('coches.vehiculo', vehiculoId);
  pintarApp();
  window.scrollTo(0, 0);
}

function pintarApp() {
  limpiarGraficas();
  const v = vehiculo();
  if (!v) st.vista = 'garaje';
  raiz.innerHTML = `<div class="app" id="app">
    <aside class="menu" aria-label="Vehículos">${menuHTML()}</aside>
    <div class="velo" data-accion="cerrar-menu"></div>
    <main class="principal">
      <header class="cabecera">${cabeceraHTML(v)}</header>
      <section class="contenido" id="contenido"></section>
    </main>
    ${v ? `<nav class="barra-inferior" aria-label="Secciones">${barraHTML()}</nav>` : ''}
  </div>`;
  const cont = $('#contenido');
  if (st.vista === 'garaje') vistaGaraje(cont);
  else if (st.vista === 'repostar') vistaRepostar(cont, v);
  else if (st.vista === 'historial') vistaHistorial(cont, v);
  else vistaEstadisticas(cont, v);
}

function menuHTML() {
  const yo = st.session?.user?.email;
  const items = st.vehiculos.map((v) => {
    const c = C.consumoReciente(enr(v.id));
    const ultima = enr(v.id).filter((e) => e.consumo != null).at(-1);
    return `<button class="menu-item ${v.id === st.vehiculoId && st.vista !== 'garaje' ? 'activo' : ''}" data-accion="ir-vehiculo" data-id="${v.id}">
      <span class="punto" style="background:${esc(v.color)}"></span>${esc(v.nombre)}
      <span class="dato ${ultima?.alerta ? 'mal' : ''}">${c != null ? C.fmtNum(c) : ''}</span></button>`;
  }).join('');
  return `<div class="marca"><img src="icons/icon-192.png" alt="">Coches</div>
    <button class="menu-item ${st.vista === 'garaje' ? 'activo' : ''}" data-accion="ir-garaje">${ico('casa')}Garaje familiar</button>
    <p class="menu-etiqueta">Vehículos</p>
    ${items}
    <button class="menu-item apagado" data-accion="nuevo-vehiculo">${ico('mas')}Añadir vehículo</button>
    <div class="menu-pie">
      <button class="menu-item" data-accion="familia">${ico('gente')}Familia</button>
      <button class="menu-item" data-accion="salir">${ico('salir')}Salir</button>
      <p class="menu-usuario">${esc(yo)}</p>
    </div>`;
}

function cabeceraHTML(v) {
  const btnMenu = `<button class="btn icono-btn boton-menu" data-accion="abrir-menu" aria-label="Abrir menú">${ico('menu')}</button>`;
  if (!v || st.vista === 'garaje') {
    return `${btnMenu}<div class="titulo"><h1>Garaje familiar</h1><p class="sub">${esc(nombreDe(st.session?.user?.email))}, estos son vuestros vehículos</p></div>`;
  }
  const pest = [['repostar', 'Nuevo repostaje'], ['historial', 'Historial'], ['estadisticas', 'Estadísticas']]
    .map(([k, t]) => `<button class="${st.vista === k ? 'activo' : ''}" data-accion="vista" data-vista="${k}">${t}</button>`).join('');
  return `${btnMenu}
    <div class="titulo"><h1><span class="punto" style="background:${esc(v.color)};width:14px;height:14px"></span>${esc(v.nombre)}
      <button class="btn btn-fantasma icono-btn" data-accion="editar-vehiculo" aria-label="Editar vehículo">${ico('lapiz')}</button></h1>
      <p class="sub">${esc(v.combustible)}${v.matricula ? ` · ${esc(v.matricula)}` : ''}</p></div>
    <nav class="pestanas" aria-label="Secciones">${pest}</nav>`;
}

function barraHTML() {
  return [['garaje', 'Garaje', 'casa'], ['repostar', 'Repostar', 'surtidor'], ['historial', 'Historial', 'lista'], ['estadisticas', 'Estadísticas', 'graf']]
    .map(([k, t, i]) => `<button class="${st.vista === k ? 'activo' : ''}" data-accion="vista" data-vista="${k}">${ico(i)}${t}</button>`).join('');
}

// Clics de toda la app
raiz.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-accion]');
  if (!el) return;
  const a = el.dataset.accion;
  const app = $('#app');
  if (a === 'abrir-menu') app.classList.add('menu-abierto');
  else if (a === 'cerrar-menu') app.classList.remove('menu-abierto');
  else if (a === 'ir-garaje') navegar('garaje');
  else if (a === 'ir-vehiculo') navegar(st.vista === 'garaje' || !st.vista ? 'repostar' : st.vista, el.dataset.id);
  else if (a === 'vista') navegar(el.dataset.vista);
  else if (a === 'nuevo-vehiculo') dialogoVehiculo();
  else if (a === 'editar-vehiculo') dialogoVehiculo(vehiculo());
  else if (a === 'familia') dialogoFamilia();
  else if (a === 'salir') { if (await confirmar('¿Cerrar sesión en este dispositivo?', 'Salir')) await sb.auth.signOut(); }
});

// ------------------------------------------------------------------
// Garaje
// ------------------------------------------------------------------
function vistaGaraje(cont) {
  if (!st.vehiculos.length) {
    cont.innerHTML = `<div class="tarjeta vacio">${ico('coche')}<h2>Añade vuestro primer vehículo</h2>
      <p class="apagado">Ponle el nombre que uséis en casa: "Coche rojo", "Seat León", "Furgo"…</p>
      <button class="btn btn-primario" data-accion="nuevo-vehiculo">${ico('mas')}Añadir vehículo</button></div>`;
    return;
  }
  const hoy = C.hoyISO().slice(0, 7);
  const todosMes = st.vehiculos.map((v) => C.resumen(enr(v.id).filter((e) => C.mesDe(e) === hoy)));
  const gastoMes = todosMes.reduce((a, r) => a + r.gasto, 0);
  const kmMes = todosMes.reduce((a, r) => a + r.km, 0);
  const mesNombre = C.MESES[new Date().getMonth()];
  const tarjetas = st.vehiculos.map((v, i) => {
    const es = enr(v.id);
    const ult = es.at(-1);
    const ultCons = es.filter((e) => e.consumo != null).at(-1);
    const cons = C.consumoReciente(es);
    const rm = todosMes[i];
    return `<button class="coche" data-accion="ir-vehiculo" data-id="${v.id}">
      <div class="coche-cab">
        <span class="coche-icono" style="background:${esc(v.color)}">${ico('coche')}</span>
        <div style="flex:1;min-width:0"><p class="coche-nombre">${esc(v.nombre)}</p>
          <p class="peq apagado" style="margin:2px 0 0">${esc(v.combustible)} · ${ult ? `último: ${C.fmtFecha(ult.fecha)}, ${esc(nombreDe(ult.registrado_por))}` : 'sin repostajes aún'}</p></div>
        ${ultCons?.alerta ? `<span class="etiqueta-alerta">Consumo +${Math.round(ultCons.desvio * 100)} %</span>` : ''}
      </div>
      <div class="coche-datos">
        <div><p>Consumo</p><strong ${ultCons?.alerta ? 'style="color:var(--peligro)"' : ''}>${cons != null ? `${C.fmtNum(cons)} L/100` : '—'}</strong></div>
        <div><p>Km este mes</p><strong>${C.fmtEntero(rm.km)}</strong></div>
        <div><p>Gasto mes</p><strong>${C.fmtEur(rm.gasto, 0)}</strong></div>
      </div></button>`;
  }).join('');
  cont.innerHTML = `
    <div class="tarjeta oscura">
      <div><p>${mesNombre[0].toUpperCase() + mesNombre.slice(1)} · todos los vehículos</p><strong>${C.fmtEur(gastoMes, 0)}</strong></div>
      <div style="text-align:right"><p>Kilómetros</p><strong>${C.fmtEntero(kmMes)}</strong></div>
    </div>
    <div class="coches">${tarjetas}
      <button class="coche btn-discontinuo" data-accion="nuevo-vehiculo" style="display:flex;align-items:center;justify-content:center;gap:8px;font-weight:600;min-height:120px">${ico('mas')}Añadir vehículo</button>
    </div>`;
}

// ------------------------------------------------------------------
// Nuevo repostaje
// ------------------------------------------------------------------
function vistaRepostar(cont, v) {
  const ed = st.form.editando;
  const val = (k, f) => (ed ? f(ed[k]) : '');
  cont.innerHTML = `<form class="form-rep" id="f-rep" novalidate>
    ${ed ? `<div class="avisos"><p>Estás editando el repostaje del ${C.fmtFecha(ed.fecha, true)}. <button type="button" class="btn btn-fantasma" id="cancelar-edicion" style="min-height:32px;padding:0 8px">Cancelar edición</button></p></div>` : ''}
    <div class="fotos">
      ${fotoHTML('surtidor', 'Foto del surtidor', 'Litros, €/litro y total')}
      ${fotoHTML('cuadro', 'Foto del cuadro', 'Kilómetros totales')}
    </div>
    <div class="campos">
      <label class="campo">Fecha<input type="date" name="fecha" required value="${ed ? esc(ed.fecha) : C.hoyISO()}" max="${C.hoyISO()}"></label>
      <label class="campo">Km totales<input name="km_totales" inputmode="numeric" placeholder="128.540" required value="${val('km_totales', C.fmtEntero)}"></label>
      <label class="campo">Litros<input name="litros" inputmode="decimal" placeholder="42,30" required value="${val('litros', (x) => C.fmtNum(x, 2))}"></label>
      <label class="campo">Precio por litro (€)<input name="precio_litro" inputmode="decimal" placeholder="1,489" value="${ed && ed.precio_litro != null ? C.fmtNum(ed.precio_litro, 3) : ''}"></label>
      <label class="campo">Total pagado (€)<input name="total" inputmode="decimal" placeholder="63,00" required value="${val('total', (x) => C.fmtNum(x, 2))}"></label>
      <label class="campo">Notas<input name="notas" placeholder="Opcional: viaje, gasolinera…" value="${ed ? esc(ed.notas || '') : ''}"></label>
    </div>
    <label class="interruptor"><input type="checkbox" name="parcial" ${ed && ed.deposito_lleno === false ? 'checked' : ''}>
      <span>No he llenado el depósito<small>Márcalo solo si has echado una cantidad suelta (por ejemplo, 20 €).</small></span></label>
    <div class="calc" id="calc"></div>
    <div class="avisos" id="avisos-form"></div>
    <button class="btn btn-primario btn-ancho" type="submit" id="btn-guardar">${ed ? 'Guardar cambios' : 'Guardar repostaje'}</button>
  </form>`;
  const f = $('#f-rep');
  $('#cancelar-edicion')?.addEventListener('click', () => navegar('historial'));
  $$('input[type=file]', f).forEach((inp) => inp.addEventListener('change', () => inp.files[0] && manejarFoto(inp.dataset.tipo, inp.files[0])));
  f.addEventListener('input', (ev) => { ev.target.classList.remove('leido'); actualizarCalc(); });
  ['litros', 'precio_litro', 'total'].forEach((n) => f[n].addEventListener('change', () => { autocompletar(); actualizarCalc(); }));
  f.addEventListener('submit', (ev) => { ev.preventDefault(); guardarRepostaje(); });
  actualizarCalc();
}

function fotoHTML(tipo, titulo, sub) {
  const foto = st.form.fotos[tipo];
  const existente = st.form.editando?.[`foto_${tipo}`];
  return `<label class="foto" id="foto-${tipo}">
    <input type="file" accept="image/*" data-tipo="${tipo}" aria-label="${titulo}">
    ${foto ? `<img src="${foto.url}" alt="">` : ico(tipo === 'surtidor' ? 'surtidor' : 'cuadro')}
    <span>${foto ? 'Cambiar foto' : existente ? `${titulo} (guardada)` : titulo}</span>
    <span class="estado apagado">${foto?.estado || sub}</span>
  </label>`;
}

async function manejarFoto(tipo, archivo) {
  const caja = $(`#foto-${tipo}`);
  try {
    const { blob, base64 } = await comprimir(archivo);
    const url = URL.createObjectURL(blob);
    st.form.fotos[tipo] = { blob, url, estado: 'Leyendo la foto…' };
    caja.outerHTML = fotoHTML(tipo, tipo === 'surtidor' ? 'Foto del surtidor' : 'Foto del cuadro', '');
    const nueva = $(`#foto-${tipo}`);
    $('input', nueva).addEventListener('change', (ev) => ev.target.files[0] && manejarFoto(tipo, ev.target.files[0]));
    const estado = $('.estado', nueva);
    estado.className = 'estado leyendo';
    const datos = await leerFoto(tipo, base64);
    const f = $('#f-rep');
    if (!f) return;
    const poner = (n, v) => { if (v != null && v !== '—' && v !== '') { f[n].value = v; f[n].classList.add('leido'); } };
    if (tipo === 'surtidor') {
      const L = C.num(datos.litros), P = C.num(datos.precio_litro), T = C.num(datos.total);
      poner('litros', L != null ? C.fmtNum(L, 2) : null);
      poner('precio_litro', P != null ? C.fmtNum(P, 3) : null);
      poner('total', T != null ? C.fmtNum(T, 2) : null);
      autocompletar();
    } else {
      poner('km_totales', C.entero(datos.km_totales) != null ? C.fmtEntero(C.entero(datos.km_totales)) : null);
    }
    const leidos = tipo === 'surtidor' ? [datos.litros, datos.precio_litro, datos.total].filter((x) => x != null).length : (datos.km_totales != null ? 1 : 0);
    const msg = leidos ? 'Leída. Revisa los datos en verde' : 'No se ha leído bien. Escríbelo a mano';
    st.form.fotos[tipo].estado = msg;
    estado.textContent = msg;
    estado.className = `estado ${leidos ? 'ok' : 'mal'}`;
    actualizarCalc();
  } catch (e) {
    console.warn(e);
    const estado = $(`#foto-${tipo} .estado`);
    const motivo = e instanceof TypeError ? 'sin conexión con la función (¿has desactivado Verify JWT?)' : (e.message || String(e));
    const msg = `No se ha podido leer: ${String(motivo).replace(/\.+$/, "")}. Escríbelo a mano`;
    if (st.form.fotos[tipo]) st.form.fotos[tipo].estado = msg;
    if (estado) { estado.textContent = msg; estado.className = 'estado mal'; }
  }
}

// Reduce la foto a ~1600 px y JPEG para que suba rápido
async function comprimir(archivo) {
  const bmp = await createImageBitmap(archivo).catch(async () => {
    const img = new Image();
    img.src = URL.createObjectURL(archivo);
    await img.decode();
    return img;
  });
  const max = 1600;
  const esc2 = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * esc2);
  cv.height = Math.round(bmp.height * esc2);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.82));
  const base64 = cv.toDataURL('image/jpeg', 0.82).split(',')[1];
  return { blob, base64 };
}

async function leerFoto(tipo, base64) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/leer-foto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${st.session.access_token}` },
    body: JSON.stringify({ tipo, imagen: base64 }),
  });
  let datos = null;
  try { datos = await r.json(); } catch { /* sin cuerpo */ }
  if (!r.ok) {
    const motivo = datos?.error || (r.status === 404 ? 'la función leer-foto no existe en Supabase' : r.status === 401 ? 'no autorizado (¿has desactivado Verify JWT?)' : `error ${r.status}`);
    throw new Error(motivo);
  }
  return datos || {};
}

function datosForm() {
  const f = $('#f-rep');
  return {
    fecha: f.fecha.value,
    km_totales: C.entero(f.km_totales.value),
    litros: C.num(f.litros.value),
    precio_litro: C.num(f.precio_litro.value),
    total: C.num(f.total.value),
    deposito_lleno: !f.parcial.checked,
    notas: f.notas.value.trim() || null,
  };
}

function autocompletar() {
  const f = $('#f-rep');
  const { litros: L, precio_litro: P, total: T } = datosForm();
  if (L && P && T == null) f.total.value = C.fmtNum(L * P, 2);
  else if (L && T && P == null) f.precio_litro.value = C.fmtNum(T / L, 3);
  else if (P && T && L == null) f.litros.value = C.fmtNum(T / P, 2);
}

function repsComparables() {
  const ed = st.form.editando;
  return repsDe(st.vehiculoId).filter((r) => !ed || r.id !== ed.id);
}

function actualizarCalc() {
  const caja = $('#calc');
  if (!caja) return;
  const d = datosForm();
  const total = d.total ?? (d.litros && d.precio_litro ? d.litros * d.precio_litro : null);
  const otros = repsComparables();
  if (d.km_totales == null || !d.litros) {
    caja.innerHTML = `<p class="nota">${otros.length ? 'Completa los km y los litros para ver los km recorridos y el consumo.' : 'Es el primer repostaje de este vehículo: servirá de punto de partida para calcular el consumo a partir del siguiente.'}</p>`;
  } else {
    const p = C.previsualizar(otros, { ...d, total: total ?? 0 });
    let nota = '';
    if (!otros.length) nota = 'Primer repostaje: a partir del siguiente se calculará el consumo.';
    else if (!d.deposito_lleno) nota = 'Repostaje parcial: el consumo se calculará en el próximo depósito lleno, sumando estos litros.';
    else if (p.sin_apuntar) nota = 'Consumo demasiado bajo para estos km: ¿falta apuntar algún repostaje anterior? Revisa los km.';
    else if (p.consumo == null) nota = 'Aún no hay un depósito lleno anterior para calcular el consumo.';
    else if (p.alerta) nota = `Ojo: ${Math.round(p.desvio * 100)} % por encima de la media de los últimos repostajes.`;
    caja.innerHTML = `
      <div><p>Recorridos</p><strong>${p.km_recorridos != null ? `${C.fmtEntero(p.km_recorridos)} km` : '—'}</strong></div>
      <div><p>Consumo</p><strong>${p.consumo != null ? `${C.fmtNum(p.consumo)} L/100` : '—'}</strong></div>
      <div><p>Coste por km</p><strong>${p.coste_km != null ? C.fmtEur(p.coste_km, 3) : '—'}</strong></div>
      ${nota ? `<p class="nota">${nota}</p>` : ''}`;
  }
  $('#avisos-form').innerHTML = C.avisos(otros, { ...d, total }).map((t) => `<p>${esc(t)}</p>`).join('');
}

async function subirFoto(blob, tipo) {
  const ruta = `${st.vehiculoId}/${crypto.randomUUID()}-${tipo}.jpg`;
  const { error } = await sb.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return ruta;
}

async function guardarRepostaje() {
  autocompletar();
  const d = datosForm();
  if (d.total == null && d.litros && d.precio_litro) d.total = +(d.litros * d.precio_litro).toFixed(2);
  if (d.precio_litro == null && d.litros && d.total) d.precio_litro = +(d.total / d.litros).toFixed(3);
  const faltan = [];
  if (!d.fecha) faltan.push('fecha');
  if (d.km_totales == null) faltan.push('km totales');
  if (!d.litros) faltan.push('litros');
  if (d.total == null) faltan.push('total');
  if (faltan.length) return aviso(`Falta: ${faltan.join(', ')}`, true);

  const btn = $('#btn-guardar');
  btn.disabled = true;
  btn.textContent = 'Guardando…';
  const ed = st.form.editando;
  try {
    const fila = { ...d, vehiculo_id: st.vehiculoId };
    const viejas = [];
    for (const tipo of ['surtidor', 'cuadro']) {
      const foto = st.form.fotos[tipo];
      if (!foto) continue;
      try {
        fila[`foto_${tipo}`] = await subirFoto(foto.blob, tipo);
        if (ed?.[`foto_${tipo}`]) viejas.push(ed[`foto_${tipo}`]);
      } catch (e) {
        console.warn(e);
        aviso('No se pudo subir una foto; se guardan los datos igualmente.', true);
      }
    }
    const { error } = ed
      ? await sb.from('repostajes').update(fila).eq('id', ed.id)
      : await sb.from('repostajes').insert(fila);
    if (error) throw error;
    if (viejas.length) sb.storage.from('fotos').remove(viejas);
    await cargarDatos();
    aviso(ed ? 'Cambios guardados' : 'Repostaje guardado');
    st.anioHist = C.anioDe(d);
    navegar('historial');
  } catch (e) {
    console.error(e);
    aviso(`No se ha podido guardar: ${e.message || e}`, true);
    btn.disabled = false;
    btn.textContent = ed ? 'Guardar cambios' : 'Guardar repostaje';
  }
}

// ------------------------------------------------------------------
// Historial
// ------------------------------------------------------------------
function vistaHistorial(cont, v) {
  const es = enr(v.id);
  if (!es.length) {
    cont.innerHTML = `<div class="tarjeta vacio">${ico('lista')}<h2>Aún no hay repostajes</h2>
      <p class="apagado">Apunta el primero y aquí verás los km, litros, gasto y consumo de cada uno.</p>
      <button class="btn btn-primario" data-accion="vista" data-vista="repostar">Apuntar repostaje</button></div>`;
    return;
  }
  const anios = C.anios(es);
  if (st.anioHist !== 'todos' && !anios.includes(st.anioHist)) st.anioHist = anios[0];
  const lista = (st.anioHist === 'todos' ? es : C.delAnio(es, st.anioHist)).slice().reverse();
  const grupos = new Map();
  for (const e of lista) {
    const k = C.mesDe(e);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(e);
  }
  const bloques = [...grupos].sort((a, b) => b[0].localeCompare(a[0])).map(([k, filas]) => {
    const r = C.resumen(filas);
    const [a, m] = k.split('-').map(Number);
    return `<div class="mes-cab"><h3>${C.MESES[m - 1]} ${a}</h3><span>${C.fmtEntero(r.km)} km · ${C.fmtEur(r.gasto)}</span></div>
      <div class="lista">${filas.map(filaHTML).join('')}</div>`;
  }).join('');
  cont.innerHTML = `
    <div class="chips">
      ${anios.map((a) => `<button class="chip ${st.anioHist === a ? 'activo' : ''}" data-anio="${a}">${a}</button>`).join('')}
      <button class="chip ${st.anioHist === 'todos' ? 'activo' : ''}" data-anio="todos">Todos</button>
      <button class="chip" id="exportar" style="margin-left:auto">${ico('descarga')} Exportar a Excel (CSV)</button>
    </div>
    ${bloques}`;
  $$('[data-anio]', cont).forEach((b) => b.addEventListener('click', () => {
    st.anioHist = b.dataset.anio === 'todos' ? 'todos' : +b.dataset.anio;
    vistaHistorial(cont, v);
  }));
  $('#exportar').addEventListener('click', () => exportarCSV(v, es));
  $$('details', cont).forEach((d) => d.addEventListener('toggle', () => d.open && cargarFotos(d)));
  cont.onclick = async (ev) => {
    const b = ev.target.closest('[data-rep]');
    if (!b) return;
    const r = st.repostajes.find((x) => x.id === b.dataset.rep);
    if (!r) return;
    if (b.dataset.op === 'editar') {
      st.form = nuevoForm(r);
      st.vista = 'repostar';
      pintarApp();
      window.scrollTo(0, 0);
    } else if (b.dataset.op === 'borrar') {
      if (!(await confirmar(`¿Borrar el repostaje del ${C.fmtFecha(r.fecha, true)} (${C.fmtEur(r.total)})? No se puede deshacer.`, 'Borrar'))) return;
      const { error } = await sb.from('repostajes').delete().eq('id', r.id);
      if (error) return aviso(`No se ha podido borrar: ${error.message}`, true);
      const fotos = [r.foto_surtidor, r.foto_cuadro].filter(Boolean);
      if (fotos.length) sb.storage.from('fotos').remove(fotos);
      await cargarDatos();
      aviso('Repostaje borrado');
      vistaHistorial(cont, v);
    }
  };
}

function filaHTML(e) {
  const cons = e.consumo != null
    ? `<strong>${C.fmtNum(e.consumo)}</strong><span>L/100 km</span>`
    : `<strong>—</strong><span>${e.sin_apuntar ? '¿falta uno?' : e.deposito_lleno === false ? 'parcial' : e.km_recorridos == null ? 'inicio' : 'sin cálculo'}</span>`;
  return `<details class="${e.alerta ? 'alerta' : ''}" data-id="${e.id}">
    <summary>
      <div><p class="fila-tit">${C.fmtFecha(e.fecha)} · ${C.fmtEur(e.total)}</p>
        <p class="fila-sub">${C.fmtNum(e.litros, 2)} L · ${C.fmtNum(e.precio_litro, 3)} €/L · ${e.km_recorridos != null ? `${C.fmtEntero(e.km_recorridos)} km` : 'primer registro'} · ${esc(nombreDe(e.registrado_por))}</p>
        ${e.sin_apuntar ? '<p class="fila-sub" style="margin-top:6px">Consumo demasiado bajo: parece que falta apuntar un repostaje en este tramo. No cuenta para la media.</p>' : ''}
        ${e.alerta ? `<p class="fila-alerta">Consumo ${Math.round(e.desvio * 100)} % sobre la media (${C.fmtNum(e.media_ref)})</p>` : ''}</div>
      <div class="fila-cons ${e.alerta ? 'mal' : ''}">${cons}</div>
    </summary>
    <div class="detalle">
      <p class="peq apagado" style="margin:0">Cuentakilómetros: ${C.fmtEntero(e.km_totales)} km${e.coste_km != null ? ` · ${C.fmtEur(e.coste_km, 3)}/km` : ''}${e.deposito_lleno === false ? ' · depósito no lleno' : ''}${e.notas ? ` · ${esc(e.notas)}` : ''}</p>
      <div class="detalle-fotos"></div>
      <div class="detalle-acciones">
        <button class="btn" data-rep="${e.id}" data-op="editar">${ico('lapiz')}Editar</button>
        <button class="btn btn-peligro" data-rep="${e.id}" data-op="borrar">${ico('papelera')}Borrar</button>
      </div>
    </div>
  </details>`;
}

async function cargarFotos(d) {
  const caja = $('.detalle-fotos', d);
  if (caja.dataset.cargado) return;
  caja.dataset.cargado = '1';
  const r = st.repostajes.find((x) => x.id === d.dataset.id);
  const rutas = [r?.foto_surtidor, r?.foto_cuadro].filter(Boolean);
  if (!rutas.length) { caja.innerHTML = '<p class="peq apagado" style="margin:0">Sin fotos</p>'; return; }
  const { data, error } = await sb.storage.from('fotos').createSignedUrls(rutas, 3600);
  if (error) { caja.innerHTML = '<p class="peq apagado">No se han podido cargar las fotos</p>'; return; }
  caja.innerHTML = data.filter((x) => x.signedUrl).map((x) => `<a href="${esc(x.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(x.signedUrl)}" alt="Foto del repostaje" loading="lazy"></a>`).join('');
}

function exportarCSV(v, es) {
  const n = (x, d) => (x == null ? '' : C.fmtNum(x, d).replace(/\./g, ''));
  const cab = ['Fecha', 'Km totales', 'Km recorridos', 'Litros', 'Precio litro', 'Total', 'Depósito lleno', 'Consumo L/100', 'Coste km', 'Quién', 'Notas'];
  const filas = es.map((e) => [e.fecha, e.km_totales, e.km_recorridos ?? '', n(e.litros, 2), n(e.precio_litro, 3), n(e.total, 2), e.deposito_lleno === false ? 'No' : 'Sí', n(e.consumo, 2), n(e.coste_km, 3), nombreDe(e.registrado_por), (e.notas || '').replace(/[;\n]/g, ' ')]);
  const csv = '﻿' + [cab, ...filas].map((f) => f.join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `Coches - ${v.nombre.replace(/[^\p{L}\p{N} _-]/gu, '')}.csv`;
  a.click();
}

// ------------------------------------------------------------------
// Estadísticas
// ------------------------------------------------------------------
function vistaEstadisticas(cont, v) {
  const es = enr(v.id);
  if (!es.length) {
    cont.innerHTML = `<div class="tarjeta vacio">${ico('graf')}<h2>Aún no hay datos</h2><p class="apagado">Las gráficas aparecerán cuando apuntéis repostajes.</p></div>`;
    return;
  }
  const anios = C.anios(es);
  if (!anios.includes(st.anioEst)) st.anioEst = anios[0];
  const anio = st.anioEst;
  const delAnio = C.delAnio(es, anio);
  const r = C.resumen(delAnio);
  const mens = C.mensual(es, anio);
  const comp = st.vehiculos.map((x) => ({ v: x, r: C.resumen(C.delAnio(enr(x.id), anio)) }));

  cont.innerHTML = `
    <div class="chips">${anios.map((a) => `<button class="chip ${a === anio ? 'activo' : ''}" data-anio="${a}">${a}</button>`).join('')}</div>
    <div class="metricas">
      <div class="metrica"><p>Kilómetros</p><strong>${C.fmtEntero(r.km)}</strong></div>
      <div class="metrica"><p>Gasto en combustible</p><strong>${C.fmtEur(r.gasto, 0)}</strong></div>
      <div class="metrica"><p>Consumo medio</p><strong>${C.fmtNum(r.consumoMedio)} <small>L/100</small></strong></div>
      <div class="metrica"><p>Coste por km</p><strong>${C.fmtEur(r.costeKm, 3)}</strong></div>
      <div class="metrica"><p>Precio medio litro</p><strong>${C.fmtEur(r.precioMedio, 3)}</strong></div>
      <div class="metrica"><p>Litros</p><strong>${C.fmtEntero(r.litros)}</strong></div>
    </div>
    <div class="rejilla-2">
      <div class="tarjeta"><h2>Gasto y km por mes</h2><div class="grafica"><canvas id="g-mes" aria-label="Gasto y kilómetros por mes"></canvas></div></div>
      <div class="tarjeta"><h2>Consumo por repostaje (L/100 km)</h2><div class="grafica"><canvas id="g-cons" aria-label="Consumo por repostaje"></canvas></div></div>
      <div class="tarjeta"><h2>Precio del litro (${esc(v.combustible.toLowerCase())})</h2><div class="grafica"><canvas id="g-precio" aria-label="Precio del litro"></canvas></div></div>
      <div class="tarjeta"><h2>Comparativa entre vehículos · ${anio}</h2><div class="grafica"><canvas id="g-comp" aria-label="Gasto anual por vehículo"></canvas></div></div>
    </div>
    <div class="tarjeta"><h2>Resumen mensual · ${anio}</h2><div class="tabla-caja"><table>
      <thead><tr><th>Mes</th><th>Km</th><th>Litros</th><th>Gasto</th><th>€/litro</th><th>L/100 km</th><th>€/km</th></tr></thead>
      <tbody>${mens.filter((m) => m.n).map((m) => `<tr><td style="text-transform:capitalize">${C.MESES[m.mes - 1]}</td><td>${C.fmtEntero(m.km)}</td><td>${C.fmtNum(m.litros)}</td><td>${C.fmtEur(m.gasto)}</td><td>${C.fmtNum(m.precioMedio, 3)}</td><td>${C.fmtNum(m.consumoMedio)}</td><td>${C.fmtNum(m.costeKm, 3)}</td></tr>`).join('')}
      <tr class="total"><td>Total</td><td>${C.fmtEntero(r.km)}</td><td>${C.fmtNum(r.litros)}</td><td>${C.fmtEur(r.gasto)}</td><td>${C.fmtNum(r.precioMedio, 3)}</td><td>${C.fmtNum(r.consumoMedio)}</td><td>${C.fmtNum(r.costeKm, 3)}</td></tr></tbody>
    </table></div></div>
    <div class="tarjeta"><h2>Todos los vehículos · ${anio}</h2><div class="tabla-caja"><table>
      <thead><tr><th>Vehículo</th><th>Km</th><th>Gasto</th><th>L/100 km</th><th>€/km</th></tr></thead>
      <tbody>${comp.map(({ v: x, r: y }) => `<tr><td><span class="punto" style="display:inline-block;background:${esc(x.color)};margin-right:8px"></span>${esc(x.nombre)}</td><td>${C.fmtEntero(y.km)}</td><td>${C.fmtEur(y.gasto)}</td><td>${C.fmtNum(y.consumoMedio)}</td><td>${C.fmtNum(y.costeKm, 3)}</td></tr>`).join('')}</tbody>
    </table></div></div>`;

  $$('[data-anio]', cont).forEach((b) => b.addEventListener('click', () => { st.anioEst = +b.dataset.anio; limpiarGraficas(); vistaEstadisticas(cont, v); }));

  if (!window.Chart) {
    $$('.grafica', cont).forEach((g) => { g.innerHTML = '<p class="apagado peq">No se han podido cargar las gráficas. Revisa la conexión.</p>'; });
    return;
  }
  const Ch = window.Chart;
  Ch.defaults.font.family = 'Inter, system-ui, sans-serif';
  Ch.defaults.color = '#5C6066';
  Ch.defaults.maintainAspectRatio = false;
  const rejilla = { color: '#EEF0EC' };
  const base = { plugins: { legend: { labels: { boxWidth: 12, boxHeight: 12 } } }, scales: { x: { grid: { display: false } }, y: { grid: rejilla, beginAtZero: true } } };

  st.graficas.push(new Ch($('#g-mes'), {
    type: 'bar',
    data: {
      labels: C.MESES_CORTOS,
      datasets: [
        { label: 'Gasto (€)', data: mens.map((m) => +m.gasto.toFixed(2)), backgroundColor: '#C2410C', borderRadius: 4, yAxisID: 'y' },
        { label: 'Km', data: mens.map((m) => m.km), backgroundColor: '#CBD5E1', borderRadius: 4, yAxisID: 'y1' },
      ],
    },
    options: { ...base, scales: { x: base.scales.x, y: { ...base.scales.y, title: { display: true, text: '€' } }, y1: { position: 'right', beginAtZero: true, grid: { display: false }, title: { display: true, text: 'km' } } } },
  }));

  const conCons = delAnio.filter((e) => e.consumo != null);
  const media = r.consumoMedio;
  st.graficas.push(new Ch($('#g-cons'), {
    type: 'line',
    data: {
      labels: conCons.map((e) => C.fmtFecha(e.fecha)),
      datasets: [
        { label: 'Consumo', data: conCons.map((e) => +e.consumo.toFixed(2)), borderColor: '#16181B', backgroundColor: '#16181B', tension: 0.25, pointRadius: 4, pointBackgroundColor: conCons.map((e) => (e.alerta ? '#B91C1C' : '#16181B')) },
        { label: 'Media del año', data: conCons.map(() => (media ? +media.toFixed(2) : null)), borderColor: '#94A3B8', borderDash: [6, 6], pointRadius: 0 },
      ],
    },
    options: { ...base, scales: { x: base.scales.x, y: { grid: rejilla } } },
  }));

  st.graficas.push(new Ch($('#g-precio'), {
    type: 'line',
    data: {
      labels: delAnio.map((e) => C.fmtFecha(e.fecha)),
      datasets: [{ label: '€/litro', data: delAnio.map((e) => (e.precio_litro ? +e.precio_litro.toFixed(3) : null)), borderColor: '#C2410C', backgroundColor: '#C2410C', tension: 0.25, pointRadius: 3 }],
    },
    options: { ...base, plugins: { legend: { display: false } }, scales: { x: base.scales.x, y: { grid: rejilla } } },
  }));

  st.graficas.push(new Ch($('#g-comp'), {
    type: 'bar',
    data: {
      labels: comp.map((c) => c.v.nombre),
      datasets: [
        { label: 'Gasto (€)', data: comp.map((c) => +c.r.gasto.toFixed(2)), backgroundColor: comp.map((c) => c.v.color), borderRadius: 4, xAxisID: 'x' },
        { label: 'Km', data: comp.map((c) => c.r.km), backgroundColor: '#CBD5E1', borderRadius: 4, xAxisID: 'x1' },
      ],
    },
    options: { indexAxis: 'y', plugins: base.plugins, scales: { y: { grid: { display: false } }, x: { beginAtZero: true, grid: rejilla, title: { display: true, text: '€' } }, x1: { position: 'top', beginAtZero: true, grid: { display: false }, title: { display: true, text: 'km' } } } },
  }));
}

// ------------------------------------------------------------------
// Diálogos
// ------------------------------------------------------------------
function abrirDialogo(html) {
  dialogo.innerHTML = html;
  if (!dialogo.open) dialogo.showModal();
  return dialogo;
}
function cerrarDialogo() { if (dialogo.open) dialogo.close(); }

function confirmar(texto, boton = 'Aceptar') {
  return new Promise((ok) => {
    dialogo.returnValue = '';
    abrirDialogo(`<form class="dlg" method="dialog"><h2>¿Seguro?</h2><p class="apagado" style="margin:0">${esc(texto)}</p>
      <div class="dlg-acciones"><button class="btn" value="no">Cancelar</button><button class="btn btn-primario" value="si">${esc(boton)}</button></div></form>`);
    dialogo.addEventListener('close', () => ok(dialogo.returnValue === 'si'), { once: true });
  });
}

function dialogoVehiculo(v = null) {
  $('#app')?.classList.remove('menu-abierto');
  const color = v?.color || COLORES[st.vehiculos.length % COLORES.length];
  abrirDialogo(`<form class="dlg" id="f-veh" novalidate>
    <h2>${v ? 'Editar vehículo' : 'Nuevo vehículo'}</h2>
    <label class="campo">Nombre<input name="nombre" required maxlength="40" placeholder="Coche rojo" value="${esc(v?.nombre || '')}"></label>
    <div class="campos">
      <label class="campo">Combustible<select name="combustible">${['Gasolina', 'Diésel', 'Híbrido', 'GLP', 'Otro'].map((c) => `<option ${v?.combustible === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="campo">Matrícula<input name="matricula" maxlength="12" placeholder="Opcional" value="${esc(v?.matricula || '')}"></label>
    </div>
    <fieldset class="campo" style="border:none;padding:0;margin:0"><legend style="margin-bottom:6px">Color</legend>
      <div class="colores">${COLORES.map((c) => `<label style="background:${c}"><input type="radio" name="color" value="${c}" ${c === color ? 'checked' : ''} aria-label="Color ${c}"><span></span></label>`).join('')}</div></fieldset>
    <div class="dlg-acciones">
      ${v ? '<button type="button" class="btn btn-peligro" id="borrar-veh" style="margin-right:auto">Borrar</button>' : ''}
      <button type="button" class="btn" id="cancelar-veh">Cancelar</button>
      <button type="submit" class="btn btn-primario">Guardar</button>
    </div>
  </form>`);
  const f = $('#f-veh');
  f.nombre.focus();
  $('#cancelar-veh').onclick = cerrarDialogo;
  $('#borrar-veh')?.addEventListener('click', async () => {
    const n = repsDe(v.id).length;
    if (!(await confirmar(`Se borrará "${v.nombre}" y sus ${n} repostajes. No se puede deshacer.`, 'Borrar vehículo'))) return;
    const fotos = repsDe(v.id).flatMap((r) => [r.foto_surtidor, r.foto_cuadro]).filter(Boolean);
    const { error } = await sb.from('vehiculos').delete().eq('id', v.id);
    if (error) return aviso(`No se ha podido borrar: ${error.message}`, true);
    if (fotos.length) sb.storage.from('fotos').remove(fotos);
    await cargarDatos();
    aviso('Vehículo borrado');
    navegar('garaje', null);
  });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const datos = { nombre: f.nombre.value.trim(), combustible: f.combustible.value, matricula: f.matricula.value.trim().toUpperCase() || null, color: f.color.value };
    if (!datos.nombre) return aviso('Ponle un nombre al vehículo', true);
    const res = v ? await sb.from('vehiculos').update(datos).eq('id', v.id).select().single() : await sb.from('vehiculos').insert(datos).select().single();
    if (res.error) return aviso(`No se ha podido guardar: ${res.error.message}`, true);
    cerrarDialogo();
    await cargarDatos();
    aviso(v ? 'Vehículo actualizado' : 'Vehículo añadido');
    navegar(v ? st.vista : 'repostar', res.data.id);
  });
}

function dialogoFamilia() {
  $('#app')?.classList.remove('menu-abierto');
  const yo = st.session.user.email.toLowerCase();
  const url = location.origin + location.pathname;
  abrirDialogo(`<div class="dlg">
    <h2>Familia</h2>
    <p class="apagado peq" style="margin:0">Quien esté en esta lista puede ver y apuntar datos. Añade su email y pásale el enlace de la app: <a href="${esc(url)}">${esc(url)}</a></p>
    <div class="miembros">${st.miembros.map((m) => `<div class="miembro"><div><p>${esc(m.nombre || m.email.split('@')[0])}</p><small>${esc(m.email)}</small></div>
      ${m.email.toLowerCase() === yo ? '<small>Tú</small>' : `<button class="btn btn-fantasma icono-btn" data-quitar="${esc(m.email)}" aria-label="Quitar a ${esc(m.email)}">${ico('x')}</button>`}</div>`).join('')}</div>
    <form id="f-miembro" class="campos" novalidate>
      <label class="campo">Nombre<input name="nombre" placeholder="Juan" maxlength="30"></label>
      <label class="campo">Email<input name="email" type="email" placeholder="juan@gmail.com" required></label>
      <button class="btn btn-primario campo-ancho" type="submit">${ico('mas')}Añadir a la familia</button>
    </form>
    <div class="dlg-acciones"><button class="btn" id="cerrar-fam">Cerrar</button></div>
  </div>`);
  $('#cerrar-fam').onclick = cerrarDialogo;
  $$('[data-quitar]', dialogo).forEach((b) => b.addEventListener('click', async () => {
    const { error } = await sb.from('miembros').delete().eq('email', b.dataset.quitar);
    if (error) return aviso(error.message, true);
    await cargarDatos();
    dialogoFamilia();
  }));
  $('#f-miembro').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const email = f.email.value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return aviso('Escribe un email válido', true);
    const { error } = await sb.from('miembros').upsert({ email, nombre: f.nombre.value.trim() || null });
    if (error) return aviso(error.message, true);
    await cargarDatos();
    aviso('Añadido a la familia');
    dialogoFamilia();
    pintarApp();
  });
}

dialogo.addEventListener('click', (ev) => { if (ev.target === dialogo) cerrarDialogo(); });

init();
