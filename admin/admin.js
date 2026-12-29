import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';

const SUPABASE_URL = 'https://ubjcorwychblpbjxulwh.supabase.co';
const KEY = 'sb_publishable___I7onzSfTGUyjjHzqMIyw_cwVBIonA';
const VISTAS = ['inicio', 'apps', 'clientes', 'venta', 'licencias', 'registros', 'visitas', 'proyectos'];
const SECCIONES = [
  { id: 'licencias', label: 'Licencias' }
  // Otra sección: agrega { id, label } y un <div data-panel="id"> en index.html.
];

const llegada = leerLlegada();
let recuperando = llegada.recuperacion;
let errorEnlace = llegada.error;
let cambioDesdePanel = false;

const sb = createClient(SUPABASE_URL, KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: llegada.code ? 'pkce' : 'implicit'
  }
});

const $ = (sel, root = document) => root.querySelector(sel);
const penFmt = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

const state = {
  email: '',
  apps: [],
  clientes: [],
  ventas: [],
  licencias: [],
  renovaciones: [],
  registros: [],
  editApp: null,
  editCliente: null
};
let filtroClienteApp = '';
let fichaClienteId = null;
let periodoVisitas = 30;
let ocultarRuido = true;
try { if (sessionStorage.getItem('rouje-ocultar-ruido') === '0') ocultarRuido = false; } catch { /* sin almacenamiento */ }
const filtros = { texto: '', estado: '', plazo: '' };
const MENU_KEY = 'rouje-menu-abierto';
let vista = 'inicio';
let arranque = false;
let sesionAplicada = null;
let vistaPintada = '';
let cargaPendiente = null;
let filtroReg = 'pendiente';
let filtroRegApp = '';
let canalRegistros = null;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function isoHoy(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function sumarMeses(iso, meses) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + meses;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const ultimo = new Date(ny, nm + 1, 0).getDate();
  const nd = Math.min(d, ultimo);
  const z = (n) => String(n).padStart(2, '0');
  return `${ny}-${z(nm + 1)}-${z(nd)}`;
}
function diasEntre(desde, hasta) {
  const utc = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(hasta) - utc(desde)) / 86400000);
}
function pen(n) { return penFmt.format(Number(n) || 0); }
function fechaCorta(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function textoDias(dias) {
  if (dias == null) return '—';
  if (dias < 0) return `Vencida hace ${-dias} ${-dias === 1 ? 'día' : 'días'}`;
  if (dias === 0) return 'Vence hoy';
  return `${dias} ${dias === 1 ? 'día' : 'días'}`;
}
function claseDias(dias) {
  if (dias == null || dias > 15) return '';
  return dias < 0 ? 'malo' : 'pronto';
}
function textoModalidad(m) { return m === 'venta_total' ? 'Venta total' : 'Licencia'; }
// Planes de NEXORA. Cada uno incluye el anterior. Una licencia sin plan ve NEXORA completo (licencias antiguas).
const PLANES = [
  { id: 'bodega', nombre: 'Mi Bodega', precio: 29.99 },
  { id: 'tienda', nombre: 'Mi Tienda', precio: 49.99 },
  { id: 'supermarket', nombre: 'Mi Supermarket', precio: 89.99 }
];
// Texto público de la landing de NEXORA (app/landing/page.tsx). No inventar otro.
const DESC_NEXORA = 'Para bodegas, tiendas y minimarkets del Perú. Precio fijo al mes. No cobramos por cada boleta o factura.';
// NAYKU usa los mismos 3 planes y precios, con sus propios nombres.
const NOMBRES_NAYKU = { bodega: 'Starter', tienda: 'Pro', supermarket: 'Business' };
// Planes de PROCESA · Alimentos y Bebidas.
const PLANES_PROCESA = [
  { id: 'estudiante', nombre: 'Estudiante', precio: 9.90 },
  { id: 'mype', nombre: 'Planta / MYPE', precio: 39.90 }
];
function appEsNayku(appId) { return /nayku/i.test(state.apps.find((a) => a.id === appId)?.nombre || ''); }
function appEsProcesa(appId) { return /procesa/i.test(state.apps.find((a) => a.id === appId)?.nombre || ''); }
function planesDeApp(appId) {
  if (appEsProcesa(appId)) return PLANES_PROCESA;
  if (appEsNayku(appId)) return PLANES.map((p) => ({ ...p, nombre: NOMBRES_NAYKU[p.id] }));
  return PLANES;
}
function planInicialDeApp(appId) { return planesDeApp(appId)[0]?.id || 'bodega'; }
function planPorId(id, appId) {
  const pProc = PLANES_PROCESA.find((x) => x.id === id) || null;
  if (pProc) return pProc;
  const p = PLANES.find((x) => x.id === id) || null;
  return p && appId && appEsNayku(appId) ? { ...p, nombre: NOMBRES_NAYKU[p.id] } : p;
}
function textoPlan(id, appId) { const p = planPorId(id, appId); return p ? p.nombre : 'Completo'; }
function appUsaPlanes(appId) { return /nexora|nayku|procesa/i.test(state.apps.find((a) => a.id === appId)?.nombre || ''); }
function radiosPlan(nombre, actual, conCompleto, appId) {
  const ops = planesDeApp(appId).map((p) => `<label><input type="radio" name="${nombre}" value="${p.id}"${p.id === actual ? ' checked' : ''}> ${esc(p.nombre)} · ${esc(pen(p.precio))} al mes</label>`).join('');
  const completo = conCompleto ? `<label><input type="radio" name="${nombre}" value=""${!actual ? ' checked' : ''}> Completo, sin plan</label>` : '';
  return `<fieldset><legend>Plan</legend><div class="opciones">${ops}${completo}</div></fieldset>`;
}
function montoPrecioApp(appId) {
  const raw = state.apps.find((a) => a.id === appId)?.precio;
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
function mesesDeDuracion(dur) {
  if (dur == null || dur === 'total' || dur === 'fecha' || dur === 'venta_total') return null;
  const n = Number(dur);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function sugeridoPrecioApp(appId, { planId, duracion } = {}) {
  if (appUsaPlanes(appId)) {
    const plan = planPorId(planId, appId);
    const meses = mesesDeDuracion(duracion);
    if (!plan) return { monto: null, etiqueta: 'Precio del plan', texto: '', bloquear: true, mostrarApp: true };
    if (meses == null) {
      const motivo = duracion === 'fecha'
        ? 'Fecha a elección: escribe el precio acordado.'
        : 'Venta total: escribe el precio acordado.';
      return {
        monto: null,
        etiqueta: 'Precio del plan',
        texto: `${plan.nombre} · ${pen(plan.precio)} al mes. ${motivo}`,
        bloquear: true,
        mostrarApp: true
      };
    }
    const total = Math.round(plan.precio * meses * 100) / 100;
    return {
      monto: total,
      etiqueta: 'Precio del plan',
      texto: `${plan.nombre} · ${meses} ${meses === 1 ? 'mes' : 'meses'} × ${pen(plan.precio)} = ${pen(total)}`,
      bloquear: false,
      mostrarApp: true
    };
  }
  return { monto: montoPrecioApp(appId), etiqueta: 'Precio de la app', texto: '', bloquear: false, mostrarApp: false };
}
function textoChipPrecio(etiqueta, monto) {
  return monto != null ? `${esc(etiqueta)} · ${esc(pen(monto))}` : esc(etiqueta);
}
function htmlDuracion(name, extra) {
  const opts = [['1', '1 mes'], ['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses'], ...(extra || [])];
  return opts.map(([valor, etiqueta], i) =>
    `<label><input type="radio" name="${esc(name)}" value="${esc(valor)}"${i === 0 ? ' checked' : ''}> ${esc(etiqueta)}</label>`
  ).join('');
}
function htmlOpcionesPrecio(name, { monto, etiqueta } = {}) {
  const chip = monto == null
    ? ''
    : `<label><input type="radio" name="${esc(name)}" value="app" checked> ${textoChipPrecio(etiqueta, monto)}</label>`;
  return `<fieldset data-precio-field="${esc(name)}"${monto == null ? ' hidden' : ''}>
    <legend>Precio</legend>
    <div class="opciones" data-ops-precio="${esc(name)}">${chip}</div>
  </fieldset>`;
}
function pintarOpcionesPrecio(caja, name, { monto, etiqueta, marcar } = {}) {
  if (!caja) return;
  const field = caja.closest('fieldset');
  if (monto == null) {
    caja.innerHTML = '';
    if (field) field.hidden = true;
    return;
  }
  if (field) field.hidden = false;
  caja.innerHTML = `<label><input type="radio" name="${esc(name)}" value="app"${marcar ? ' checked' : ''}> ${textoChipPrecio(etiqueta, monto)}</label>`;
}
function precioEscrito(valor) {
  const texto = String(valor ?? '').trim();
  const n = Number(texto);
  if (texto === '' || !Number.isFinite(n) || n < 0) return null;
  return n;
}
// Correos internos de PROCESA (pruebas sin correo): se muestran limpios, nunca como correo.
function mostrarCorreo(c) {
  const email = String(c || '').trim();
  if (!/@procesa\.local$/i.test(email)) return email;
  const m = email.match(/^ruc-(\d+)@procesa\.local$/i);
  return m ? 'RUC ' + m[1] : 'Sin correo';
}
function textoCuenta(lic) {
  const email = mostrarCorreo(lic?.cuenta_email);
  return email || 'Sin cuenta aún';
}
function textoEstado(e) {
  if (e === 'suspendida') return 'Suspendida';
  if (e === 'revocada') return 'Revocada';
  return 'Activa';
}
function textoTipo(t) { return t === 'web' ? 'Web' : t === 'otro' ? 'Otro' : 'APK'; }
const COLOR_APP_DEFECTO = '#2b5cff';
function normalizarColor(valor) {
  const v = String(valor ?? '').trim();
  if (!v) return '';
  const hex = v.startsWith('#') ? v : `#${v}`;
  return /^#([0-9A-Fa-f]{6})$/.test(hex) ? `#${hex.slice(1).toUpperCase()}` : null;
}
function colorApp(a) {
  return normalizarColor(a?.color) || COLOR_APP_DEFECTO;
}
function textoDescripcionApp(a) {
  const d = String(a?.descripcion || '').trim();
  return d || 'Sin descripción';
}
function textoPrecioApp(a) {
  if (a?.precio == null || a.precio === '') return 'Sin precio';
  return pen(a.precio);
}
function appEsNexora(a) {
  return /nexora/i.test(a?.nombre || '');
}
function htmlPrecioApp(a) {
  if (appEsNexora(a)) {
    return `<ul class="app-card-planes">${PLANES.map((p) =>
      `<li><span class="app-card-plan-nombre">${esc(p.nombre)}</span> ${esc(pen(p.precio))} al mes</li>`
    ).join('')}</ul>`;
  }
  return `<p class="app-card-precio">${esc(textoPrecioApp(a))}</p>`;
}
function htmlDescApp(a) {
  const d = String(a?.descripcion || '').trim();
  if (d) return `<p class="app-card-desc">${esc(d)}</p>`;
  if (appEsNexora(a)) return `<p class="app-card-desc">${esc(DESC_NEXORA)}</p>`;
  return '<p class="app-card-desc">Sin descripción</p>';
}
function htmlPlanesNexoraAuto() {
  return `<div class="app-planes-auto" id="bloque-planes-app">
    <p class="app-planes-titulo">Precios de NEXORA</p>
    <ul class="app-card-planes app-planes-form">${PLANES.map((p) =>
      `<li><span class="app-card-plan-nombre">${esc(p.nombre)}</span> ${esc(pen(p.precio))} al mes</li>`
    ).join('')}</ul>
    <p class="ayuda">Se toman de la web. No hace falta escribirlos aquí.</p>
  </div>`;
}
function sincronizarCamposNexora(form) {
  if (!form) return;
  const es = /nexora/i.test(form.nombre?.value || '');
  const manual = form.querySelector('#campo-precio-app');
  const autos = form.querySelector('#bloque-planes-app');
  if (manual) manual.hidden = es;
  if (autos) autos.hidden = !es;
  if (es) {
    if (form.precio) form.precio.value = '';
    if (!String(form.descripcion?.value || '').trim()) form.descripcion.value = DESC_NEXORA;
  } else if (form.descripcion && String(form.descripcion.value || '').trim() === DESC_NEXORA) {
    form.descripcion.value = '';
  }
}
function enlazarCampoColor(form) {
  if (!form) return;
  const picker = form.querySelector('[name="color_picker"]');
  const hex = form.querySelector('[name="color"]');
  if (!picker || !hex) return;
  picker.addEventListener('input', () => { hex.value = picker.value.toUpperCase(); });
  hex.addEventListener('input', () => {
    const n = normalizarColor(hex.value);
    if (n) picker.value = n;
  });
}
const ERRORES = {
  no_autorizado: 'No tienes permiso para esta operación.',
  demasiadas: 'Demasiados cambios seguidos. Espera un momento.',
  nombre_duplicado: 'Ya existe una app con ese nombre.',
  nombre_invalido: 'El nombre no es válido.',
  tiene_ventas: 'No se puede eliminar porque tiene ventas asociadas.',
  registro_activo: 'No se puede eliminar: el registro ya está activo.',
  ya_activo: 'Ese registro ya fue activado.',
  email_invalido: 'El correo no es válido.',
  precio_invalido: 'El precio no es válido.',
  vencimiento_invalido: 'La fecha de vencimiento no es válida.',
  sin_cambios: 'Elige al menos un cambio para recuperar la cuenta.',
  no_existe: 'Ese dato ya no existe. Actualiza la página.',
  meses_invalidos: 'La duración no es válida.',
  moneda_invalida: 'La moneda no es válida.',
  plan_invalido: 'El plan no es válido.',
  sin_cliente: 'Este registro no tiene un cliente asociado.',
  estado_invalido: 'El estado no es válido.',
  color_invalido: 'El color debe ser un código como #1E3A8A.',
  descripcion_larga: 'La descripción es demasiado larga.',
  tipo_invalido: 'El tipo no es válido.',
  documento_largo: 'El documento es demasiado largo.',
  notas_largas: 'Las notas son demasiado largas.',
  telefono_largo: 'El teléfono es demasiado largo.',
  app_no_existe: 'Esa app ya no existe. Actualiza la página.',
  cliente_no_existe: 'Ese cliente ya no existe. Actualiza la página.',
  modalidad_invalida: 'El tipo de venta no es válido.',
  monto_invalido: 'El monto no es válido.',
  falta_precio: 'Escribe el precio. Si es cero, pon 0.'
};
function errorTexto(err) {
  if (err?.local && err.message) return err.message;
  const code = String(err?.code || err?.error || (typeof err === 'string' ? err : '') || '');
  if (ERRORES[code]) return ERRORES[code];
  const m = typeof err === 'string' ? err : (err?.message || '');
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(m)) return 'Confirma el correo antes de entrar.';
  if (/password/i.test(m) && /at least|short|weak/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'No se pudo conectar. Revisa la red e inténtalo de nuevo.';
  if (/jwt|session expired|invalid claim/i.test(m)) return 'La sesión venció. Vuelve a entrar.';
  return 'No se pudo completar la operación. Inténtalo de nuevo.';
}
function errorLocal(mensaje) {
  const err = new Error(mensaje);
  err.local = true;
  return err;
}
async function rpc(nombre, args) {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) throw error;
  let body = data;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || body.ok !== true) {
    const err = new Error('rpc');
    err.code = body?.error || '';
    throw err;
  }
  return body;
}
async function copiar(texto, btn) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = texto;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (!btn) return;
  const prev = btn.textContent;
  btn.textContent = 'Copiado';
  setTimeout(() => { btn.textContent = prev; }, 1400);
}
function rangoMes(hoy = isoHoy()) {
  const [y, m] = hoy.split('-').map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  const z = (n) => String(n).padStart(2, '0');
  return { inicio: `${y}-${z(m)}-01`, fin: `${y}-${z(m)}-${z(ultimo)}` };
}
const avisoTimers = new WeakMap();


function abrirModalAlta(dlg) {
  document.body.style.overflow = 'hidden';
  const unlock = () => { document.body.style.overflow = ''; dlg.removeEventListener('close', unlock); };
  dlg.addEventListener('close', unlock);
  dlg.showModal();
}

function envolverCuerpoModal(form) {
  if (!form || form.querySelector('.modal-alta-cuerpo')) return;
  const cuerpo = document.createElement('div');
  cuerpo.className = 'modal-alta-cuerpo';
  const keep = new Set(['modal-head', 'fila-botones']);
  const moving = [...form.children].filter((el) => {
    if (el.classList.contains('modal-head') || el.classList.contains('fila-botones')) return false;
    if (el.tagName === 'H2') return false;
    return true;
  });
  moving.forEach((el) => cuerpo.appendChild(el));
  const botones = form.querySelector('.fila-botones');
  if (botones) form.insertBefore(cuerpo, botones);
  else form.appendChild(cuerpo);
}

