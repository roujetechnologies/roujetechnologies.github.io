// Rouje Technologies® — enlaces, pantallas, menú, animaciones y fondo 3D. Todo el contenido se ve sin este archivo.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1) Botones de cada app desde assets/enlaces.js
  var L = window.ROUJE_LINKS;
  if (L && L.apps) {
    document.querySelectorAll('[data-app-cta]').forEach(function (a) {
      var c = L.apps[a.getAttribute('data-app-cta')];
      if (!c) return;
      var label = a.querySelector('span');
      if (c.url) {
        a.href = c.url;
        a.classList.remove('btn-wa');
        var ico = a.querySelector('svg'); if (ico) ico.remove();
        if (c.evento) a.setAttribute('data-evento', c.evento);
      } else if (c.mensaje && L.whatsapp) {
        a.href = 'https://wa.me/' + L.whatsapp + '?text=' + encodeURIComponent(c.mensaje);
      }
      if (c.texto && label) label.textContent = c.texto;
    });
  }

  // 2) Cambiar pantallas de cada app
  document.querySelectorAll('.app').forEach(function (app) {
    var img = app.querySelector('.shot-img');
    var btns = Array.prototype.slice.call(app.querySelectorAll('.shot'));
    if (!img || !btns.length) return;
    var token = 0;
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.getAttribute('aria-pressed') === 'true') return;
        var my = ++token;
        btns.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        var apply = function () {
          if (my !== token) return;
          if (btn.dataset.w) img.width = Number(btn.dataset.w);
          if (btn.dataset.h) img.height = Number(btn.dataset.h);
          img.src = btn.dataset.shot;
          if (btn.dataset.alt) img.alt = btn.dataset.alt;
          img.classList.remove('is-fading');
        };
        var next = new Image();
        next.onload = next.onerror = function () { if (reduce) apply(); else setTimeout(apply, 160); };
        if (!reduce) img.classList.add('is-fading');
        next.src = btn.dataset.shot;
      });
    });
  });

  // 3) Aparecer al bajar, en cascada dentro de cada bloque
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var groups = new Map();
    items.forEach(function (el) {
      var p = el.parentElement;
      var n = groups.get(p) || 0;
      el.style.setProperty('--d', (n * 0.08) + 's');
      groups.set(p, n + 1);
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // 4) Menú del celular
  var menu = document.querySelector('.menu');
  if (menu) {
    menu.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { menu.open = false; }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu.open = false; });
    document.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  }

  // 5) Formulario de correo
  var form = document.querySelector('.composer');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var box = form.querySelector('textarea');
      var body = box ? box.value.trim() : '';
      if (!body) { if (box) box.focus(); return; }
      location.href = 'mailto:roujetechnologies@gmail.com?subject=' + encodeURIComponent('Contacto desde la web de Rouje Technologies') + '&body=' + encodeURIComponent(body);
    });
  }

  // 6) Fondo 3D sutil: una esfera de puntos que gira detrás de los equipos
  var cv = document.querySelector('.orbit');
  if (cv && cv.getContext) {
    var ctx = cv.getContext('2d');
    var N = 420, pts = [], gold = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < N; i++) {
      var y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), t = gold * i;
      pts.push([Math.cos(t) * r, y, Math.sin(t) * r]);
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2), size = 0;
    var fit = function () {
      var w = cv.clientWidth || 600;
      if (w === size) return;
      size = w; cv.width = w * dpr; cv.height = w * dpr;
    };
    var angle = 0.6, running = false, visible = true, last = 0;
    var draw = function () {
      fit();
      var W = cv.width, c = W / 2, R = W * 0.4;
      ctx.clearRect(0, 0, W, W);
      var ca = Math.cos(angle), sa = Math.sin(angle), tilt = 0.42, ct = Math.cos(tilt), st = Math.sin(tilt);
      for (var k = 0; k < N; k++) {
        var p = pts[k];
        var x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca, yy = p[1];
        var y2 = yy * ct - z * st, z2 = yy * st + z * ct;
        var depth = (z2 + 1) / 2;
        ctx.globalAlpha = 0.12 + depth * 0.5;
        ctx.fillStyle = '#2b5cff';
        ctx.beginPath();
        ctx.arc(c + x * R, c + y2 * R, (0.6 + depth * 1.5) * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    var loop = function (ts) {
      if (!running) return;
      if (ts - last > 30) { angle += 0.0032; draw(); last = ts; }
      requestAnimationFrame(loop);
    };
    var start = function () { if (!running && visible && !document.hidden && !reduce) { running = true; requestAnimationFrame(loop); } };
    var stop = function () { running = false; };
    draw();
    if (!reduce) {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (e) { visible = e[0].isIntersecting; visible ? start() : stop(); }).observe(cv);
      }
      document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
      window.addEventListener('resize', function () { size = 0; draw(); });
      start();
    }
  }
})();
