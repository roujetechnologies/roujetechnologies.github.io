import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';

const SUPABASE_URL = 'https://ubjcorwychblpbjxulwh.supabase.co';
const KEY = 'sb_publishable___I7onzSfTGUyjjHzqMIyw_cwVBIonA';

const HASH = {
  '': 'inicio',
  '#': 'inicio',
  '#inicio': 'inicio',
  '#apps': 'apps',
  '#procesa': 'procesa',
  '#nexora': 'nexora',
  '#cortostudio': 'cortostudio',
  '#misfinanzas': 'misfinanzas',
  '#shortmaker': 'shortmaker',
  '#mision': 'mision',
  '#instituciones': 'instituciones',
  '#contacto': 'contacto'
};

const sb = createClient(SUPABASE_URL, KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

let ultima = '';

function seccion() {
  if (/\/admin(?:\/|$)/i.test(location.pathname)) return null;
  const file = (location.pathname.split('/').pop() || '').toLowerCase();
  if (file.startsWith('google') && file.endsWith('.html')) return null;
  const priv = file.match(/^privacidad-(procesa|nexora|cortostudio|misfinanzas|shortmaker)(?:\.html)?$/);
  if (priv) return 'privacidad-' + priv[1];
  return HASH[(location.hash || '#inicio').toLowerCase()] || 'inicio';
}

// Departamento aproximado según la conexión (GeoJS, gratis y sin clave).
// Se consulta una sola vez por sesión del navegador y nunca frena la página.
const GEO_KEY = 'rouje-geo-departamento';
let geoPromesa = null;

function departamentoSesion() {
  if (geoPromesa) return geoPromesa;
  geoPromesa = (async () => {
    try {
      const guardado = sessionStorage.getItem(GEO_KEY);
      if (guardado !== null) return guardado;
    } catch { /* sin almacenamiento */ }
    let dep = '';
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ctrl.signal, credentials: 'omit' });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        dep = String(j.region || '').trim().slice(0, 60);
      }
    } catch {
      dep = '';
    }
    try { sessionStorage.setItem(GEO_KEY, dep); } catch { /* sin almacenamiento */ }
    return dep;
  })();
  return geoPromesa;
}

async function registrar(id) {
  if (!id || id === ultima) return;
  ultima = id;
  try {
    const dep = await departamentoSesion();
    const args = { p_seccion: id };
    if (dep) args.p_departamento = dep;
    const { error } = await sb.rpc('registrar_visita', args);
    if (error) ultima = '';
  } catch {
    ultima = '';
  }
}

const EV_ORIGEN = 'rouje-ev-origen';
const EV_DISP = 'rouje-ev-dispositivo';
const EV_SEC = 'rouje-ev-secciones';
const SECCIONES_CLAVE = ['apps', 'procesa', 'nexora', 'cortostudio', 'misfinanzas', 'shortmaker', 'instituciones', 'mision', 'contacto'];

function leerMarca(clave) {
  try { return sessionStorage.getItem(clave); } catch { return '1'; }
}
function guardarMarca(clave, valor) {
  try { sessionStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ }
}

async function evento(tipo, valor) {
  const v = String(valor || '').trim().toLowerCase().slice(0, 60);
  if (!v) return;
  try { await sb.rpc('registrar_evento_web', { p_tipo: tipo, p_valor: v }); } catch { /* la visita sigue */ }
}

function nombreConocido(texto) {
  const s = String(texto || '').toLowerCase();
  if (s.includes('tiktok')) return 'tiktok';
  if (s.includes('instagram')) return 'instagram';
  if (s.includes('facebook') || s.includes('fb.com')) return 'facebook';
  if (s.includes('whatsapp') || s.includes('wa.me')) return 'whatsapp';
  if (s.includes('youtube') || s.includes('youtu.be')) return 'youtube';
  if (s.includes('google')) return 'google';
  return '';
}

function tokenLimpio(texto) {
  return String(texto || '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 60);
}

function detectarOrigen() {
  const utm = new URLSearchParams(location.search).get('utm_source') || '';
  const porUtm = nombreConocido(utm);
  if (porUtm) return porUtm;
  const utmLimpio = tokenLimpio(utm);
  if (utmLimpio) return utmLimpio;
  const ref = document.referrer || '';
  if (!ref) return 'directo';
  const porRef = nombreConocido(ref);
  if (porRef) return porRef;
  try {
    const host = new URL(ref).hostname.replace(/^www\./, '').toLowerCase();
    if (!host || host === location.hostname) return 'directo';
    return tokenLimpio(host) || 'directo';
  } catch {
    return 'directo';
  }
}

function detectarDispositivo() {
  const ua = navigator.userAgent || '';
  const ipadEscritorio = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (/ipad/i.test(ua) || ipadEscritorio) return 'ipad';
  if (/iphone/i.test(ua)) return 'iphone';
  if (/android/i.test(ua)) return 'android';
  return 'pc';
}

function seccionesVistas() {
  try { return new Set(JSON.parse(sessionStorage.getItem(EV_SEC) || '[]')); }
  catch { return new Set(); }
}

function rastrearSeccion(id) {
  if (!id) return;
  const vistas = seccionesVistas();
  if (vistas.has(id)) return;
  vistas.add(id);
  guardarMarca(EV_SEC, JSON.stringify([...vistas]));
  evento('seccion', id);
}

function rastrearSesion() {
  if (!leerMarca(EV_ORIGEN)) {
    guardarMarca(EV_ORIGEN, '1');
    evento('origen', detectarOrigen());
  }
  if (!leerMarca(EV_DISP)) {
    guardarMarca(EV_DISP, '1');
    evento('dispositivo', detectarDispositivo());
  }
}

function clicDe(el) {
  const marcado = el.getAttribute('data-evento');
  if (marcado) return marcado;
  const href = el.getAttribute('href') || '';
  if (/wa\.me|whatsapp\.com/i.test(href)) return 'whatsapp';
  if (/nexora-roujetechnologies\.vercel\.app/i.test(href)) return 'abrir-nexora';
  if (/procesa/i.test(href) && /\.apk/i.test(href)) return 'descargar-procesa';
  if (/ingresa/i.test(href) && /\.apk/i.test(href)) return 'descargar-ingresa';
  return '';
}

function iniciar() {
  if (/\/admin(?:\/|$)/i.test(location.pathname)) return;
  rastrearSesion();
  const id = seccion();
  if (id) {
    registrar(id);
    rastrearSeccion(id);
  }
  window.addEventListener('hashchange', () => {
    const next = seccion();
    if (!next) return;
    registrar(next);
    rastrearSeccion(next);
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.target.id) rastrearSeccion(entry.target.id);
      }
    }, { threshold: 0.4 });
    for (const clave of SECCIONES_CLAVE) {
      const el = document.getElementById(clave);
      if (el) io.observe(el);
    }
  }
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('a, button');
    if (!el) return;
    const valor = clicDe(el);
    if (valor) evento('clic', valor);
  });
}

iniciar();