function mostrarAviso(el, texto, tipo) {
  const prev = avisoTimers.get(el);
  if (prev) { clearTimeout(prev); avisoTimers.delete(el); }
  if (!texto) { el.hidden = true; el.textContent = ''; el.classList.remove('info'); return; }
  el.hidden = false;
  el.textContent = texto;
  el.classList.toggle('info', tipo === 'info');
  if (el.id === 'app-msg') {
    avisoTimers.set(el, setTimeout(() => mostrarAviso(el, ''), 6000));
  }
}
function appPorId() { return new Map(state.apps.map((a) => [a.id, a])); }
function clientePorId() { return new Map(state.clientes.map((c) => [c.id, c])); }
function ventaPorId() { return new Map(state.ventas.map((v) => [v.id, v])); }
function fichas() {
  const apps = appPorId();
  const clientes = clientePorId();
  const ventas = ventaPorId();
  const hoy = isoHoy();
  return state.licencias.map((lic) => {
    const v = ventas.get(lic.venta_id) || {};
    return {
      lic,
      v,
      app: apps.get(v.app_id),
      cli: clientes.get(v.cliente_id),
      dias: lic.fecha_vencimiento ? diasEntre(hoy, lic.fecha_vencimiento) : null
    };
  });
}


function appsDeCliente(clienteId) {
  const ids = new Set();
  const ventas = ventaPorId();
  for (const v of state.ventas) {
    if (v.cliente_id === clienteId && v.app_id) ids.add(v.app_id);
  }
  for (const lic of state.licencias) {
    const v = ventas.get(lic.venta_id);
    if (v?.cliente_id === clienteId && v.app_id) ids.add(v.app_id);
  }
  return state.apps.filter((a) => ids.has(a.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
function chipsApps(apps) {
  if (!apps.length) return '<span class="chip-vacio">Sin app aún</span>';
  return `<span class="chips">${apps.map((a) =>
    `<span class="chip" style="--app-color: ${esc(colorApp(a))}">${esc(a.nombre)}</span>`
  ).join('')}</span>`;
}
function celdaOpcional(valor, vacio) {
  const s = String(valor ?? '').trim();
  if (s) return esc(s);
  return `<span class="dato-vacio">${esc(vacio)}</span>`;
}
function fichasDeCliente(clienteId, appId) {
  return fichas().filter((f) => f.v.cliente_id === clienteId && (!appId || f.v.app_id === appId));
}

function pantalla(nombre) {
  $('#pantalla-carga').hidden = nombre !== 'carga';
  $('#pantalla-login').hidden = nombre !== 'login';
  $('#pantalla-denegado').hidden = nombre !== 'denegado';
  $('#pantalla-clave').hidden = nombre !== 'clave';
  $('#app').hidden = nombre !== 'app';
}
function leerLlegada() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(location.search);
  const type = (hash.get('type') || query.get('type') || '').toLowerCase();
  return {
    recuperacion: type === 'recovery',
    code: query.get('code') || '',
    error: hash.get('error_description') || query.get('error_description') || ''
  };
}
function textoErrorEnlace(desc) {
  const t = decodeURIComponent(String(desc || '').replace(/\+/g, ' ')).trim();
  if (!t) return '';
  if (/expired|invalid|not found/i.test(t)) return 'El enlace no es válido o ya venció. Pide otro correo.';
  return t;
}
function limpiarEnlace() {
  const url = new URL(location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  for (const k of ['access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'type', 'error', 'error_code', 'error_description', 'sb']) {
    hash.delete(k);
  }
  for (const k of ['code', 'type', 'error', 'error_code', 'error_description']) url.searchParams.delete(k);
  const nuevo = hash.toString();
  const limpia = url.pathname + url.search + (nuevo ? '#' + nuevo : '');
  const actual = location.pathname + location.search + location.hash;
  if (limpia !== actual) history.replaceState(null, '', limpia);
}
function mostrarLogin(msg) {
  cambioDesdePanel = false;
  pantalla('login');
  const texto = msg || textoErrorEnlace(errorEnlace);
  errorEnlace = '';
  mostrarAviso($('#login-msg'), texto);
  if (texto) limpiarEnlace();
}
function mostrarFormularioClave(desdePanel) {
  cambioDesdePanel = !!desdePanel;
  $('#btn-cancelar-clave').hidden = !cambioDesdePanel;
  $('#nueva-clave').value = '';
  $('#confirma-clave').value = '';
  mostrarAviso($('#clave-msg'), '');
  pantalla('clave');
  limpiarEnlace();
}
function mostrarDenegado() {
  pantalla('denegado');
}

function verNavActual() {
  const nav = document.querySelector('#nav');
  const a = nav && nav.querySelector('a[aria-current="page"]');
  if (!nav || !a || window.innerWidth > 800) return;
  const margen = 12;
  const nr = nav.getBoundingClientRect();
  const ar = a.getBoundingClientRect();
  if (ar.left < nr.left + margen) nav.scrollLeft -= (nr.left + margen) - ar.left;
  else if (ar.right > nr.right - margen) nav.scrollLeft += ar.right - (nr.right - margen);
}
function mostrarVista(nombre, forzar) {
  const next = VISTAS.includes(nombre) ? nombre : 'inicio';
  const misma = next === vista && vistaPintada === next;
  vista = next;
  for (const v of VISTAS) {
    $('#vista-' + v).hidden = v !== vista;
    document.querySelectorAll(`.menu a[href="#${v}"]`).forEach((a) => {
      if (v === vista) {
        a.setAttribute('aria-current', 'page');
        verNavActual();
        requestAnimationFrame(verNavActual);
      } else a.removeAttribute('aria-current');
    });
  }
  if (!forzar && misma && $('#vista-' + vista).childElementCount) return;
  vistaPintada = vista;
  if (vista === 'inicio') renderInicio();
  else if (vista === 'apps') renderApps();
  else if (vista === 'clientes') renderClientes();
  else if (vista === 'venta') renderVenta();
  else if (vista === 'registros') {
    renderRegistros();
    marcarVistos();
  } else if (vista === 'visitas') renderVisitas();
  else if (vista === 'proyectos') renderProyectos();
  else renderLicencias(true);
}

async function entrar(session) {
  state.email = session.user?.email || '';
  if (recuperando) {
    mostrarFormularioClave(false);
    return;
  }
  const { data, error } = await sb.rpc('is_admin');
  if (error || data !== true) {
    mostrarDenegado();
    return;
  }
  $('#quien').textContent = state.email;
  pantalla('app');
  mostrarAviso($('#app-msg'), '');
  pintarAvisos();
  escucharRegistros();
  try {
    await cargar();
    const hash = location.hash.slice(1);
    mostrarVista(VISTAS.includes(hash) ? hash : 'inicio');
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
  }
}

async function cargar() {
  if (cargaPendiente) return cargaPendiente;
  cargaPendiente = cargarDatos().finally(() => { cargaPendiente = null; });
  return cargaPendiente;
}
async function cargarDatos() {
  const [apps, clientes, ventas, licencias, renovaciones, registros] = await Promise.all([
    sb.from('apps').select('id, nombre, tipo, descripcion, precio, color').order('nombre'),
    sb.from('clientes').select('id, nombre, documento, telefono, email, notas').order('nombre'),
    sb.from('ventas').select('id, app_id, cliente_id, modalidad, precio, moneda, fecha_venta, notas').order('fecha_venta', { ascending: false }),
    sb.from('licencias').select('id, venta_id, clave, fecha_inicio, fecha_vencimiento, estado, dispositivo, created_at, cuenta_email, cuenta_registrada_at, plan').order('created_at', { ascending: false }),
    sb.from('renovaciones').select('id, licencia_id, vencimiento_anterior, vencimiento_nuevo, monto, fecha'),
    sb.from('registros').select('id, app_id, cliente_id, nombres, apellidos, email, tipo_doc, documento, telefono, negocio, plan, estado, licencia_id, visto, created_at').order('created_at', { ascending: false })
  ]);
  for (const r of [apps, clientes, ventas, licencias, renovaciones, registros]) {
    if (r.error) throw r.error;
  }
  state.apps = apps.data || [];
  state.clientes = clientes.data || [];
  state.ventas = ventas.data || [];
  state.licencias = licencias.data || [];
  state.renovaciones = renovaciones.data || [];
  state.registros = registros.data || [];
  pintarBadge();
}

async function recargar() {
  mostrarAviso($('#app-msg'), '');
  try {
    await cargar();
    vistaPintada = '';
    mostrarVista(vista, true);
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
  }
}

function resumen() {
  const { inicio, fin } = rangoMes();
  const ventas = ventaPorId();
  const apps = appPorId();
  const filas = new Map();
  const asegurar = (id) => {
    if (!filas.has(id)) filas.set(id, { nombre: apps.get(id)?.nombre || 'Sin app', mes: 0, total: 0 });
    return filas.get(id);
  };
  let mes = 0;
  let total = 0;
  const sumar = (id, monto, fecha) => {
    const n = Number(monto) || 0;
    const f = asegurar(id);
    f.total += n;
    total += n;
    if (fecha >= inicio && fecha <= fin) { f.mes += n; mes += n; }
  };
  for (const v of state.ventas) sumar(v.app_id, v.precio, v.fecha_venta);
  for (const r of state.renovaciones) {
    const lic = state.licencias.find((l) => l.id === r.licencia_id);
    const v = lic && ventas.get(lic.venta_id);
    if (v) sumar(v.app_id, r.monto, r.fecha);
  }
  const lista = [...filas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return { mes, total, lista, etiqueta: (() => {
    const s = new Date().toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  })() };
}

const enteroFmt = new Intl.NumberFormat('es-PE');
function entero(n) { return enteroFmt.format(Number(n) || 0); }
function mismoMonto(a, b) {
  if (a == null || b == null) return false;
  return Math.round(Number(a) * 100) === Math.round(Number(b) * 100);
}
function techoLindo(max) {
  if (max <= 0) return 4;
  const exp = Math.pow(10, Math.floor(Math.log10(max)));
  const n = max / exp;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * exp;
}
function pathSuave(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) / 2;
    d += ` C ${mx.toFixed(1)} ${a.y.toFixed(1)}, ${mx.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}
let tipEl = null;
function tooltip() {
  if (tipEl) return tipEl;
  tipEl = document.createElement('div');
  tipEl.className = 'tip';
  tipEl.hidden = true;
  document.body.appendChild(tipEl);
  return tipEl;
}
function mostrarTip(html, x, y) {
  const t = tooltip();
  t.innerHTML = html;
  t.hidden = false;
  const w = t.offsetWidth;
  const h = t.offsetHeight;
  let left = x + 14;
  let top = y + 16;
  if (left + w > window.innerWidth - 8) left = x - w - 14;
  if (top + h > window.innerHeight - 8) top = y - h - 12;
  t.style.left = Math.max(8, left) + 'px';
  t.style.top = Math.max(8, top) + 'px';
}
function ocultarTip() { if (tipEl) tipEl.hidden = true; }
function enlazarTips(root) {
  if (!root) return;
  root.querySelectorAll('[data-tip]').forEach((el) => {
    const show = (ev) => {
      const p = ev.touches ? ev.touches[0] : ev;
      const x = p.clientX ?? el.getBoundingClientRect().left;
      const y = p.clientY ?? el.getBoundingClientRect().bottom;
      mostrarTip(el.getAttribute('data-tip'), x, y);
    };
    el.addEventListener('pointerenter', show);
    el.addEventListener('pointermove', show);
    el.addEventListener('pointerdown', show);
    el.addEventListener('pointerleave', ocultarTip);
    el.addEventListener('focus', () => {
      const r = el.getBoundingClientRect();
      mostrarTip(el.getAttribute('data-tip'), r.left + 8, r.bottom);
    });
    el.addEventListener('blur', ocultarTip);
  });
}
document.addEventListener('pointerdown', (ev) => {
  if (!ev.target.closest('[data-tip]')) ocultarTip();
});
function htmlTip(titulo, detalle) {
  return `<b>${esc(titulo)}</b><span>${esc(detalle)}</span>`;
}
function htmlTendencia(puntos, { aria, formato, vacio, moneda }) {
  const hay = puntos.some((p) => p.valor > 0);
  if (!hay) return `<div class="grafico grafico-vacio"><p class="vacio marco">${esc(vacio)}</p></div>`;
  const w = 640;
  const h = 232;
  const padL = moneda ? 92 : 36;
  const padR = 28;
  const padT = 16;
  const padB = 28;
  const techo = techoLindo(Math.max(...puntos.map((p) => p.valor)));
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const n = puntos.length;
  const xDe = (i) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yDe = (v) => padT + innerH - (v / techo) * innerH;
  const pts = puntos.map((p, i) => ({ ...p, x: xDe(i), y: yDe(p.valor) }));
  const linea = n === 1 ? '' : pathSuave(pts);
  const base = padT + innerH;
  const area = n > 1 ? `${linea} L ${pts[n - 1].x.toFixed(1)} ${base} L ${pts[0].x.toFixed(1)} ${base} Z` : '';
  const ticks = [0, techo / 2, techo];
  const grid = ticks.map((v) => {
    const y = yDe(v);
    const etiqueta = formato(v);
    return `<line x1="${padL}" x2="${w - padR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#ececef" stroke-width="1"></line>
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${esc(etiqueta)}</text>`;
  }).join('');
  const paso = n <= 8 ? 1 : n <= 16 ? 2 : n <= 31 ? 5 : 15;
  const labels = pts.map((p, i) => {
    if (i !== 0 && i !== n - 1 && i % paso !== 0) return '';
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    return `<text class="eje-x" x="${p.x.toFixed(1)}" y="${h - 8}" text-anchor="${anchor}">${esc(p.etiqueta)}</text>`;
  }).join('');
  const slot = n === 1 ? 28 : innerW / (n - 1);
  const marca = pts.map((p) => {
    const tip = htmlTip(p.titulo || p.etiqueta, formato(p.valor));
    const hw = Math.max(12, Math.min(28, slot / 2));
    return `<rect class="hit" tabindex="0" role="img" data-tip="${esc(tip)}" x="${(p.x - hw).toFixed(1)}" y="${padT}" width="${(hw * 2).toFixed(1)}" height="${innerH}"></rect>
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.valor ? 3.5 : 2}"></circle>`;
  }).join('');
  const trazo = linea
    ? `<path class="area" d="${area}"></path><path class="linea" d="${linea}"></path>`
    : '';
  return `<div class="grafico"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}">${grid}${trazo}${marca}${labels}</svg></div>`;
}
function htmlBarras(items, vacio) {
  const lista = (items || []).filter((i) => i && i.n > 0);
  if (!lista.length) return `<div class="bloque-vacio"><p>${esc(vacio)}</p></div>`;
  const total = lista.reduce((s, i) => s + i.n, 0) || 1;
  return `<div class="barras">${lista.map((i) => {
    const pct = Math.round((i.n / total) * 1000) / 10;
    const pctTxt = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
    const ancho = Math.max(4, pct);
    const tip = htmlTip(i.label, `${entero(i.n)} · ${pctTxt}%`);
    return `<div class="barra-fila" tabindex="0" data-tip="${esc(tip)}">
      <span class="barra-nombre">${esc(i.label)}</span>
      <span class="barra-pista" aria-hidden="true"><span style="width:${ancho.toFixed(1)}%"></span></span>
      <span class="barra-num">${esc(entero(i.n))}<small>${esc(pctTxt)}%</small></span>
    </div>`;
  }).join('')}</div>`;
}
function puntosIngresos() {
  const hoy = new Date();
  const puntos = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const inicio = isoHoy(new Date(d.getFullYear(), d.getMonth(), 1));
    const fin = isoHoy(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    let etiqueta = d.toLocaleDateString('es-PE', { month: 'short' }).replace('.', '');
    etiqueta = etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1);
    puntos.push({ inicio, fin, etiqueta, titulo: etiqueta, valor: 0 });
  }
  const ventasMap = ventaPorId();
  const sumar = (fecha, monto) => {
    if (!fecha) return;
    const iso = String(fecha).slice(0, 10);
    const p = puntos.find((x) => iso >= x.inicio && iso <= x.fin);
    if (p) p.valor += Number(monto) || 0;
  };
  for (const v of state.ventas) sumar(v.fecha_venta, v.precio);
  for (const r of state.renovaciones) {
    const lic = state.licencias.find((l) => l.id === r.licencia_id);
    const v = lic && ventasMap.get(lic.venta_id);
    if (v) sumar(r.fecha, r.monto);
  }
  return puntos;
}
function puntosLicencias() {
  const c = { vigentes: 0, pronto: 0, vencidas: 0, suspendidas: 0, revocadas: 0 };
  for (const f of fichas()) {
    if (f.lic.estado === 'revocada') c.revocadas += 1;
    else if (f.lic.estado === 'suspendida') c.suspendidas += 1;
    else if (f.dias != null && f.dias < 0) c.vencidas += 1;
    else if (f.dias != null && f.dias <= 15) c.pronto += 1;
    else c.vigentes += 1;
  }
  return [
    { label: 'Vigentes', n: c.vigentes },
    { label: 'Por vencer', n: c.pronto },
    { label: 'Vencidas', n: c.vencidas },
    { label: 'Suspendidas', n: c.suspendidas },
    { label: 'Revocadas', n: c.revocadas }
  ];
}

