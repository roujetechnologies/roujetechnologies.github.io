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
  const priv = file.match(/^privacidad-(procesa|nexora|cortostudio|misfinanzas)(?:\.html)?$/);
  if (priv) return 'privacidad-' + priv[1];
  return HASH[(location.hash || '#inicio').toLowerCase()] || 'inicio';
}

async function registrar(id) {
  if (!id || id === ultima) return;
  ultima = id;
  try {
    const { error } = await sb.rpc('registrar_visita', { p_seccion: id });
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
