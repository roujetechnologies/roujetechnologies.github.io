// Rouje Technologies® — shot swap, menu, mail, scroll reveal.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.bento').forEach((show) => {
    const shot = show.querySelector('.phone img');
    const btns = [...show.querySelectorAll('.feat')];
    if (!shot || !btns.length) return;
    let gen = 0;
    btns.forEach((b) => b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') === 'true') return;
      const my = ++gen;
      const apply = () => {
        btns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        if (b.dataset.shot) shot.src = b.dataset.shot;
        if (b.dataset.alt) shot.alt = b.dataset.alt;
      };
      const rect = shot.getBoundingClientRect();
      if (rect.bottom < 72 || rect.top > innerHeight - 72) {
        const frame = shot.closest('.phone');
        if (frame) frame.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'nearest' });
      }
      if (reduce.matches) {
        apply();
        return;
      }
      if (b.dataset.shot) {
        const preload = new Image();
        preload.src = b.dataset.shot;
      }
      let settled = false;
      const done = (ev) => {
        if (settled || my !== gen) return;
        if (ev && ev.propertyName && ev.propertyName !== 'opacity') return;
        settled = true;
        shot.removeEventListener('transitionend', done);
        apply();
        requestAnimationFrame(() => { if (my === gen) shot.classList.remove('is-leaving'); });
      };
      shot.classList.remove('is-leaving');
      void shot.offsetWidth;
      shot.addEventListener('transitionend', done);
      shot.classList.add('is-leaving');
      setTimeout(done, 420);
    }));
  });

  const form = document.querySelector('.composer');
  if (form) form.addEventListener('submit', (e) => {
    e.preventDefault();
    const box = form.querySelector('textarea');
    const body = box.value.trim();
    if (!body) { box.focus(); return; }
    location.href = 'mailto:roujetechnologies@gmail.com?subject=' + encodeURIComponent('Contacto desde la web de Rouje Technologies') + '&body=' + encodeURIComponent(body);
  });

  const toggle = document.getElementById('nav-toggle');
  const menuText = document.querySelector('.menu .sr');
  const setMenu = () => {
    if (!toggle || !menuText) return;
    menuText.textContent = toggle.checked ? 'Cerrar menú' : 'Menú';
  };
  if (toggle) {
    toggle.addEventListener('change', setMenu);
    document.querySelectorAll('#nav a').forEach((a) => a.addEventListener('click', () => {
      toggle.checked = false;
      setMenu();
    }));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.checked) {
        toggle.checked = false;
        setMenu();
      }
    });
    document.addEventListener('click', (e) => {
      if (!toggle.checked) return;
      if (e.target.closest && e.target.closest('.bar')) return;
      toggle.checked = false;
      setMenu();
    });
  }

  if (!reduce.matches && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('.bento').forEach((el) => {
      if (el.getBoundingClientRect().top <= innerHeight * 0.92) return;
      el.classList.add('pre');
      io.observe(el);
    });
  }
})();