function renderInicio() {
  const r = resumen();
  const { pronto, vencidas } = alertas();
  const filas = r.lista.map((f) => `
    <tr>
      <td data-label="App">${esc(f.nombre)}</td>
      <td class="num" data-label="Este mes">${esc(pen(f.mes))}</td>
      <td class="num" data-label="Total">${esc(pen(f.total))}</td>
    </tr>`).join('');
  const bloque = (items, clase, titulo) => {
    if (!items.length) return '';
    return `<h2>${titulo}</h2>` + items.map((f) => `
      <article class="alerta ${clase}">
        <div>
          <b>${esc(f.cli?.nombre || 'Sin cliente')} · ${esc(f.app?.nombre || 'Sin app')}</b>
          <span>${esc(f.lic.clave)} · ${esc(textoDias(f.dias))} · vence ${esc(fechaCorta(f.lic.fecha_vencimiento))}</span>
        </div>
        <button type="button" class="secundario chico" data-ir="${esc(f.lic.clave)}">Ver</button>
      </article>`).join('');
  };
  const vacio = !pronto.length && !vencidas.length
    ? '<p class="vacio">No hay licencias por vencer ni vencidas.</p>' : '';
  const vista = $('#vista-inicio');
  vista.innerHTML = `
    <h1>Inicio</h1>
    <p class="ayuda">Ventas del mes y licencias que vencen pronto.</p>
    <div class="metricas">
      <article class="metrica"><span>${esc(r.etiqueta)}</span><strong>${esc(pen(r.mes))}</strong></article>
      <article class="metrica"><span>Total vendido</span><strong>${esc(pen(r.total))}</strong></article>
    </div>
    <div class="paneles">
      <section class="panel-grafico">
        <h2>Ingresos</h2>
        ${htmlTendencia(puntosIngresos(), {
          aria: 'Ingresos de los últimos 6 meses',
          formato: (v) => pen(v),
          vacio: 'Todavía no hay ingresos en estos meses.',
          moneda: true
        })}
      </section>
      <section class="panel-grafico">
        <h2>Licencias</h2>
        ${htmlBarras(puntosLicencias(), 'Todavía no hay licencias.')}
      </section>
    </div>
    <h2>Por app</h2>
    ${r.lista.length ? `<div class="tabla-wrap"><table class="resp">
      <thead><tr><th>App</th><th class="num">Este mes</th><th class="num">Total</th></tr></thead>
      <tbody>${filas}</tbody>
      <tfoot><tr><td data-label="App"><b>Total</b></td><td class="num" data-label="Este mes"><b>${esc(pen(r.mes))}</b></td><td class="num" data-label="Total"><b>${esc(pen(r.total))}</b></td></tr></tfoot>
    </table></div>` : '<p class="vacio">Todavía no hay ventas ni renovaciones.</p>'}
    ${bloque(vencidas, 'rojo', 'Vencidas')}
    ${bloque(pronto, 'ambar', 'Vencen en 15 días o menos')}
    ${vacio}`;
  vista.querySelectorAll('[data-ir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filtros.texto = btn.getAttribute('data-ir');
      filtros.estado = '';
      filtros.plazo = '';
      if (location.hash !== '#licencias') location.hash = 'licencias';
      else mostrarVista('licencias');
    });
  });
  enlazarTips(vista);
}

function alertas() {
  const pronto = [];
  const vencidas = [];
  for (const f of fichas()) {
    if (f.lic.estado === 'revocada' || f.dias == null) continue;
    if (f.dias < 0) vencidas.push(f);
    else if (f.dias <= 15) pronto.push(f);
  }
  vencidas.sort((a, b) => a.dias - b.dias);
  pronto.sort((a, b) => a.dias - b.dias);
  return { pronto, vencidas };
}

function enlazarModal(modal, cerrar) {
  if (!modal) return;
  modal.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(); });
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrar(); });
  modal.querySelector('.icono-cerrar')?.addEventListener('click', cerrar);
}
function renderApps() {
  const edit = state.editApp;
  const colorGuardado = normalizarColor(edit?.color) || '';
  const colorPicker = colorGuardado || COLOR_APP_DEFECTO;
  const colorHex = edit ? colorGuardado : COLOR_APP_DEFECTO;
  const tarjetas = state.apps.map((a) => `
    <article class="app-card" style="--app-color: ${esc(colorApp(a))}">
      <div class="app-card-franja" aria-hidden="true"></div>
      <div class="app-card-cuerpo">
        <h3>${esc(a.nombre)}</h3>
        <p class="app-card-tipo">${esc(textoTipo(a.tipo))}</p>
        ${htmlPrecioApp(a)}
        ${htmlDescApp(a)}
        <div class="app-card-acciones">
          <button type="button" class="secundario chico" data-editar="${esc(a.id)}">Editar</button>
          <button type="button" class="peligro chico" data-borrar="${esc(a.id)}">Eliminar</button>
        </div>
      </div>
    </article>`).join('');
  $('#vista-apps').innerHTML = `
    <h1>Apps</h1>
    <p class="ayuda">Productos que vendes: APK, web u otro.</p>
    <button type="button" id="abrir-app" class="btn-nuevo">+ Nueva app</button>
    <dialog id="modal-app" class="modal-alta">
    <form id="form-app">
      <div class="modal-head">
        <h2>${edit ? 'Editar app' : 'Nueva app'}</h2>
        <button type="button" class="icono-cerrar" aria-label="Cerrar">×</button>
      </div>
      <label>Nombre <input name="nombre" required value="${esc(edit?.nombre || '')}" autofocus></label>
      <div class="fila-app-datos">
        <label>Tipo
          <select name="tipo">
            <option value="apk" ${!edit || edit.tipo === 'apk' ? 'selected' : ''}>APK</option>
            <option value="web" ${edit?.tipo === 'web' ? 'selected' : ''}>Web</option>
            <option value="otro" ${edit?.tipo === 'otro' ? 'selected' : ''}>Otro</option>
          </select>
        </label>
        <label id="campo-precio-app">Precio (S/) <input name="precio" type="number" min="0" step="0.01" inputmode="decimal" value="${edit && appEsNexora(edit) ? '' : (edit?.precio == null || edit?.precio === '' ? '' : Number(edit.precio))}"></label>
      </div>
      ${htmlPlanesNexoraAuto()}
      <label class="campo-color">Color
        <span class="fila-color">
          <input type="color" name="color_picker" value="${esc(colorPicker)}" aria-label="Elegir color">
          <input name="color" type="text" inputmode="text" spellcheck="false" maxlength="7" placeholder="#2b5cff" value="${esc(colorHex)}" autocomplete="off">
        </span>
      </label>
      <label>Descripción <textarea name="descripcion" rows="3">${esc((edit && appEsNexora(edit) && !String(edit?.descripcion || '').trim() ? DESC_NEXORA : (edit?.descripcion || '')))}</textarea></label>
      <div class="fila-botones">
        <button type="button" id="app-cancelar" class="secundario">Cancelar</button>
        <button type="submit">${edit ? 'Actualizar' : 'Guardar'}</button>
      </div>
    </form>
    </dialog>
    ${state.apps.length ? `<div class="apps-grid">${tarjetas}</div>` : '<p class="vacio">No hay apps.</p>'}`;
  envolverCuerpoModal($('#form-app'));
  enlazarCampoColor($('#form-app'));
  sincronizarCamposNexora($('#form-app'));
  $('#form-app').nombre?.addEventListener('input', () => sincronizarCamposNexora($('#form-app')));
  $('#form-app').addEventListener('submit', guardarApp);
  const cerrarApp = () => { state.editApp = null; renderApps(); };
  enlazarModal($('#modal-app'), cerrarApp);
  $('#abrir-app').addEventListener('click', () => {
    if (state.editApp) { state.editApp = null; renderApps(); }
    abrirModalAlta($('#modal-app'));
  });
  $('#app-cancelar')?.addEventListener('click', cerrarApp);
  $('#vista-apps').querySelectorAll('[data-editar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editApp = state.apps.find((a) => a.id === btn.getAttribute('data-editar')) || null;
      renderApps();
    });
  });
  if (edit) abrirModalAlta($('#modal-app'));
  $('#vista-apps').querySelectorAll('[data-borrar]').forEach((btn) => {
    btn.addEventListener('click', () => borrarApp(btn.getAttribute('data-borrar')));
  });
}

async function guardarApp(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = form.querySelector('[type="submit"]');
  const crudo = form.precio.value.trim();
  const color = normalizarColor(form.color.value);
  if (color === null) {
    mostrarAviso($('#app-msg'), 'El color debe ser un código como #1E3A8A.');
    return;
  }
  const nombre = form.nombre.value.trim();
  const esNexora = /nexora/i.test(nombre);
  const payload = {
    nombre,
    tipo: form.tipo.value,
    descripcion: form.descripcion.value.trim() || null,
    precio: esNexora ? null : (crudo === '' ? null : Number(crudo)),
    color: color || null
  };
  btn.disabled = true;
  try {
    await rpc('admin_guardar_app', {
      p_id: state.editApp?.id || null,
      p_nombre: payload.nombre,
      p_tipo: payload.tipo,
      p_descripcion: payload.descripcion,
      p_precio: payload.precio,
      p_color: payload.color
    });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  } finally {
    btn.disabled = false;
  }
  state.editApp = null;
  await recargar();
}

async function borrarApp(id) {
  const app = state.apps.find((a) => a.id === id);
  if (!confirm(`¿Eliminar ${app?.nombre || 'esta app'}?`)) return;
  try {
    await rpc('admin_eliminar_app', { p_id: id });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  }
  if (state.editApp?.id === id) state.editApp = null;
  await recargar();
}

function renderClientes() {
  const edit = state.editCliente;
  const lista = filtroClienteApp
    ? state.clientes.filter((c) => appsDeCliente(c.id).some((a) => a.id === filtroClienteApp))
    : state.clientes;
  const filas = lista.map((c) => {
    const apps = appsDeCliente(c.id);
    return `
    <tr>
      <td data-label="Nombre"><button type="button" class="nombre-cli" data-ficha="${esc(c.id)}">${esc(c.nombre)}</button></td>
      <td data-label="Apps">${chipsApps(apps)}</td>
      <td data-label="Documento">${celdaOpcional(c.documento, 'Sin documento')}</td>
      <td data-label="Teléfono">${celdaOpcional(c.telefono, 'Sin teléfono')}</td>
      <td data-label="Correo">${celdaOpcional(c.email, 'Sin correo')}</td>
      <td class="acciones" data-label="">
        <button type="button" class="secundario chico" data-editar="${esc(c.id)}">Editar</button>
        <button type="button" class="peligro chico" data-borrar="${esc(c.id)}">Eliminar</button>
      </td>
    </tr>`;
  }).join('');
  const filtrosApp = [
    `<button type="button" data-app="" aria-pressed="${filtroClienteApp ? 'false' : 'true'}">Todas</button>`,
    ...state.apps.map((a) => `<button type="button" data-app="${esc(a.id)}" aria-pressed="${filtroClienteApp === a.id ? 'true' : 'false'}">${esc(a.nombre)}</button>`)
  ].join('');
  let vacio = '';
  if (!state.clientes.length) vacio = '<p class="vacio">No hay clientes.</p>';
  else if (!lista.length) vacio = '<p class="vacio">No hay clientes de esa app.</p>';
  $('#vista-clientes').innerHTML = `
    <h1>Clientes</h1>
    <p class="ayuda">Una ficha por persona. Si compra otra app, se suma a la misma ficha.</p>
    <button type="button" id="abrir-cliente" class="btn-nuevo">+ Nuevo cliente</button>
    <dialog id="modal-cliente" class="modal-alta">
    <form id="form-cliente">
      <div class="modal-head">
        <h2>${edit ? 'Editar cliente' : 'Nuevo cliente'}</h2>
        <button type="button" class="icono-cerrar" aria-label="Cerrar">×</button>
      </div>
      <div class="grid-2">
        <label class="ancho">Nombre <input name="nombre" required value="${esc(edit?.nombre || '')}" autofocus></label>
        <label>Documento <input name="documento" value="${esc(edit?.documento || '')}"></label>
        <label>Teléfono <input name="telefono" value="${esc(edit?.telefono || '')}"></label>
        <label>Correo <input name="email" type="email" value="${esc(edit?.email || '')}"></label>
        <label class="ancho">Notas <textarea name="notas">${esc(edit?.notas || '')}</textarea></label>
      </div>
      <div class="fila-botones">
        <button type="button" id="cliente-cancelar" class="secundario">Cancelar</button>
        <button type="submit">${edit ? 'Actualizar' : 'Guardar'}</button>
      </div>
    </form>
    </dialog>
    <div class="filtro-apps" role="group" aria-label="Filtrar por app">${filtrosApp}</div>
    ${lista.length ? `<div class="tabla-wrap"><table class="resp">
      <thead><tr><th>Nombre</th><th>Apps</th><th>Documento</th><th>Teléfono</th><th>Correo</th><th></th></tr></thead>
      <tbody>${filas}</tbody>
    </table></div>` : vacio}`;
  envolverCuerpoModal($('#form-cliente'));
  $('#form-cliente').addEventListener('submit', guardarCliente);
  const cerrarCliente = () => { state.editCliente = null; renderClientes(); };
  enlazarModal($('#modal-cliente'), cerrarCliente);
  $('#abrir-cliente').addEventListener('click', () => {
    if (state.editCliente) { state.editCliente = null; renderClientes(); }
    abrirModalAlta($('#modal-cliente'));
  });
  $('#cliente-cancelar')?.addEventListener('click', cerrarCliente);
  $('#vista-clientes').querySelectorAll('[data-editar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editCliente = state.clientes.find((c) => c.id === btn.getAttribute('data-editar')) || null;
      renderClientes();
    });
  });
  if (edit) abrirModalAlta($('#modal-cliente'));
  $('#vista-clientes').querySelectorAll('[data-borrar]').forEach((btn) => {
    btn.addEventListener('click', () => borrarCliente(btn.getAttribute('data-borrar')));
  });
  $('#vista-clientes').querySelectorAll('[data-ficha]').forEach((btn) => {
    btn.addEventListener('click', () => abrirFichaCliente(btn.getAttribute('data-ficha')));
  });
  $('#vista-clientes').querySelectorAll('.filtro-apps [data-app]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filtroClienteApp = btn.getAttribute('data-app') || '';
      renderClientes();
    });
  });
}

function abrirFichaCliente(id) {
  const c = state.clientes.find((x) => x.id === id);
  if (!c) { fichaClienteId = null; return; }
  fichaClienteId = id;
  const apps = appsDeCliente(id);
  const vacioFicha = { Documento: 'Sin documento', Teléfono: 'Sin teléfono', Correo: 'Sin correo' };
  const dato = (k, v) => `<div><dt>${k}</dt><dd>${celdaOpcional(v, vacioFicha[k] || '')}</dd></div>`;
  const bloques = (apps.length ? apps : []).map((app) => {
    const lics = fichasDeCliente(id, app.id);
    const items = lics.length ? lics.map((f) => {
      const plan = appUsaPlanes(f.v.app_id)
        ? `<p><b>Plan</b><br>${esc(textoPlan(f.lic.plan, f.v.app_id))}${planPorId(f.lic.plan, f.v.app_id) ? ` · ${esc(pen(planPorId(f.lic.plan, f.v.app_id).precio))} al mes` : ''}</p>`
        : '';
      const renovar = f.lic.estado === 'revocada' ? '' : `<button type="button" class="chico" data-renovar="${esc(f.lic.id)}">Renovar</button>`;
      const suspender = f.lic.estado === 'activa' ? `<button type="button" class="secundario chico" data-suspender="${esc(f.lic.id)}">Suspender</button>` : '';
      const reactivar = f.lic.estado === 'suspendida' ? `<button type="button" class="secundario chico" data-reactivar="${esc(f.lic.id)}">Reactivar</button>` : '';
      const revocar = f.lic.estado === 'revocada' ? '' : `<button type="button" class="peligro chico" data-revocar="${esc(f.lic.id)}">Revocar</button>`;
      const planBtn = appUsaPlanes(f.v.app_id) && f.lic.estado !== 'revocada'
        ? `<button type="button" class="secundario chico" data-plan="${esc(f.lic.id)}">Plan</button>`
        : '';
      return `<article class="ficha-lic">
        <p class="mono">${esc(f.lic.clave)} <button type="button" class="secundario chico" data-copiar="${esc(f.lic.clave)}">Copiar</button></p>
        ${plan}
        <p><b>Estado</b><br><span class="badge ${esc(f.lic.estado)}">${esc(textoEstado(f.lic.estado))}</span></p>
        <p><b>Inicio</b><br>${esc(fechaCorta(f.lic.fecha_inicio))}</p>
        <p><b>Vencimiento</b><br>${esc(f.lic.fecha_vencimiento ? fechaCorta(f.lic.fecha_vencimiento) : 'Sin vencimiento')} · ${esc(textoDias(f.dias))}</p>
        <p><b>Cuenta</b><br>${esc(textoCuenta(f.lic))}</p>
        <div class="acciones">${planBtn}${renovar}${suspender}${reactivar}${revocar}</div>
      </article>`;
    }).join('') : '<p class="vacio">No hay licencias de esta app.</p>';
    return `<section class="ficha-app"><h3>${esc(app.nombre)}</h3>${items}</section>`;
  }).join('') || '<p class="vacio">Todavía no tiene una app.</p>';
  abrirDialogo({
    titulo: c.nombre,
    ancho: true,
    cuerpo: `<dl class="ficha-datos">
      ${dato('Documento', c.documento)}
      ${dato('Teléfono', c.telefono)}
      ${dato('Correo', c.email)}
      ${c.notas ? dato('Notas', c.notas) : ''}
    </dl>
    ${bloques}`,
    cancelar: 'Cerrar',
    ocultarOk: true,
    onCerrar: () => { fichaClienteId = null; }
  });
  const root = $('#dialogo-cuerpo');
  root.querySelectorAll('[data-copiar]').forEach((btn) => {
    btn.addEventListener('click', () => copiar(btn.getAttribute('data-copiar'), btn));
  });
  root.querySelectorAll('[data-plan]').forEach((btn) => {
    btn.addEventListener('click', () => abrirPlan(btn.getAttribute('data-plan')));
  });
  root.querySelectorAll('[data-renovar]').forEach((btn) => {
    btn.addEventListener('click', () => abrirRenovar(btn.getAttribute('data-renovar')));
  });
  root.querySelectorAll('[data-suspender]').forEach((btn) => {
    btn.addEventListener('click', () => cambiarEstado(btn.getAttribute('data-suspender'), 'suspendida'));
  });
  root.querySelectorAll('[data-reactivar]').forEach((btn) => {
    btn.addEventListener('click', () => cambiarEstado(btn.getAttribute('data-reactivar'), 'activa'));
  });
  root.querySelectorAll('[data-revocar]').forEach((btn) => {
    btn.addEventListener('click', () => cambiarEstado(btn.getAttribute('data-revocar'), 'revocada'));
  });
}

