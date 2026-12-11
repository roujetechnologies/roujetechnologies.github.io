// Rouje Technologies® — catalog, mail, and the phone menu. Content stays visible without this file.
(() => {
  const apps = ['procesa', 'nexora', 'cortostudio', 'misfinanzas', 'shortmaker'];
  const links = document.querySelectorAll('.index a');

  const currentApp = () => {
    const id = (location.hash || '').replace('#', '');
    return apps.includes(id) ? id : 'procesa';
  };

  const markCurrent = () => {
    const id = currentApp();
    links.forEach((a) => {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  };

  if (links.length) {
    markCurrent();
    window.addEventListener('hashchange', markCurrent);
  }

  document.querySelectorAll('.sheet').forEach((sheet) => {
    const img = sheet.querySelector('.shot-img');
    const btns = [...sheet.querySelectorAll('.shot')];
    if (!img || !btns.length) return;
    let token = 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-pressed') === 'true') return;
        if (!btn.dataset.shot) return;
        const my = ++token;
        btns.forEach((item) => item.setAttribute('aria-pressed', item === btn ? 'true' : 'false'));
        const swap = () => {
          if (my !== token) return;
          const next = new Image();
          let applied = false;
          const apply = () => {
            if (applied || my !== token) return;
            applied = true;
            if (btn.dataset.w) img.width = Number(btn.dataset.w);
            if (btn.dataset.h) img.height = Number(btn.dataset.h);
            img.src = btn.dataset.shot;
            if (btn.dataset.alt) img.alt = btn.dataset.alt;
            img.classList.remove('is-fading');
          };
          next.onload = apply;
          next.onerror = apply;
          next.src = btn.dataset.shot;
          if (next.complete) apply();
        };
        if (reduce) { swap(); return; }
        img.classList.add('is-fading');
        window.setTimeout(swap, 180);
      });
    });
  });

  const form = document.querySelector('.composer');
  if (form) {
    form.addEventListener('submit', (event) => {
      const box = form.querySelector('textarea');
      if (!box) return;
      const body = box.value.trim();
      if (!body) {
        event.preventDefault();
        box.focus();
        return;
      }
      event.preventDefault();
      location.href = 'mailto:roujetechnologies@gmail.com?subject='
        + encodeURIComponent('Contacto desde la web de Rouje Technologies')
        + '&body=' + encodeURIComponent(body);
    });
  }

  const menu = document.querySelector('.menu');
  if (menu) {
    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => { menu.open = false; });
    });
  }
})();
