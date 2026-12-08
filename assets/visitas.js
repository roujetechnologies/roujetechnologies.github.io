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
    } catch {}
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
    try { sessionStorage.setItem(GEO_KEY, dep); } catch {}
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

function iniciar() {
  const id = seccion();
  if (id) registrar(id);
  window.addEventListener('hashchange', () => {
    const next = seccion();
    if (next) registrar(next);
  });
}

iniciar();