async function guardarCliente(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = form.querySelector('[type="submit"]');
  const limpio = (name) => form[name].value.trim() || null;
  const payload = {
    nombre: form.nombre.value.trim(),
    documento: limpio('documento'),
    telefono: limpio('telefono'),
    email: limpio('email'),
    notas: limpio('notas')
  };
  btn.disabled = true;
  try {
    await rpc('admin_guardar_cliente', {
      p_id: state.editCliente?.id || null,
      p_nombre: payload.nombre,
      p_documento: payload.documento,
      p_telefono: payload.telefono,
      p_email: payload.email,
      p_notas: payload.notas
    });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  } finally {
    btn.disabled = false;
  }
  state.editCliente = null;
  await recargar();
}

async function borrarCliente(id) {
  const c = state.clientes.find((x) => x.id === id);
  if (!confirm(`¿Eliminar a ${c?.nombre || 'este cliente'}?`)) return;
  try {
    await rpc('admin_eliminar_cliente', { p_id: id });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  }
  if (state.editCliente?.id === id) state.editCliente = null;
  await recargar();
}

function renderVenta() {
  const listo = state.apps.length > 0 && state.clientes.length > 0;
  const apps = state.apps.map((a) => `<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('');
  const clientes = state.clientes.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('');
  const appInicial = state.apps[0];
  const conPlanInicial = appInicial ? appUsaPlanes(appInicial.id) : false;
  const planDefInicial = appInicial ? planInicialDeApp(appInicial.id) : 'bodega';
  const sugInicial = appInicial
    ? sugeridoPrecioApp(appInicial.id, { planId: planDefInicial, duracion: '1' })
    : { monto: null, etiqueta: 'Precio de la app', mostrarApp: false };
  const montoInicial = sugInicial.monto;
  $('#vista-venta').innerHTML = `
    <h1>Nueva venta</h1>
    <p class="ayuda">Elige app, cliente y tipo de venta. Al guardar se crea la clave para copiar.</p>
    ${listo ? '' : '<div class="aviso-vacio"><p><b>Antes de vender, crea un cliente.</b></p><p>También hace falta una app. El formulario aparece cuando existan las dos.</p><a href="#clientes">Ir a Clientes</a></div>'}
    <div class="venta-layout" ${listo ? '' : 'hidden'}>
    <form id="form-venta" class="tarjeta">
      <div class="fila-venta-datos">
        <label>App que vendes <select name="app_id" required>${apps}</select></label>
        <label>Cliente <select name="cliente_id" required>${clientes}</select></label>
      </div>
      <fieldset>
        <legend>Tipo de venta</legend>
        <div class="opciones">
          <label><input type="radio" name="modalidad" value="licencia" checked> Licencia con vencimiento</label>
          <label><input type="radio" name="modalidad" value="venta_total"> Venta total, sin vencimiento</label>
        </div>
      </fieldset>
      <p id="ayuda-modalidad" class="ayuda">La licencia vence y después se puede renovar.</p>
      <div id="bloque-plan-venta" ${conPlanInicial ? '' : 'hidden'}>
        ${radiosPlan('plan-venta', planDefInicial, false, appInicial?.id)}
      </div>
      <div id="bloque-duracion">
        <fieldset>
          <legend>¿Por cuánto tiempo?</legend>
          <div class="opciones">
            ${htmlDuracion('duracion', [['fecha', 'Elegir fecha']])}
          </div>
        </fieldset>
        <label id="campo-fecha">Fecha de vencimiento <input type="date" name="fecha_vencimiento"></label>
      </div>
      <label>Precio en soles <input name="precio" type="number" min="0" step="0.01" inputmode="decimal" required placeholder="Escribe el precio" value="${montoInicial != null ? Number(montoInicial).toFixed(2) : ''}"></label>
      <p id="venta-sugerido" class="ayuda nota-precio" hidden></p>
      <button type="button" id="usar-sugerido" class="enlace-sugerido" hidden>Usar precio sugerido</button>
      <label>Fecha de la venta <input name="fecha_venta" type="date" required></label>
      <label>Notas, opcional <textarea name="notas" rows="2" placeholder="Algo que quieras recordar de esta venta"></textarea></label>
    </form>
    <aside class="venta-resumen" aria-live="polite">
      <h2>Resumen</h2>
      <dl>
        <div><dt>App</dt><dd id="res-app">—</dd></div>
        <div><dt>Cliente</dt><dd id="res-cli">—</dd></div>
        <div><dt>Modalidad</dt><dd id="res-mod">—</dd></div>
        <div><dt>Fecha de vencimiento</dt><dd id="res-vence">—</dd></div>
      </dl>
      <div class="res-total">
        <span>Total</span>
        <strong id="res-total">—</strong>
      </div>
      <button type="submit" form="form-venta">Guardar y generar clave</button>
    </aside>
    </div>`;
  const form = $('#form-venta');
  if (!form) return;
  form.fecha_venta.value = isoHoy();
  const inputPrecio = form.precio;
  const nota = $('#venta-sugerido');
  const linkSug = $('#usar-sugerido');
  const cajaPlan = $('#bloque-plan-venta');
  let tocado = false;
  inputPrecio.addEventListener('input', () => { tocado = true; });
  const duracionActual = () => (form.modalidad.value === 'venta_total' ? 'total' : form.duracion.value);
  const sugerido = () => sugeridoPrecioApp(form.app_id.value, {
    planId: form.querySelector('input[name="plan-venta"]:checked')?.value,
    duracion: duracionActual()
  });
  const sync = () => {
    const total = form.modalidad.value === 'venta_total';
    $('#bloque-duracion').hidden = total;
    $('#ayuda-modalidad').textContent = total
      ? 'La venta total no vence. Igual se genera una clave.'
      : 'La licencia vence y después se puede renovar.';
    const porFecha = form.duracion.value === 'fecha';
    $('#campo-fecha').hidden = total || !porFecha;
    form.fecha_vencimiento.required = !total && porFecha;
    if (cajaPlan) cajaPlan.hidden = !appUsaPlanes(form.app_id.value);
  };
  const pintarNota = () => {
    const sug = sugerido();
    const escrito = precioEscrito(inputPrecio.value);
    const difiere = tocado && sug.monto != null && !mismoMonto(escrito, sug.monto);
    if (linkSug) linkSug.hidden = !difiere;
    if (!nota) return;
    if (difiere) {
      nota.hidden = false;
      nota.textContent = sug.texto || `${sug.etiqueta}: ${pen(sug.monto)}`;
      return;
    }
    if (sug.monto == null && sug.texto) {
      nota.hidden = false;
      nota.textContent = sug.texto;
      return;
    }
    nota.hidden = true;
    nota.textContent = '';
  };
  const pintarResumen = () => {
    const app = state.apps.find((a) => a.id === form.app_id.value);
    const cli = state.clientes.find((c) => c.id === form.cliente_id.value);
    const totalVenta = form.modalidad.value === 'venta_total';
    const planId = form.querySelector('input[name="plan-venta"]:checked')?.value;
    const plan = appUsaPlanes(form.app_id.value) ? planPorId(planId, form.app_id.value) : null;
    let mod = totalVenta ? 'Venta total' : 'Licencia';
    if (!totalVenta && form.duracion.value !== 'fecha') {
      const m = Number(form.duracion.value);
      mod += ` · ${m} ${m === 1 ? 'mes' : 'meses'}`;
    } else if (!totalVenta) mod += ' · fecha elegida';
    if (plan) mod += ` · ${plan.nombre}`;
    let vence = 'Sin vencimiento';
    if (!totalVenta) {
      const fechaVenta = form.fecha_venta.value || isoHoy();
      if (form.duracion.value === 'fecha') vence = form.fecha_vencimiento.value ? fechaCorta(form.fecha_vencimiento.value) : 'Elige una fecha';
      else vence = fechaCorta(sumarMeses(fechaVenta, Number(form.duracion.value) || 1));
    }
    const monto = precioEscrito(inputPrecio.value);
    $('#res-app').textContent = app?.nombre || '—';
    $('#res-cli').textContent = cli?.nombre || '—';
    $('#res-mod').textContent = mod;
    $('#res-vence').textContent = vence;
    $('#res-total').textContent = monto == null ? '—' : pen(monto);
  };
  const refrescarPrecio = () => {
    const sug = sugerido();
    if (!tocado) inputPrecio.value = sug.monto != null ? Number(sug.monto).toFixed(2) : '';
    pintarNota();
    pintarResumen();
  };
  linkSug?.addEventListener('click', () => {
    tocado = false;
    refrescarPrecio();
  });
  form.addEventListener('input', () => { pintarNota(); pintarResumen(); });
  form.addEventListener('change', (e) => {
    const n = e.target.name;
    if (n === 'app_id') {
      tocado = false;
      if (cajaPlan && appUsaPlanes(form.app_id.value)) {
        cajaPlan.innerHTML = radiosPlan('plan-venta', planInicialDeApp(form.app_id.value), false, form.app_id.value);
      }
    }
    if (n === 'modalidad' || n === 'duracion' || n === 'app_id') sync();
    if (n === 'app_id' || n === 'plan-venta' || n === 'duracion' || n === 'modalidad') refrescarPrecio();
    else { pintarNota(); pintarResumen(); }
  });
  form.addEventListener('submit', guardarVenta);
  sync();
  refrescarPrecio();
}

async function guardarVenta(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = form.querySelector('[type="submit"]') || document.querySelector('button[form="form-venta"]');
  const modalidad = form.modalidad.value;
  const fecha = form.fecha_venta.value;
  let vencimiento = null;
  if (modalidad === 'licencia') {
    vencimiento = form.duracion.value === 'fecha'
      ? form.fecha_vencimiento.value
      : sumarMeses(fecha, Number(form.duracion.value));
    if (!vencimiento || vencimiento < fecha) {
      mostrarAviso($('#app-msg'), 'La fecha de vencimiento tiene que ser igual o posterior a la venta.');
      return;
    }
  }
  const precio = precioEscrito(form.precio.value);
  if (precio == null) {
    mostrarAviso($('#app-msg'), ERRORES.falta_precio);
    return;
  }
  btn.disabled = true;
  mostrarAviso($('#app-msg'), '');
  const conPlan = appUsaPlanes(form.app_id.value);
  const plan = conPlan ? (form.querySelector('input[name="plan-venta"]:checked')?.value || planInicialDeApp(form.app_id.value)) : null;
  let creada;
  try {
    creada = await rpc('admin_registrar_venta', {
      p_app_id: form.app_id.value,
      p_cliente_id: form.cliente_id.value,
      p_modalidad: modalidad,
      p_precio: precio,
      p_moneda: 'PEN',
      p_fecha_venta: fecha,
      p_fecha_vencimiento: vencimiento,
      p_plan: plan,
      p_notas: form.notas.value.trim() || null
    });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  } finally {
    btn.disabled = false;
  }
  await recargar();
  mostrarClave(creada.clave);
}

function nombreRegistro(r) {
  return `${r.nombres || ''} ${r.apellidos || ''}`.trim();
}
function fechaRegistro(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return fechaCorta(isoHoy(d));
}
function textoEstadoRegistro(e) {
  if (e === 'activo') return 'Activo';
  if (e === 'rechazado') return 'Rechazado';
  return 'Pendiente de activar';
}
function pintarBadge() {
  const n = state.registros.filter((r) => r.estado === 'pendiente').length;
  const b = $('#badge-registros');
  if (!b) return;
  b.hidden = false;
  b.textContent = String(n);
  b.classList.toggle('cero', n === 0);
}
function toast(texto) {
  const caja = $('#toasts');
  if (!caja) return;
  const el = document.createElement('p');
  el.className = 'toast';
  el.textContent = texto;
  caja.appendChild(el);
  setTimeout(() => el.remove(), 6000);
}
function sonarAviso() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gan = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gan.gain.setValueAtTime(0.0001, ctx.currentTime);
    gan.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    gan.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gan);
    gan.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => ctx.close(), 500);
  } catch { /* el navegador bloqueó el audio */ }
}
function avisarRegistro(r) {
  const nombre = nombreRegistro(r);
  const texto = `Nuevo registro: ${nombre}${r.negocio ? ` · ${r.negocio}` : ''} (${r.email})`;
  toast(texto);
  sonarAviso();
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('Nuevo registro', { body: `${nombre} (${r.email})` }); } catch { /* sin permiso */ }
  }
}
function pintarAvisos() {
  const b = $('#btn-avisos');
  if (!b) return;
  b.hidden = !('Notification' in window) || Notification.permission !== 'default';
}
function escucharRegistros() {
  if (canalRegistros) return;
  canalRegistros = sb.channel('registros-insert')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'registros' }, (payload) => {
      const row = payload.new;
      if (!row || state.registros.some((r) => r.id === row.id)) return;
      state.registros.unshift(row);
      pintarBadge();
      avisarRegistro(row);
      if (vista === 'registros') {
        vistaPintada = '';
        mostrarVista('registros', true);
      }
    })
    .subscribe();
}
function dejarRegistros() {
  if (!canalRegistros) return;
  sb.removeChannel(canalRegistros);
  canalRegistros = null;
}
async function marcarVistos() {
  if (!state.registros.some((r) => !r.visto)) return;
  try {
    await rpc('admin_marcar_registros_vistos');
  } catch {
    return;
  }
  state.registros.forEach((r) => { r.visto = true; });
}
function renderRegistros() {
  const items = state.registros.filter((r) => (filtroReg === 'todos' || r.estado === filtroReg) && (!filtroRegApp || r.app_id === filtroRegApp));
  const apps = appPorId();
  const appsConRegistro = state.apps.filter((a) => state.registros.some((r) => r.app_id === a.id));
  const filas = items.map((r) => {
    const acciones = r.estado === 'pendiente'
      ? `<button type="button" class="chico" data-activar="${esc(r.id)}">Activar licencia</button><button type="button" class="peligro chico" data-rechazar="${esc(r.id)}">Rechazar</button>`
      : '';
    return `<tr>
      <td data-label="Nombre">${esc(nombreRegistro(r))}${r.negocio ? `<br><span class="ayuda">${esc(r.negocio)}</span>` : ''}</td>
      <td data-label="Documento">${r.documento ? `${esc(r.tipo_doc)} ${esc(r.documento)}` : celdaOpcional('', 'Sin documento')}</td>
      <td data-label="Correo">${esc(mostrarCorreo(r.email))}</td>
      <td data-label="Celular">${celdaOpcional(r.telefono, 'Sin celular')}</td>
      <td data-label="App">${celdaOpcional(apps.get(r.app_id)?.nombre, 'Sin app')}</td>
      <td data-label="Plan">${r.plan ? `${esc(textoPlan(r.plan, r.app_id))} · ${esc(pen(planPorId(r.plan, r.app_id)?.precio))}` : celdaOpcional('', '—')}</td>
      <td data-label="Fecha">${esc(fechaRegistro(r.created_at))}</td>
      <td data-label="Estado">${esc(textoEstadoRegistro(r.estado))}</td>
      <td class="acciones" data-label="">${acciones}</td>
    </tr>`;
  }).join('');
  $('#vista-registros').innerHTML = `
    <h1>Registros</h1>
    <p class="ayuda">Altas que llegan desde las apps. Los pendientes todavía no tienen licencia.</p>
    <div class="filtros">
      <select id="f-reg">
        <option value="pendiente">Pendientes de activar</option>
        <option value="activo">Activos</option>
        <option value="todos">Todos</option>
      </select>
      <select id="f-reg-app" aria-label="App">
        <option value="">Todas las apps</option>
        ${appsConRegistro.map((a) => `<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('')}
      </select>
    </div>
    ${filas ? `<div class="tabla-wrap"><table class="resp">
      <thead><tr><th>Nombre</th><th>Documento</th><th>Correo</th><th>Celular</th><th>App</th><th>Plan</th><th>Fecha</th><th>Estado</th><th></th></tr></thead>
      <tbody>${filas}</tbody>
    </table></div>` : '<p class="vacio">No hay registros en este filtro.</p>'}`;
  $('#f-reg').value = filtroReg;
  $('#f-reg-app').value = filtroRegApp;
  $('#f-reg-app').addEventListener('change', () => {
    filtroRegApp = $('#f-reg-app').value;
    renderRegistros();
  });
  $('#f-reg').addEventListener('change', () => {
    filtroReg = $('#f-reg').value;
    renderRegistros();
  });
  $('#vista-registros').querySelectorAll('[data-activar]').forEach((btn) => {
    btn.addEventListener('click', () => abrirActivar(btn.getAttribute('data-activar')));
  });
  $('#vista-registros').querySelectorAll('[data-rechazar]').forEach((btn) => {
    btn.addEventListener('click', () => rechazarRegistro(btn.getAttribute('data-rechazar')));
  });
}
function abrirActivar(id) {
  const r = state.registros.find((x) => x.id === id);
  if (!r) return;
  const hoy = isoHoy();
  const conPlan = appUsaPlanes(r.app_id);
  const montoApp = montoPrecioApp(r.app_id);
  const planReg = planPorId(r.plan, r.app_id) ? r.plan : planInicialDeApp(r.app_id);
  const montoInicial = conPlan ? planPorId(planReg, r.app_id).precio : montoApp;
  const etiqueta = conPlan ? 'Precio del plan' : 'Precio de la app';
  abrirDialogo({
    titulo: 'Activar licencia',
    ok: 'Activar',
    cuerpo: `<p>${esc(nombreRegistro(r))} · ${esc(r.email)}${r.negocio ? `<br>${esc(r.negocio)}` : ''}${r.telefono ? ` · ${esc(r.telefono)}` : ''}</p>
      ${conPlan && r.plan ? `<p class="ayuda">Plan que eligió: ${esc(textoPlan(r.plan, r.app_id))}. ${appEsProcesa(r.app_id) ? 'Al activar, se genera la clave para copiar y enviársela al usuario de PROCESA.' : `Al activar, ${appEsNayku(r.app_id) ? 'su restaurante NAYKU se crea solo' : 'su tienda NEXORA se crea sola'} y su pantalla de pago pasa a la app.`}</p>` : ''}
      ${conPlan ? radiosPlan('plan-reg', planReg, false, r.app_id) : ''}
      <fieldset>
        <legend>Duración</legend>
        <div class="opciones">
          ${htmlDuracion('dur-reg', [['total', 'Venta total, sin vencimiento']])}
        </div>
      </fieldset>
      ${htmlOpcionesPrecio('precio-reg', { monto: montoInicial, etiqueta, mostrarApp: conPlan })}
      <div class="grid-2">
        <label>Precio <input id="reg-precio" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Escribe el precio" value="${montoInicial != null ? Number(montoInicial).toFixed(2) : ''}" required></label>
        <label>Moneda <select id="reg-moneda"><option value="PEN" selected>PEN</option></select></label>
        <label>Inicio <input id="reg-inicio" type="date" value="${hoy}" required></label>
      </div>
      <p id="reg-sugerido" class="ayuda" hidden></p>`,
    onOk: async () => {
      const elegida = document.querySelector('input[name="dur-reg"]:checked');
      const duracion = elegida ? elegida.value : '1';
      const fecha = $('#reg-inicio').value || hoy;
      const precio = precioEscrito($('#reg-precio').value);
      if (precio == null) throw errorLocal(ERRORES.falta_precio);
      const moneda = $('#reg-moneda').value || 'PEN';
      const plan = conPlan ? (document.querySelector('input[name="plan-reg"]:checked')?.value || planInicialDeApp(r.app_id)) : null;
      const clave = await activarRegistro(r, { duracion, precio, moneda, fecha, plan });
      setTimeout(() => mostrarClave(clave), 0);
    }
  });
  enlazarPrecioActivar(r.app_id, conPlan);
}
// Precio sugerido: app, o plan × meses en NEXORA. Si Daniel escribe otro precio, se respeta.
function enlazarPrecioActivar(appId, conPlan) {
  const input = $('#reg-precio');
  const nota = $('#reg-sugerido');
  const root = $('#dialogo-cuerpo');
  if (!input || !root) return;
  let tocado = false;
  input.addEventListener('input', () => {
    tocado = true;
    const radio = root.querySelector('input[name="precio-reg"]');
    if (radio) radio.checked = false;
  });
  const sugerido = () => {
    const planId = document.querySelector('input[name="plan-reg"]:checked')?.value;
    const dur = document.querySelector('input[name="dur-reg"]:checked')?.value || '1';
    return sugeridoPrecioApp(appId, { planId, duracion: dur });
  };
  const refrescar = (porChip) => {
    const sug = sugerido();
    const caja = root.querySelector('[data-ops-precio="precio-reg"]');
    if (porChip) tocado = false;
    pintarOpcionesPrecio(caja, 'precio-reg', {
      monto: sug.monto,
      etiqueta: sug.etiqueta,
      marcar: !tocado && sug.monto != null
    });
    if (nota) {
      nota.hidden = !sug.texto;
      nota.textContent = sug.texto || '';
    }
    if (!tocado) input.value = sug.monto != null ? Number(sug.monto).toFixed(2) : '';
  };
  root.addEventListener('change', (e) => {
    const n = e.target.name;
    if (n === 'precio-reg') refrescar(true);
    else if (n === 'plan-reg' || n === 'dur-reg') refrescar(false);
  });
  refrescar(false);
}
async function activarRegistro(r, { duracion, precio, moneda, fecha, plan }) {
  const total = duracion === 'total';
  const meses = total ? null : Number(duracion);
  const data = await rpc('admin_aprobar_registro', {
    p_registro_id: r.id,
    p_meses: meses,
    p_precio: precio,
    p_moneda: moneda || 'PEN',
    p_fecha_inicio: fecha,
    p_plan: plan
  });
  await recargar();
  return data.clave;
}
async function rechazarRegistro(id) {
  const r = state.registros.find((x) => x.id === id);
  if (!r) return;
  if (!confirm(`¿Rechazar el registro de ${nombreRegistro(r)}?`)) return;
  try {
    await rpc('admin_rechazar_registro', { p_registro_id: id });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  }
  await recargar();
}

function mostrarClave(clave) {
  abrirDialogo({
    titulo: 'Licencia creada',
    cuerpo: `<p>Guarda esta clave. También queda en Licencias.</p><p class="clave-box" id="clave-nueva">${esc(clave)}</p><button type="button" id="btn-copiar-clave">Copiar</button>`,
    cancelar: 'Cerrar',
    ocultarOk: true
  });
  $('#btn-copiar-clave').addEventListener('click', () => copiar(clave, $('#btn-copiar-clave')));
}


const ETIQUETAS_SECCION = {
  inicio: 'Inicio',
  apps: 'Apps',
  procesa: 'PROCESA',
  nexora: 'NEXORA',
  cortostudio: 'CortoStudio',
  misfinanzas: 'Mis Finanzas',
  shortmaker: 'ShortMaker',
  mision: 'Misión',
  instituciones: 'Instituciones',
  contacto: 'Contacto',
  'privacidad-procesa': 'Privacidad de PROCESA',
  'privacidad-nexora': 'Privacidad de NEXORA',
  'privacidad-cortostudio': 'Privacidad de CortoStudio',
  'privacidad-misfinanzas': 'Privacidad de Mis Finanzas',
  'privacidad-shortmaker': 'Privacidad de ShortMaker'
};

const APP_DE_SECCION = {
  inicio: 'Página Rouje',
  apps: 'Página Rouje',
  mision: 'Página Rouje',
  instituciones: 'Página Rouje',
  contacto: 'Página Rouje',
  nexora: 'NEXORA',
  'privacidad-nexora': 'NEXORA',
  procesa: 'PROCESA',
  'privacidad-procesa': 'PROCESA',
  cortostudio: 'CortoStudio',
  'privacidad-cortostudio': 'CortoStudio',
  misfinanzas: 'Mis Finanzas',
  'privacidad-misfinanzas': 'Mis Finanzas',
  shortmaker: 'ShortMaker',
  'privacidad-shortmaker': 'ShortMaker'
};
const ORDEN_APPS = ['Página Rouje', 'NEXORA', 'PROCESA', 'CortoStudio', 'Mis Finanzas', 'ShortMaker'];

let nombresPaises = null;
function nombrePais(codigo) {
  const c = String(codigo || '').toUpperCase();
  if (!c) return 'Desconocido';
  try {
    if (!nombresPaises) nombresPaises = new Intl.DisplayNames(['es'], { type: 'region' });
    return nombresPaises.of(c) || c;
  } catch {
    return c;
  }
}

function sumarDias(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoHoy(new Date(y, m - 1, d + n));
}

let cacheVisitas = null;
let visitaToken = 0;

function esRuidoServidor(pais) {
  const p = String(pais || '').trim().toUpperCase();
  return !p || p === 'US' || p === 'USA' || p === 'DESCONOCIDO';
}
function sumaVisitas(filas, desde, hasta) {
  let n = 0;
  for (const f of filas) {
    const dia = String(f.dia).slice(0, 10);
    if (dia >= desde && dia <= hasta) n += Number(f.vistas) || 0;
  }
  return n;
}
const NOMBRES_ORIGEN = {
  tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp',
  youtube: 'YouTube', google: 'Google', directo: 'Directo'
};
const NOMBRES_DISP = { android: 'Android', iphone: 'iPhone', ipad: 'iPad', pc: 'PC' };
const NOMBRES_CLIC = {
  'abrir-nexora': 'Abrir NEXORA',
  'descargar-procesa': 'Descargar APK',
  'descargar-ingresa': 'Descargar Ingresa',
  whatsapp: 'WhatsApp',
  escribenos: 'Escríbenos',
  contacto: 'Contacto'
};
function etiquetaMetrica(tipo, valor) {
  const v = String(valor || '');
  if (tipo === 'origen') return NOMBRES_ORIGEN[v] || v;
  if (tipo === 'dispositivo') return NOMBRES_DISP[v] || v;
  if (tipo === 'clic') return NOMBRES_CLIC[v] || v;
  if (tipo === 'seccion') return ETIQUETAS_SECCION[v] || v;
  return v;
}
function agruparMetrica(filas, tipo) {
  const map = new Map();
  for (const f of filas || []) {
    if (f.tipo !== tipo) continue;
    const valor = String(f.valor || '').trim();
    if (!valor) continue;
    map.set(valor, (map.get(valor) || 0) + (Number(f.cantidad) || 0));
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || etiquetaMetrica(tipo, a[0]).localeCompare(etiquetaMetrica(tipo, b[0]), 'es'))
    .map(([valor, n]) => ({ label: etiquetaMetrica(tipo, valor), n }));
}

function renderVisitas() {
  const sec = $('#vista-visitas');
  const periodos = [7, 30, 90].map((n) =>
    `<button type="button" data-dias="${n}" aria-pressed="${periodoVisitas === n ? 'true' : 'false'}">${n} días</button>`
  ).join('');
  cacheVisitas = null;
  sec.innerHTML = `
    <div class="vis-top">
      <div class="vis-title-group">
        <h1>Visitas</h1>
        <p class="vis-sub">Aperturas en la web de Rouje Technologies · anónimas</p>
      </div>
      <div class="vis-controls">
        <div class="vis-seg" id="periodo-visitas" role="group" aria-label="Periodo">${periodos}</div>
        <button type="button" id="btn-refrescar-visitas" class="secundario chico vis-refresh" aria-label="Actualizar visitas" title="Actualizar">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/></svg>
          <span>Actualizar</span>
        </button>
      </div>
    </div>
    <div id="cuerpo-visitas"><p class="vacio">Cargando…</p></div>`;
  sec.querySelectorAll('[data-dias]').forEach((btn) => {
    btn.addEventListener('click', () => {
      periodoVisitas = Number(btn.getAttribute('data-dias'));
      renderVisitas();
    });
  });
  const btnRef = $('#btn-refrescar-visitas', sec);
  if (btnRef) {
    btnRef.addEventListener('click', () => {
      btnRef.disabled = true;
      pintarVisitas().finally(() => { if (btnRef.isConnected) btnRef.disabled = false; });
    });
  }
  pintarVisitas();
}

async function pintarVisitas() {
  const caja = $('#cuerpo-visitas');
  if (!caja) return;
  const token = ++visitaToken;
  try {
    const hoy = isoHoy();
    const desdePeriodo = sumarDias(hoy, 1 - periodoVisitas);
    const desde30 = sumarDias(hoy, -29);
    const desde = desdePeriodo < desde30 ? desdePeriodo : desde30;
    const [diarias, metricas] = await Promise.all([
      sb.from('visitas_diarias')
        .select('dia, seccion, pais, departamento, vistas')
        .gte('dia', desde)
        .lte('dia', hoy)
        .order('dia'),
      sb.from('visitas_metricas_diarias')
        .select('dia, tipo, valor, cantidad')
        .gte('dia', desdePeriodo)
        .lte('dia', hoy)
    ]);
    if (diarias.error) throw diarias.error;
    if (token !== visitaToken) return;
    cacheVisitas = {
      filas: diarias.data || [],
      metricas: metricas.error ? [] : (metricas.data || []),
      errorMetricas: !!metricas.error,
      desdePeriodo,
      hoy
    };
    volcarVisitas();
  } catch (err) {
    if (token !== visitaToken) return;
    caja.innerHTML = `<p class="aviso">${esc(errorTexto(err))}</p>`;
  }
}

function volcarVisitas() {
  const caja = $('#cuerpo-visitas');
  if (!caja || !cacheVisitas) return;
  caja.innerHTML = htmlVisitas(cacheVisitas);
  const toggle = $('#ocultar-ruido', caja);
  if (toggle) {
    toggle.checked = ocultarRuido;
    toggle.addEventListener('change', () => {
      ocultarRuido = toggle.checked;
      try { sessionStorage.setItem('rouje-ocultar-ruido', ocultarRuido ? '1' : '0'); } catch { /* sin almacenamiento */ }
      volcarVisitas();
    });
  }
  enlazarTips(caja);
}

function htmlTendenciaVisitas(puntos, vacio) {
  const hay = puntos.some((p) => p.valor > 0);
  if (!hay) return `<div class="vis-empty"><p>${esc(vacio)}</p></div>`;
  const w = 920;
  const h = 196;
  const padL = 40;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const maxVal = Math.max(...puntos.map((p) => p.valor));
  const techo = techoLindo(maxVal);
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const n = puntos.length;
  const slot = innerW / n;
  const barW = Math.max(4, Math.min(24, slot * 0.62));
  const yDe = (v) => padT + innerH - (v / techo) * innerH;
  const base = padT + innerH;

  const ticks = [0, techo / 2, techo];
  const grid = ticks.map((v) => {
    const y = yDe(v);
    return `<line x1="${padL}" x2="${w - padR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#ececef" stroke-width="1"></line>
      <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${esc(entero(v))}</text>`;
  }).join('');

  const paso = n <= 8 ? 1 : n <= 16 ? 2 : n <= 31 ? 5 : 15;
  const labels = puntos.map((p, i) => {
    if (i !== 0 && i !== n - 1 && i % paso !== 0) return '';
    const cx = padL + (i + 0.5) * slot;
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    const x = i === 0 ? padL : i === n - 1 ? w - padR : cx;
    return `<text x="${x.toFixed(1)}" y="${h - 6}" text-anchor="${anchor}">${esc(p.etiqueta)}</text>`;
  }).join('');

  const bars = puntos.map((p, i) => {
    const cx = padL + (i + 0.5) * slot;
    const x = cx - barW / 2;
    const top = yDe(p.valor);
    const bh = p.valor > 0 ? Math.max(3, base - top) : 0;
    const tip = htmlTip(p.titulo || p.etiqueta, `${entero(p.valor)} ${p.valor === 1 ? 'visita' : 'visitas'}`);
    const hitX = padL + i * slot;
    return `<g class="vis-bar-g">
      ${bh > 0 ? `<rect class="vis-bar" x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3"></rect>` : `<rect class="vis-bar-zero" x="${x.toFixed(1)}" y="${(base - 2).toFixed(1)}" width="${barW.toFixed(1)}" height="2" rx="1"></rect>`}
      <rect class="hit" tabindex="0" role="img" data-tip="${esc(tip)}" x="${hitX.toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${innerH}"></rect>
    </g>`;
  }).join('');

  return `<div class="vis-chart"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Visitas por día">${grid}${bars}${labels}</svg></div>`;
}

function htmlListaVisitas(items, vacio, extraClass = '') {
  const lista = (items || []).filter((i) => i && i.n > 0);
  if (!lista.length) return `<div class="vis-empty"><p>${esc(vacio)}</p></div>`;
  const total = lista.reduce((s, i) => s + i.n, 0) || 1;
  return `<div class="vis-list ${extraClass}">${lista.map((i) => {
    const pct = Math.round((i.n / total) * 1000) / 10;
    const pctTxt = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
    const fillW = Math.max(2, Math.min(100, pct));
    const tip = htmlTip(i.label, `${entero(i.n)} · ${pctTxt}%`);
    return `<div class="vis-row" tabindex="0" data-tip="${esc(tip)}">
      <span class="vis-row-fill" aria-hidden="true" style="width:${fillW.toFixed(1)}%"></span>
      <span class="vis-row-label">${esc(i.label)}</span>
      <span class="vis-row-val"><b>${esc(entero(i.n))}</b><small>${esc(pctTxt)}%</small></span>
    </div>`;
  }).join('')}</div>`;
}

function htmlVisitas({ filas, metricas, errorMetricas, desdePeriodo, hoy }) {
  const dias = [];
  for (let d = desdePeriodo; d <= hoy; d = sumarDias(d, 1)) {
    dias.push({
      iso: d,
      etiqueta: `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`,
      titulo: fechaCorta(d),
      valor: 0
    });
  }
  const porDia = new Map(dias.map((x) => [x.iso, x]));
  const porSec = new Map();
  const porLugar = new Map();
  const paises30 = new Set();
  const desde7 = sumarDias(hoy, -6);
  const desde30 = sumarDias(hoy, -29);
  let totalPeriodo = 0;
  for (const f of filas) {
    const dia = String(f.dia).slice(0, 10);
    const n = Number(f.vistas) || 0;
    const ruido = esRuidoServidor(f.pais);
    if (porDia.has(dia)) {
      porDia.get(dia).valor += n;
      totalPeriodo += n;
    }
    if (dia >= desdePeriodo && dia <= hoy) {
      porSec.set(f.seccion, (porSec.get(f.seccion) || 0) + n);
      if (!(ocultarRuido && ruido)) {
        const pais = nombrePais(f.pais);
        const dep = String(f.departamento || '').trim() || 'Desconocido';
        const key = `${pais} · ${dep}`;
        porLugar.set(key, (porLugar.get(key) || 0) + n);
      }
    }
    if (dia >= desde30 && dia <= hoy && !(ocultarRuido && ruido)) {
      const codigo = String(f.pais || '').trim().toUpperCase();
      if (codigo) paises30.add(codigo);
    }
  }
  const lugares = [...porLugar.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .map(([label, n]) => ({ label, n }));
  const porApp = new Map();
  for (const [id, n] of porSec) {
    const app = APP_DE_SECCION[id] || 'Página Rouje';
    porApp.set(app, (porApp.get(app) || 0) + n);
  }
  const apps = ORDEN_APPS
    .map((nombre) => ({ label: nombre, n: porApp.get(nombre) || 0 }))
    .concat([...porApp.keys()].filter((n) => !ORDEN_APPS.includes(n)).map((nombre) => ({ label: nombre, n: porApp.get(nombre) || 0 })));
  const secciones = [...porSec.entries()]
    .sort((a, b) => b[1] - a[1] || String(ETIQUETAS_SECCION[a[0]] || a[0]).localeCompare(ETIQUETAS_SECCION[b[0]] || b[0], 'es'))
    .map(([id, n]) => ({ label: ETIQUETAS_SECCION[id] || id, n }));

  const sumaItems = (arr) => (arr || []).reduce((s, i) => s + (Number(i?.n) || 0), 0);
  const tarjeta = (titulo, items, vacio) => {
    const total = sumaItems(items);
    return `<section class="vis-card">
      <header class="vis-card-head">
        <h2>${esc(titulo)}</h2>
        <span class="vis-badge">${esc(entero(total))}</span>
      </header>
      ${htmlListaVisitas(items, vacio)}
    </section>`;
  };
  const bloque = (titulo, tipo, vacio) => tarjeta(titulo, agruparMetrica(metricas, tipo), vacio);
  const totalLugares = sumaItems(lugares);

  return `
    <div class="vis-kpis">
      <article class="vis-kpi"><span>Hoy</span><strong>${entero(sumaVisitas(filas, hoy, hoy))}</strong></article>
      <article class="vis-kpi"><span>Últimos 7 días</span><strong>${entero(sumaVisitas(filas, desde7, hoy))}</strong></article>
      <article class="vis-kpi"><span>Últimos 30 días</span><strong>${entero(sumaVisitas(filas, desde30, hoy))}</strong></article>
      <article class="vis-kpi"><span>Países (30d)</span><strong>${entero(paises30.size)}</strong></article>
    </div>

    <section class="vis-card vis-chart-card">
      <header class="vis-card-head">
        <h2>Tendencia diaria</h2>
        <span class="vis-badge">${esc(entero(totalPeriodo))} · ${periodoVisitas}d</span>
      </header>
      ${htmlTendenciaVisitas(dias, 'Todavía no hay visitas en este periodo.')}
    </section>

    <div class="vis-grid">
      ${tarjeta('Por app', apps, 'Todavía no hay visitas.')}
      ${tarjeta('Por sección', secciones, 'Todavía no hay visitas.')}
      ${bloque('Origen de tráfico', 'origen', 'Cuando alguien entre desde TikTok, Instagram, Google o directo, el origen aparecerá aquí.')}
      ${bloque('Dispositivos', 'dispositivo', 'Android, iPhone y PC se agruparán aquí en la próxima visita.')}
      ${bloque('Clics clave', 'clic', 'Los clics en Abrir NEXORA, descargas, WhatsApp y Escríbenos se verán aquí.')}
      ${bloque('Apps / secciones más vistas', 'seccion', 'Las apps y secciones que miren se listarán aquí.')}
    </div>

    ${errorMetricas ? '<p class="vis-note">Las métricas nuevas todavía no se pueden leer.</p>' : ''}

    <section class="vis-card vis-card-wide">
      <header class="vis-card-head vis-card-head-wrap">
        <div class="vis-head-left">
          <h2>Por país y departamento</h2>
          <span class="vis-badge">${esc(entero(totalLugares))}</span>
        </div>
        <label class="interruptor vis-switch">
          <input id="ocultar-ruido" type="checkbox" ${ocultarRuido ? 'checked' : ''}>
          <span>Ocultar servidores (EE. UU. / Desconocido)</span>
        </label>
      </header>
      ${htmlListaVisitas(lugares, ocultarRuido ? 'No quedan visitas de personas después de ocultar el tráfico de servidores.' : 'Todavía no hay visitas.', 'vis-list-cols')}
      <p class="vis-note">El país es casi siempre exacto; el departamento es aproximado según el proveedor de internet.</p>
    </section>`;
}

function licenciasFiltradas() {
  const q = filtros.texto.trim().toLowerCase();
  return fichas().filter((f) => {
    if (filtros.estado && f.lic.estado !== filtros.estado) return false;
    if (filtros.plazo === 'pronto' && !(f.dias != null && f.dias >= 0 && f.dias <= 15)) return false;
    if (filtros.plazo === 'vencidas' && !(f.dias != null && f.dias < 0)) return false;
    if (filtros.plazo === 'vigentes' && !(f.dias == null || f.dias >= 0)) return false;
    if (filtros.plazo === 'sin' && f.dias != null) return false;
    if (!q) return true;
    const blob = `${f.lic.clave} ${f.app?.nombre || ''} ${f.cli?.nombre || ''} ${f.lic.cuenta_email || ''}`.toLowerCase();
    return blob.includes(q);
  });
}

function renderLicencias(resetShell) {
  const sec = $('#vista-licencias');
  if (resetShell || !$('#lista-licencias', sec)) {
    sec.innerHTML = `
      <h1>Licencias</h1>
      <p class="ayuda">Busca por clave, correo, app o cliente. Desde aquí puedes recuperar la cuenta, renovar, suspender o revocar. Las licencias vencidas se borran solas a los 6 meses si no renuevan.</p>
      <div class="filtros">
        <input id="f-texto" type="search" placeholder="Buscar clave, correo, app o cliente" value="${esc(filtros.texto)}">
        <select id="f-estado">
          <option value="">Todos los estados</option>
          <option value="activa">Activa</option>
          <option value="suspendida">Suspendida</option>
          <option value="revocada">Revocada</option>
        </select>
        <select id="f-plazo">
          <option value="">Cualquier plazo</option>
          <option value="pronto">Por vencer (15 días)</option>
          <option value="vencidas">Vencidas</option>
          <option value="vigentes">Vigentes</option>
          <option value="sin">Sin vencimiento</option>
        </select>
      </div>
      <div id="lista-licencias"></div>`;
    $('#f-estado').value = filtros.estado;
    $('#f-plazo').value = filtros.plazo;
    const aplicar = () => {
      filtros.texto = $('#f-texto').value;
      filtros.estado = $('#f-estado').value;
      filtros.plazo = $('#f-plazo').value;
      pintarListaLicencias();
    };
    $('#f-texto').addEventListener('input', aplicar);
    $('#f-estado').addEventListener('change', aplicar);
    $('#f-plazo').addEventListener('change', aplicar);
  }
  pintarListaLicencias();
}

let menuAbierto = null;
function cerrarMenuLic() {
  if (!menuAbierto) return;
  menuAbierto.btn.setAttribute('aria-expanded', 'false');
  menuAbierto.panel.remove();
  menuAbierto = null;
}
function itemsMenuLic(f) {
  const items = [
    { accion: 'recuperar', label: 'Recuperar cuenta' },
    { accion: 'detalle', label: 'Detalle' }
  ];
  if (appUsaPlanes(f.v.app_id) && f.lic.estado !== 'revocada') items.push({ accion: 'plan', label: 'Plan' });
  if (f.lic.estado === 'activa') items.push({ accion: 'suspender', label: 'Suspender' });
  if (f.lic.estado === 'suspendida') items.push({ accion: 'reactivar', label: 'Reactivar' });
  if (f.lic.estado !== 'revocada') items.push({ accion: 'revocar', label: 'Revocar', peligro: true });
  items.push({ accion: 'borrar', label: 'Borrar cuenta', peligro: true });
  return items;
}
function ejecutarAccionLic(accion, id) {
  if (accion === 'recuperar') abrirRecuperar(id);
  else if (accion === 'detalle') abrirDetalle(id);
  else if (accion === 'plan') abrirPlan(id);
  else if (accion === 'suspender') cambiarEstado(id, 'suspendida');
  else if (accion === 'reactivar') cambiarEstado(id, 'activa');
  else if (accion === 'revocar') cambiarEstado(id, 'revocada');
  else if (accion === 'borrar') abrirBorrarCuenta(id);
}
function abrirMenuLic(btn, f) {
  cerrarMenuLic();
  ocultarTip();
  const panel = document.createElement('div');
  panel.className = 'popover';
  panel.setAttribute('role', 'menu');
  panel.innerHTML = itemsMenuLic(f).map((it) =>
    `<button type="button" role="menuitem" class="${it.peligro ? 'peligro' : ''}" data-accion="${esc(it.accion)}" data-id="${esc(f.lic.id)}">${esc(it.label)}</button>`
  ).join('');
  document.body.appendChild(panel);
  const place = () => {
    if (!btn.isConnected) { cerrarMenuLic(); return; }
    const r = btn.getBoundingClientRect();
    const margen = 8;
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
    let left = Math.round(r.right - pw);
    left = Math.max(margen, Math.min(left, window.innerWidth - pw - margen));
    let top = Math.round(r.bottom + 6);
    if (top + ph > window.innerHeight - margen) top = Math.round(r.top - ph - 6);
    if (top < margen) top = margen;
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  };
  place();
  btn.setAttribute('aria-expanded', 'true');
  menuAbierto = { btn, panel, place };
  panel.addEventListener('click', (ev) => {
    const item = ev.target.closest('[data-accion]');
    if (!item) return;
    const accion = item.getAttribute('data-accion');
    const id = item.getAttribute('data-id');
    cerrarMenuLic();
    ejecutarAccionLic(accion, id);
  });
}
document.addEventListener('pointerdown', (ev) => {
  if (!menuAbierto) return;
  if (menuAbierto.panel.contains(ev.target) || menuAbierto.btn.contains(ev.target)) return;
  cerrarMenuLic();
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') cerrarMenuLic();
});
document.addEventListener('scroll', () => { if (menuAbierto) menuAbierto.place(); }, true);
window.addEventListener('resize', () => {
  if (menuAbierto) menuAbierto.place();
  if (window.innerWidth > 800) return;
  verNavActual();
});

function pintarListaLicencias() {
  cerrarMenuLic();
  const items = licenciasFiltradas();
  const filas = items.map((f) => {
    const renovar = f.lic.estado === 'revocada'
      ? ''
      : `<button type="button" class="chico" data-renovar="${esc(f.lic.id)}">Renovar</button>`;
    return `<tr>
      <td data-label="Clave"><span class="mono">${esc(f.lic.clave)}</span> <button type="button" class="secundario chico" data-copiar="${esc(f.lic.clave)}">Copiar</button></td>
      <td data-label="App">${f.app?.nombre ? esc(f.app.nombre) : celdaOpcional('', 'Sin app')}${appUsaPlanes(f.v.app_id) ? `<br><span class="ayuda">${esc(textoPlan(f.lic.plan, f.v.app_id))}</span>` : ''}</td>
      <td data-label="Cliente">${celdaOpcional(f.cli?.nombre, 'Sin cliente')}</td>
      <td data-label="Cuenta">${esc(textoCuenta(f.lic))}</td>
      <td data-label="Modalidad">${esc(textoModalidad(f.v.modalidad))}</td>
      <td data-label="Precio">${esc(pen(f.v.precio))}</td>
      <td data-label="Vencimiento">${esc(f.lic.fecha_vencimiento ? fechaCorta(f.lic.fecha_vencimiento) : 'Sin vencimiento')}</td>
      <td data-label="Días" class="dias ${claseDias(f.dias)}">${esc(textoDias(f.dias))}</td>
      <td data-label="Estado"><span class="badge ${esc(f.lic.estado)}">${esc(textoEstado(f.lic.estado))}</span></td>
      <td class="acciones" data-label="Acciones"><div class="fila-accion">${renovar}<button type="button" class="secundario chico btn-mas" aria-haspopup="menu" aria-expanded="false" aria-label="Más acciones" data-menu="${esc(f.lic.id)}">···</button></div></td>
    </tr>`;
  }).join('');
  const vacio = state.licencias.length ? 'No hay licencias con ese filtro.' : 'No hay licencias.';
  $('#lista-licencias').innerHTML = items.length ? `<div class="tabla-wrap"><table class="resp">
    <thead><tr><th>Clave</th><th>App</th><th>Cliente</th><th>Cuenta</th><th>Modalidad</th><th>Precio</th><th>Vencimiento</th><th>Días</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${filas}</tbody>
  </table></div>` : `<p class="vacio">${vacio}</p>`;
  const root = $('#lista-licencias');
  root.querySelectorAll('[data-copiar]').forEach((btn) => {
    btn.addEventListener('click', () => copiar(btn.getAttribute('data-copiar'), btn));
  });
  root.querySelectorAll('[data-renovar]').forEach((btn) => {
    btn.addEventListener('click', () => abrirRenovar(btn.getAttribute('data-renovar')));
  });
  root.querySelectorAll('[data-menu]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const id = btn.getAttribute('data-menu');
      if (menuAbierto && menuAbierto.btn === btn) { cerrarMenuLic(); return; }
      const f = fichas().find((x) => x.lic.id === id);
      if (f) abrirMenuLic(btn, f);
    });
  });
}

function abrirRecuperar(id) {
  const f = fichas().find((x) => x.lic.id === id);
  if (!f) return;
  const emailActual = String(f.lic.cuenta_email || '').trim();
  abrirDialogo({
    titulo: 'Recuperar cuenta',
    ok: 'Aplicar cambios',
    cuerpo: `<p>${esc(f.cli?.nombre || 'Sin cliente')} · ${esc(f.app?.nombre || 'Sin app')}</p>
      <p class="ayuda">Puedes combinar las opciones. El vencimiento y el estado de la licencia se conservan.</p>
      <label class="check-opcion">
        <input type="checkbox" id="rec-clave">
        <span>Generar clave nueva<small>Invalida la clave anterior. La fecha de vencimiento se conserva.</small></span>
      </label>
      <label class="check-opcion">
        <input type="checkbox" id="rec-email">
        <span>Cambiar o quitar correo ligado<small>Correo actual: ${esc(emailActual || 'ninguno')}. Déjalo vacío para quitarlo.</small></span>
      </label>
      <div id="rec-email-box" hidden>
        <label>Nuevo correo
          <input id="rec-nuevo-email" type="email" inputmode="email" autocomplete="off" placeholder="Vacío para quitar el correo" value="${esc(emailActual)}">
        </label>
      </div>
      <label class="check-opcion">
        <input type="checkbox" id="rec-disp">
        <span>Liberar dispositivo anterior<small>Permite activar la licencia en otro celular o PC.</small></span>
      </label>
      <p id="rec-msg" class="aviso" role="alert" hidden></p>`,
    onOk: async () => {
      const msg = $('#rec-msg');
      mostrarAviso(msg, '');
      const regen = $('#rec-clave').checked;
      const cambiar = $('#rec-email').checked;
      const liberar = $('#rec-disp').checked;
      if (!regen && !cambiar && !liberar) {
        mostrarAviso(msg, ERRORES.sin_cambios);
        return false;
      }
      const nuevo = cambiar ? ($('#rec-nuevo-email').value || '').trim() : '';
      if (cambiar && nuevo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nuevo)) {
        mostrarAviso(msg, ERRORES.email_invalido);
        return false;
      }
      let data;
      try {
        data = await rpc('admin_recuperar_cuenta', {
          p_licencia_id: id,
          p_regenerar_clave: regen,
          p_cambiar_email: cambiar,
          p_nuevo_email: cambiar ? nuevo : null,
          p_liberar_dispositivo: liberar
        });
      } catch (err) {
        mostrarAviso(msg, errorTexto(err));
        return false;
      }
      try { await recargar(); } catch (err) { mostrarAviso($('#app-msg'), errorTexto(err)); }
      setTimeout(() => mostrarRecuperacion(data), 0);
    }
  });
  $('#rec-email')?.addEventListener('change', () => {
    const box = $('#rec-email-box');
    if (box) box.hidden = !$('#rec-email').checked;
  });
}

function mostrarRecuperacion(res) {
  const vence = res.vence ? fechaCorta(String(res.vence).slice(0, 10)) : 'Sin vencimiento';
  const email = String(res.cuenta_email || '').trim();
  const bloques = [];
  if (res.clave_cambiada) {
    bloques.push(
      `<p>Nueva clave. La anterior ya no sirve y el vencimiento se conserva (${esc(vence)}).</p>`,
      `<p class="clave-box" id="clave-nueva">${esc(res.clave)}</p>`,
      `<button type="button" id="btn-copiar-clave">Copiar clave</button>`,
      `<p class="ayuda">Cópiala y envíasela al cliente por WhatsApp.</p>`
    );
  } else {
    bloques.push(`<p>Clave conservada. Vencimiento: ${esc(vence)}.</p>`);
  }
  bloques.push(`<p><b>Correo ligado</b><br>${email ? esc(email) : 'Sin correo'}</p>`);
  bloques.push(`<p><b>Dispositivo</b><br>${res.dispositivo_liberado ? 'Liberado. Ya se puede activar en otro celular o PC.' : 'El dispositivo ligado se mantiene.'}</p>`);
  if (res.registro_actualizado) bloques.push('<p class="ayuda">El registro de la app quedó con el correo nuevo.</p>');
  abrirDialogo({
    titulo: 'Cuenta recuperada',
    cuerpo: bloques.join(''),
    cancelar: 'Cerrar',
    ocultarOk: true
  });
  const btn = $('#btn-copiar-clave');
  if (btn && res.clave) btn.addEventListener('click', () => copiar(res.clave, btn));
}

function abrirDetalle(id) {
  const f = fichas().find((x) => x.lic.id === id);
  if (!f) return;
  const registrada = f.lic.cuenta_registrada_at
    ? `<p class="ayuda">Cuenta registrada el ${esc(fechaCorta(String(f.lic.cuenta_registrada_at).slice(0, 10)))}.</p>`
    : '';
  abrirDialogo({
    titulo: 'Detalle de la licencia',
    cuerpo: `<p class="mono">${esc(f.lic.clave)}</p>
      <p><b>Cuenta</b><br>${esc(textoCuenta(f.lic))}</p>
      ${registrada}
      <p><b>App</b><br>${f.app?.nombre ? esc(f.app.nombre) : '<span class="dato-vacio">Sin app</span>'}</p>
      ${appUsaPlanes(f.v.app_id) ? `<p><b>Plan</b><br>${esc(textoPlan(f.lic.plan, f.v.app_id))}${planPorId(f.lic.plan, f.v.app_id) ? ` · ${esc(pen(planPorId(f.lic.plan, f.v.app_id).precio))} al mes` : ''}</p>` : ''}
      <p><b>Cliente</b><br>${celdaOpcional(f.cli?.nombre, 'Sin cliente')}</p>
      <p><b>Modalidad</b><br>${esc(textoModalidad(f.v.modalidad))}</p>
      <p><b>Precio</b><br>${esc(pen(f.v.precio))}</p>
      <p><b>Vencimiento</b><br>${esc(f.lic.fecha_vencimiento ? fechaCorta(f.lic.fecha_vencimiento) : 'Sin vencimiento')} · ${esc(textoDias(f.dias))}</p>
      <p><b>Estado</b><br>${esc(textoEstado(f.lic.estado))}</p>`,
    cancelar: 'Cerrar',
    ocultarOk: true
  });
}

function abrirPlan(id) {
  const f = fichas().find((x) => x.lic.id === id);
  if (!f) return;
  abrirDialogo({
    titulo: 'Cambiar plan',
    ok: 'Guardar plan',
    cuerpo: `<p>${esc(f.cli?.nombre || '')} · ${esc(textoCuenta(f.lic))}</p>
      ${radiosPlan('plan-lic', f.lic.plan || '', true, f.v.app_id)}
      <p class="ayuda">No cambia el vencimiento ni el precio cobrado. El cliente ve el cambio al volver a abrir ${appEsProcesa(f.v.app_id) ? 'PROCESA' : (appEsNayku(f.v.app_id) ? 'NAYKU' : 'NEXORA')}.</p>`,
    onOk: async () => {
      const plan = document.querySelector('input[name="plan-lic"]:checked')?.value || null;
      await rpc('admin_cambiar_plan_licencia', { p_licencia_id: id, p_plan: plan || null });
      await recargar();
    },
    onCerrar: volverAFicha
  });
}

function abrirRenovar(id) {
  const f = fichas().find((x) => x.lic.id === id);
  if (!f) return;
  const base = f.lic.fecha_vencimiento && f.dias != null && f.dias >= 0 ? f.lic.fecha_vencimiento : isoHoy();
  const sugerida = sumarMeses(base, 1);
  abrirDialogo({
    titulo: 'Renovar licencia',
    cuerpo: `<p>${esc(f.lic.clave)} · ${esc(f.cli?.nombre || '')}</p>
      <p><b>Cuenta</b><br>${esc(textoCuenta(f.lic))}</p>
      <label>Nuevo vencimiento <input id="ren-fecha" type="date" required value="${esc(sugerida)}"></label>
      ${planPorId(f.lic.plan, f.v.app_id) ? `<p class="ayuda">Plan ${esc(textoPlan(f.lic.plan, f.v.app_id))} · ${esc(pen(planPorId(f.lic.plan, f.v.app_id).precio))} al mes</p>` : ''}
      <label>Monto (S/) <input id="ren-monto" type="number" min="0" step="0.01" required placeholder="Escribe el monto" value="${planPorId(f.lic.plan, f.v.app_id) ? planPorId(f.lic.plan, f.v.app_id).precio.toFixed(2) : ''}"></label>`,
    ok: 'Renovar',
    onOk: async () => {
      const fecha = $('#ren-fecha').value;
      const monto = precioEscrito($('#ren-monto').value);
      if (!fecha) return false;
      if (monto == null) throw errorLocal(ERRORES.monto_invalido);
      await rpc('admin_renovar_licencia', {
        p_licencia_id: id,
        p_nuevo_vencimiento: fecha,
        p_monto: monto
      });
      await recargar();
    },
    onCerrar: volverAFicha
  });
}

function volverAFicha() {
  if (!fichaClienteId || vista !== 'clientes') return;
  const id = fichaClienteId;
  queueMicrotask(() => { if (fichaClienteId === id) abrirFichaCliente(id); });
}

async function cambiarEstado(id, estado) {
  const verbos = { suspendida: 'Suspender', revocada: 'Revocar', activa: 'Reactivar' };
  const verbo = verbos[estado] || 'Cambiar';
  if (!confirm(`¿${verbo} esta licencia?`)) return;
  try {
    await rpc('admin_cambiar_estado_licencia', { p_licencia_id: id, p_estado: estado });
  } catch (err) {
    mostrarAviso($('#app-msg'), errorTexto(err));
    return;
  }
  await recargar();
  volverAFicha();
}

const ERRORES_BORRAR = {
  no_existe: 'Esa cuenta ya no existe. Actualiza la página.',
  demasiadas: 'Borraste muchas cuentas seguidas. Espera un rato e inténtalo de nuevo.',
  no_autorizado: 'No tienes permiso para borrar cuentas.'
};
function abrirBorrarCuenta(id) {
  const f = fichas().find((x) => x.lic.id === id);
  if (!f) return;
  const btnOk = $('#dialogo-ok');
  let borrada = false;
  let ocupado = false;
  const confirmado = () => $('#borrar-confirmar')?.value === 'BORRAR';
  abrirDialogo({
    titulo: 'Borrar cuenta',
    ok: 'Borrar cuenta',
    cancelar: 'Cancelar',
    cuerpo: `<p>Vas a borrar la cuenta ${esc(f.lic.clave)} de ${esc(f.cli?.nombre || 'este cliente')} (${esc(f.app?.nombre || 'sin app')}). Se borra su licencia, su ingreso, sus registros y el cliente si no tiene otra licencia. No se puede deshacer.</p>
      <label>Escribe BORRAR para confirmar <input id="borrar-confirmar" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`,
    onOk: async () => {
      if (!confirmado()) { setTimeout(() => { if ($('#borrar-confirmar')) btnOk.disabled = !confirmado(); }, 0); return false; }
      if (ocupado) return false;
      ocupado = true;
      try {
        await rpc('admin_borrar_cuenta', { p_licencia_id: id });
      } catch (err) {
        const code = String(err?.code || '');
        throw errorLocal(ERRORES_BORRAR[code] || 'No se pudo borrar la cuenta. Inténtalo de nuevo.');
      } finally {
        ocupado = false;
        setTimeout(() => { if ($('#dialogo').open && $('#borrar-confirmar')) btnOk.disabled = !confirmado(); }, 0);
      }
      borrada = true;
      await recargar();
      toast('Cuenta borrada.');
    },
    onCerrar: () => {
      btnOk.classList.remove('peligro');
      btnOk.disabled = false;
      if (!borrada || state.clientes.some((c) => c.id === fichaClienteId)) volverAFicha();
    }
  });
  btnOk.classList.add('peligro');
  btnOk.disabled = true;
  $('#borrar-confirmar').addEventListener('input', () => { btnOk.disabled = ocupado || !confirmado(); });
}

function abrirDialogo({ titulo, cuerpo, ok, cancelar, ocultarOk, onOk, onCerrar, ancho }) {
  const dlg = $('#dialogo');
  dlg.classList.toggle('ancho', !!ancho);
  $('#dialogo-titulo').textContent = titulo;
  $('#dialogo-cuerpo').innerHTML = cuerpo;
  const btnOk = $('#dialogo-ok');
  const btnCancel = $('#dialogo-cancelar');
  btnOk.hidden = !!ocultarOk;
  btnOk.classList.remove('peligro');
  btnOk.disabled = false;
  btnOk.textContent = ok || 'Guardar';
  btnCancel.textContent = cancelar || 'Cancelar';
  const form = $('#form-dialogo');
  dlg.onclose = () => { if (onCerrar) onCerrar(); };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!onOk) { dlg.close(); return; }
    btnOk.disabled = true;
    try {
      const seguir = await onOk();
      if (seguir !== false) dlg.close();
    } catch (err) {
      const texto = errorTexto(err);
      const caja = $('#dialogo-cuerpo');
      let aviso = $('#dialogo-error');
      if (!aviso && caja) {
        aviso = document.createElement('p');
        aviso.id = 'dialogo-error';
        aviso.className = 'aviso';
        aviso.setAttribute('role', 'alert');
        caja.prepend(aviso);
      }
      if (aviso) mostrarAviso(aviso, texto);
      else mostrarAviso($('#app-msg'), texto);
    } finally {
      btnOk.disabled = false;
    }
  };
  btnCancel.onclick = () => dlg.close();
  if (dlg.open) return;
  document.body.style.overflow = 'hidden';
  const unlock = () => { document.body.style.overflow = ''; dlg.removeEventListener('close', unlock); };
  dlg.addEventListener('close', unlock);
  dlg.showModal();
}

function botonesLogin(ocupado) {
  $('#btn-entrar').disabled = ocupado;
}

$('#form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#login-email').value.trim();
  const password = $('#login-clave').value;
  botonesLogin(true);
  mostrarAviso($('#login-msg'), '');
  try {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) mostrarAviso($('#login-msg'), errorTexto(error));
  } catch (err) {
    mostrarAviso($('#login-msg'), errorTexto(err));
  } finally {
    botonesLogin(false);
  }
});

const OJO_ABIERTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const OJO_CERRADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M3 3l18 18"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10.5 10.7a3 3 0 0 0 4.2 4.2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M9.9 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.2 4.2M6.1 6.7C3.6 8.6 2 12 2 12a18 18 0 0 0 6.2 5.3"/></svg>';
function alternarOjo(btn, input) {
  const ver = input.type === 'password';
  input.type = ver ? 'text' : 'password';
  btn.setAttribute('aria-pressed', ver ? 'true' : 'false');
  btn.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
  btn.innerHTML = ver ? OJO_CERRADO : OJO_ABIERTO;
}
$('#btn-ojo').addEventListener('click', () => alternarOjo($('#btn-ojo'), $('#login-clave')));
$('#btn-ojo-nueva').addEventListener('click', () => alternarOjo($('#btn-ojo-nueva'), $('#nueva-clave')));
$('#btn-ojo-confirma').addEventListener('click', () => alternarOjo($('#btn-ojo-confirma'), $('#confirma-clave')));

$('#form-clave').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nueva = $('#nueva-clave').value;
  const confirma = $('#confirma-clave').value;
  if (nueva.length < 6) {
    mostrarAviso($('#clave-msg'), 'La contraseña debe tener al menos 6 caracteres.');
    return;
  }
  if (nueva !== confirma) {
    mostrarAviso($('#clave-msg'), 'Las contraseñas no coinciden.');
    return;
  }
  const btn = $('#btn-guardar-clave');
  btn.disabled = true;
  mostrarAviso($('#clave-msg'), '');
  try {
    const { error } = await sb.auth.updateUser({ password: nueva });
    if (error) {
      mostrarAviso($('#clave-msg'), errorTexto(error));
      return;
    }
    recuperando = false;
    $('#nueva-clave').value = '';
    $('#confirma-clave').value = '';
    const desdePanel = cambioDesdePanel;
    cambioDesdePanel = false;
    const { data } = await sb.auth.getSession();
    if (desdePanel && data.session) {
      pantalla('app');
      toast('Contraseña actualizada');
      return;
    }
    if (data.session) {
      await entrar(data.session);
      toast('Contraseña actualizada');
      return;
    }
    mostrarLogin('Contraseña actualizada. Entra con la nueva.');
  } catch (err) {
    mostrarAviso($('#clave-msg'), errorTexto(err));
  } finally {
    btn.disabled = false;
  }
});
$('#btn-cancelar-clave').addEventListener('click', () => {
  cambioDesdePanel = false;
  pantalla('app');
});
$('#btn-clave').addEventListener('click', () => mostrarFormularioClave(true));

$('#btn-avisos')?.addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  await Notification.requestPermission();
  pintarAvisos();
});
$('#btn-salir').addEventListener('click', () => sb.auth.signOut());
$('#btn-salir-denegado').addEventListener('click', () => sb.auth.signOut());

window.addEventListener('hashchange', () => {
  sincronizarLlegada();
  if (!$('#app').hidden && !recuperando && !errorEnlace) {
    mostrarVista(location.hash.slice(1));
    return;
  }
  if (errorEnlace || recuperando) sb.auth.getSession().then(({ data }) => aplicarSesion(data.session));
});

const espera = setTimeout(() => {
  if (!arranque) mostrarLogin('No se pudo conectar. Revisa la red e inténtalo de nuevo.');
}, 8000);

function leerMenu() {
  try { return JSON.parse(localStorage.getItem(MENU_KEY) || '{}'); }
  catch { return {}; }
}
function guardarMenu(id, abierto) {
  const data = leerMenu();
  data[id] = abierto;
  try { localStorage.setItem(MENU_KEY, JSON.stringify(data)); } catch { /* sin almacenamiento */ }
}
function fijarGrupo(grupo, abierto) {
  grupo.classList.toggle('cerrado', !abierto);
  const btn = grupo.querySelector('.grupo-btn');
  if (btn) btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
}
function activarSeccion(id) {
  document.querySelectorAll('[data-seccion]').forEach((b) => {
    if (b.getAttribute('data-seccion') === id) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  let hay = false;
  document.querySelectorAll('[data-panel]').forEach((p) => {
    const activo = p.getAttribute('data-panel') === id;
    p.hidden = !activo;
    if (activo) hay = true;
  });
  const vacio = $('#panel-vacio');
  if (!vacio) return;
  vacio.hidden = hay;
  vacio.textContent = hay ? '' : 'Esta sección todavía no está disponible.';
}
function iniciarSecciones() {
  const guardado = leerMenu();
  document.querySelectorAll('[data-grupo]').forEach((grupo) => {
    const id = grupo.getAttribute('data-grupo');
    const abierto = Object.prototype.hasOwnProperty.call(guardado, id) ? guardado[id] !== false : true;
    fijarGrupo(grupo, abierto);
    const btn = grupo.querySelector('.grupo-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const abrir = grupo.classList.contains('cerrado');
      fijarGrupo(grupo, abrir);
      guardarMenu(id, abrir);
      if (abrir && btn.hasAttribute('data-seccion')) activarSeccion(btn.getAttribute('data-seccion'));
    });
  });
  const inicial = document.querySelector('[data-seccion][aria-current="page"], [data-seccion]');
  if (inicial) activarSeccion(inicial.getAttribute('data-seccion'));
}
iniciarSecciones();

function sincronizarLlegada() {
  const ahora = leerLlegada();
  if (ahora.recuperacion) recuperando = true;
  if (ahora.error) errorEnlace = ahora.error;
}
async function aplicarSesion(session) {
  sincronizarLlegada();
  const id = session?.user?.id || '';
  if (recuperando && session) {
    arranque = true;
    sesionAplicada = id;
    clearTimeout(espera);
    state.email = session.user?.email || '';
    mostrarFormularioClave(false);
    return;
  }
  if (!session && (recuperando || errorEnlace)) {
    const msg = textoErrorEnlace(errorEnlace) || 'El enlace no es válido o ya venció. Pide otro correo.';
    recuperando = false;
    arranque = true;
    sesionAplicada = '';
    clearTimeout(espera);
    dejarRegistros();
    mostrarLogin(msg);
    return;
  }
  if (arranque && sesionAplicada === id) return;
  sesionAplicada = id;
  arranque = true;
  clearTimeout(espera);
  try {
    if (session) await entrar(session);
    else { dejarRegistros(); mostrarLogin(); }
  } catch (err) {
    if (sesionAplicada === id) mostrarLogin(errorTexto(err));
  }
}

sb.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') recuperando = true;
  if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'PASSWORD_RECOVERY') {
    aplicarSesion(session);
  }
});

sb.auth.getSession().then(({ data, error }) => {
  if (error) {
    arranque = true;
    clearTimeout(espera);
    mostrarLogin(errorTexto(error));
    return;
  }
  aplicarSesion(data.session);
}).catch(() => {
  if (!arranque) mostrarLogin('No se pudo conectar. Revisa la red e inténtalo de nuevo.');
});

// ---------- Proyectos: dónde está alojado cada proyecto (solo admin, vía RPC) ----------
const CAMPOS_PROYECTO = [
  { k: 'codigo', label: 'Código (GitHub)', max: 300, ph: 'https://github.com/roujetechnologies/...' },
  { k: 'alojamiento', label: 'Publicado en', max: 300, ph: 'Vercel, GitHub Pages, APK, PC…' },
  { k: 'base_datos', label: 'Base de datos', max: 300, ph: 'Supabase: nombre (código del proyecto)' },
  { k: 'cuentas', label: 'Cuentas', max: 400, ph: 'GitHub: … · Vercel: … · Supabase: …' },
  { k: 'url_produccion', label: 'Dirección web', max: 300, ph: 'https://…' },
  { k: 'notas', label: 'Notas', max: 1000, ph: '' }
];
const ERRORES_PROYECTO = {
  no_autorizado: 'Solo un administrador puede ver o cambiar los proyectos.',
  falta_nombre: 'Escribe el nombre del proyecto.',
  muy_largo: 'Un campo es demasiado largo. Acórtalo.',
  url_invalida: 'La dirección web debe empezar con https://',
  parece_secreto: 'Parece una contraseña, clave o conexión. Aquí solo van nombres y enlaces, nunca secretos.',
  no_existe: 'Ese proyecto ya no existe. Actualiza la página.',
  demasiadas: 'Demasiados cambios seguidos. Espera un momento.'
};
let proyectos = null;
let proyectosError = '';
let proyectosCargando = false;
let proyectosFiltro = '';

function errorProyecto(codigo, err) {
  if (codigo && ERRORES_PROYECTO[codigo]) return ERRORES_PROYECTO[codigo];
  if (err && /could not find the function|schema cache/i.test(err.message || '')) return 'Falta preparar la base de datos de Proyectos.';
  return err ? errorTexto(err) : 'No se pudo completar la operación.';
}

async function cargarProyectos() {
  if (proyectosCargando) return;
  proyectosCargando = true;
  proyectosError = '';
  try {
    const { data, error } = await sb.rpc('proyectos_listar');
    if (error) throw error;
    if (!data?.ok) { proyectosError = errorProyecto(data?.error); proyectos = proyectos || []; }
    else proyectos = Array.isArray(data.proyectos) ? data.proyectos : [];
  } catch (err) {
    proyectosError = errorProyecto('', err);
    proyectos = proyectos || [];
  } finally {
    proyectosCargando = false;
  }
  if (vista === 'proyectos') pintarProyectos();
}

function renderProyectos() {
  const sec = $('#vista-proyectos');
  sec.innerHTML = `
    <div class="proy-top">
      <div class="proy-title-group">
        <h1>Proyectos</h1>
        <p class="proy-sub">Código, hosting, base de datos y cuentas de cada proyecto. No guardes contraseñas ni claves aquí.</p>
      </div>
      <button type="button" id="abrir-proyecto" class="proy-btn-add">+ Nuevo proyecto</button>
    </div>
    <div class="proy-toolbar">
      <label class="proy-search-wrap" aria-label="Buscar proyectos">
        <svg class="proy-search-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <input id="proy-buscar" type="search" placeholder="Buscar por nombre, hosting, base de datos, cuenta o enlace…" value="${esc(proyectosFiltro)}" autocomplete="off">
      </label>
      <span id="proy-contador" class="proy-count"></span>
    </div>
    <div id="lista-proyectos"><p class="vacio">Cargando…</p></div>`;
  $('#abrir-proyecto', sec).addEventListener('click', () => abrirProyecto(null));
  const inputBuscar = $('#proy-buscar', sec);
  inputBuscar.addEventListener('input', () => {
    proyectosFiltro = inputBuscar.value;
    pintarProyectos();
  });
  if (proyectos === null) cargarProyectos();
  else pintarProyectos();
}

function datoProyecto(valor, html) {
  const s = String(valor ?? '').trim();
  if (!s) return '<span class="dato-vacio">—</span>';
  if (/^por confirmar\b/i.test(s)) return `<span class="proy-confirmar">${esc(s)}</span>`;
  return html || esc(s);
}

function enlaceSeguro(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch { return ''; }
}

function etiquetaUrlLimpia(href) {
  try {
    const u = new URL(href);
    const path = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '';
    const texto = u.hostname.replace(/^www\./, '') + path;
    return texto.length > 38 ? texto.slice(0, 35) + '…' : texto;
  } catch {
    return href;
  }
}

function extraerGithub(codigo) {
  const raw = String(codigo ?? '').trim();
  if (!raw) return null;
  const m = raw.match(/https?:\/\/github\.com\/([^\s)\]]+)/i);
  if (!m) return null;
  const urlCruda = m[0].replace(/[.,;]+$/, '');
  const href = enlaceSeguro(urlCruda);
  if (!href) return null;
  const slug = m[1].replace(/[.,;]+$/, '').replace(/\/+$/, '').replace(/\.git$/i, '');
  const visMatch = raw.match(/\((privado|público|publico)\)/i);
  const visibilidad = visMatch ? visMatch[1].toLowerCase().replace('publico', 'público') : '';
  const resto = raw
    .replace(m[0], '')
    .replace(/\((privado|público|publico)\)/ig, '')
    .replace(/[·|,-]+/g, ' ')
    .trim();
  return { href, slug, visibilidad, resto };
}

function htmlCuentasProyecto(valor) {
  const s = String(valor ?? '').trim();
  if (!s) return '';
  if (/^por confirmar\b/i.test(s)) return `<span class="proy-confirmar">${esc(s)}</span>`;
  const partes = s.split(/\s*[·|]\s*/).map((x) => x.trim()).filter(Boolean);
  if (partes.length <= 1) return esc(s);
  return `<div class="proy-chips">${partes.map((x) => `<span class="proy-chip">${esc(x)}</span>`).join('')}</div>`;
}

function copiarTextoSeguro(texto) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(texto);
  }
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      resolve();
    } catch (e) { reject(e); }
  });
}

function pintarProyectos() {
  const caja = $('#lista-proyectos');
  const contador = $('#proy-contador');
  if (!caja) return;
  if (proyectosError) {
    if (contador) contador.textContent = '';
    caja.innerHTML = `<p class="aviso">${esc(proyectosError)}</p>`;
    return;
  }
  const todos = proyectos || [];
  const q = proyectosFiltro.trim().toLowerCase();
  const lista = q ? todos.filter((p) => {
    const blob = [p.nombre, p.codigo, p.alojamiento, p.base_datos, p.cuentas, p.url_produccion, p.notas]
      .map((x) => String(x || ''))
      .join(' ')
      .toLowerCase();
    return blob.includes(q);
  }) : todos;

  if (contador) {
    const suf = todos.length === 1 ? 'proyecto' : 'proyectos';
    contador.textContent = q ? `${lista.length} de ${todos.length} ${suf}` : `${todos.length} ${suf}`;
  }

  if (!todos.length) {
    caja.innerHTML = '<p class="vacio">Todavía no hay proyectos.</p>';
    return;
  }
  if (!lista.length) {
    caja.innerHTML = '<p class="vacio">Ningún proyecto coincide con tu búsqueda.</p>';
    return;
  }

  caja.innerHTML = `<div class="proy-grid">${lista.map((p) => {
    const urlStr = String(p.url_produccion ?? '').trim();
    const urlHref = urlStr ? enlaceSeguro(urlStr) : '';
    const gh = extraerGithub(p.codigo);

    const pills = [];
    if (urlHref) {
      pills.push(`<span class="proy-pill-group">
        <a class="proy-pill proy-pill-web" href="${esc(urlHref)}" target="_blank" rel="noopener noreferrer" title="${esc(urlHref)}">
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
          <span>${esc(etiquetaUrlLimpia(urlHref))}</span>
          <span class="proy-ext" aria-hidden="true">↗</span>
        </a>
        <button type="button" class="proy-copy-btn" data-proy-copiar="${esc(urlHref)}" aria-label="Copiar enlace de ${esc(p.nombre)}">Copiar</button>
      </span>`);
    }
    if (gh) {
      pills.push(`<a class="proy-pill proy-pill-gh" href="${esc(gh.href)}" target="_blank" rel="noopener noreferrer" title="${esc(gh.href)}">
        <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.35 1.09 2.92.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>
        <span>${esc(gh.slug)}</span>
        ${gh.visibilidad ? `<em class="proy-vis-tag">${esc(gh.visibilidad)}</em>` : ''}
        <span class="proy-ext" aria-hidden="true">↗</span>
      </a>`);
    }

    const filas = [];
    const aloj = String(p.alojamiento ?? '').trim();
    const bd = String(p.base_datos ?? '').trim();
    const cuentas = String(p.cuentas ?? '').trim();
    const codigoTxt = String(p.codigo ?? '').trim();

    if (aloj) filas.push(`<div><dt>Publicado en</dt><dd>${datoProyecto(aloj)}</dd></div>`);
    if (bd) filas.push(`<div><dt>Base de datos</dt><dd>${datoProyecto(bd)}</dd></div>`);
    if (cuentas) filas.push(`<div><dt>Cuentas</dt><dd>${htmlCuentasProyecto(cuentas)}</dd></div>`);
    if (codigoTxt && !gh) filas.push(`<div><dt>Código</dt><dd>${datoProyecto(codigoTxt)}</dd></div>`);
    else if (gh && gh.resto) filas.push(`<div><dt>Código</dt><dd>${datoProyecto(gh.resto)}</dd></div>`);
    if (urlStr && !urlHref) filas.push(`<div><dt>Dirección web</dt><dd>${datoProyecto(urlStr)}</dd></div>`);

    const notas = String(p.notas ?? '').trim();

    return `<article class="proy-card">
      <header class="proy-head">
        <h2>${esc(p.nombre)}</h2>
        <div class="proy-acciones">
          <button type="button" class="secundario chico" data-proy-editar="${esc(p.id)}">Editar</button>
          <button type="button" class="proy-btn-del" data-proy-borrar="${esc(p.id)}" aria-label="Eliminar ${esc(p.nombre)}">Eliminar</button>
        </div>
      </header>
      ${pills.length ? `<div class="proy-links">${pills.join('')}</div>` : ''}
      ${filas.length ? `<dl class="proy-datos">${filas.join('')}</dl>` : '<p class="proy-sin-datos">Sin detalles registrados.</p>'}
      ${notas ? `<div class="proy-nota-box"><span>Notas</span><p class="proy-notas">${esc(notas)}</p></div>` : ''}
    </article>`;
  }).join('')}</div>`;

  caja.querySelectorAll('[data-proy-editar]').forEach((btn) => {
    btn.addEventListener('click', () => abrirProyecto(btn.getAttribute('data-proy-editar')));
  });
  caja.querySelectorAll('[data-proy-borrar]').forEach((btn) => {
    btn.addEventListener('click', () => borrarProyecto(btn.getAttribute('data-proy-borrar')));
  });
  caja.querySelectorAll('[data-proy-copiar]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.getAttribute('data-proy-copiar');
      if (!url) return;
      try {
        await copiarTextoSeguro(url);
        const prev = btn.textContent;
        btn.textContent = 'Copiado';
        btn.classList.add('copiado');
        setTimeout(() => {
          if (btn.isConnected) {
            btn.textContent = prev || 'Copiar';
            btn.classList.remove('copiado');
          }
        }, 1600);
      } catch {
        toast('No se pudo copiar el enlace.');
      }
    });
  });
}

function abrirProyecto(id) {
  const p = id ? (proyectos || []).find((x) => x.id === id) : null;
  const campos = CAMPOS_PROYECTO.map((c) => c.k === 'notas'
    ? `<label>${esc(c.label)} <textarea name="${c.k}" rows="3" maxlength="${c.max}">${esc(p?.[c.k] || '')}</textarea></label>`
    : `<label>${esc(c.label)} <input name="${c.k}" type="text" maxlength="${c.max}" placeholder="${esc(c.ph)}" value="${esc(p?.[c.k] || '')}"></label>`
  ).join('');
  abrirDialogo({
    titulo: p ? 'Editar proyecto' : 'Nuevo proyecto',
    ancho: true,
    ok: 'Guardar',
    cuerpo: `<div class="proy-form">
      <label>Nombre del proyecto <input name="nombre" type="text" maxlength="80" required value="${esc(p?.nombre || '')}"></label>
      ${campos}
      <p class="ayuda">Solo nombres, enlaces y cuentas. Nunca contraseñas, claves ni conexiones.</p>
      <p class="aviso" data-proy-msg role="alert" hidden></p>
    </div>`,
    onOk: async () => {
      const form = $('#form-dialogo');
      const msg = $('[data-proy-msg]', form);
      mostrarAviso(msg, '');
      const val = (n) => (form.elements[n]?.value || '').trim();
      if (!val('nombre')) { mostrarAviso(msg, ERRORES_PROYECTO.falta_nombre); return false; }
      const args = { p_id: p ? p.id : null, p_nombre: val('nombre') };
      for (const c of CAMPOS_PROYECTO) args['p_' + c.k] = val(c.k);
      try {
        const { data, error } = await sb.rpc('proyectos_guardar', args);
        if (error) throw error;
        if (!data?.ok) { mostrarAviso(msg, errorProyecto(data?.error)); return false; }
      } catch (err) {
        mostrarAviso(msg, errorProyecto('', err));
        return false;
      }
      await cargarProyectos();
      toast(p ? 'Proyecto actualizado.' : 'Proyecto agregado.');
      return true;
    }
  });
}

async function borrarProyecto(id) {
  const p = (proyectos || []).find((x) => x.id === id);
  if (!confirm(`¿Eliminar ${p?.nombre || 'este proyecto'} de la lista?`)) return;
  try {
    const { data, error } = await sb.rpc('proyectos_eliminar', { p_id: id });
    if (error) throw error;
    if (!data?.ok) { mostrarAviso($('#app-msg'), errorProyecto(data?.error)); return; }
  } catch (err) {
    mostrarAviso($('#app-msg'), errorProyecto('', err));
    return;
  }
  await cargarProyectos();
  toast('Proyecto eliminado.');
}
