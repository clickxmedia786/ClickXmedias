(function () {
  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Mobile navigation toggle (if present)
  var mobileToggle = document.getElementById('mobile-nav-toggle');
  var mainNav = document.getElementById('main-nav');
  if (mobileToggle && mainNav && !mobileToggle.dataset.stitchBound) {
    mobileToggle.dataset.stitchBound = '1';
    mobileToggle.addEventListener('click', function () {
      var expanded = mobileToggle.getAttribute('aria-expanded') === 'true';
      mobileToggle.setAttribute('aria-expanded', String(!expanded));
      mainNav.classList.toggle('hidden');
      mainNav.classList.toggle('flex');
    });
  }

  // 2. Hero Interactive Pointer Constellation Grid
  var canvas = document.getElementById('hero-pointer-canvas');
  var coordsEl = document.getElementById('pointer-coords');
  if (canvas && canvas.getContext && !prefersReduced) {
    var ctx = canvas.getContext('2d');
    var width = 0;
    var height = 0;
    var pointer = { x: -999, y: -999, active: false };
    var dots = [];
    var spacing = 46;

    function buildGrid() {
      var rect = canvas.parentElement.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      dots = [];
      for (var x = spacing / 2; x < width; x += spacing) {
        for (var y = spacing / 2; y < height; y += spacing) {
          dots.push({ ox: x, oy: y, x: x, y: y, vx: 0, vy: 0, proximity: 0 });
        }
      }
    }

    function renderGrid() {
      ctx.clearRect(0, 0, width, height);
      var radius = 165;
      var activeNodes = [];

      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        var dx = pointer.x - d.ox;
        var dy = pointer.y - d.oy;
        var dist = Math.sqrt(dx * dx + dy * dy);

        if (pointer.active && dist < radius && dist > 0.1) {
          var force = (1 - dist / radius) * 16;
          d.vx += ((d.ox - (dx / dist) * force) - d.x) * 0.18;
          d.vy += ((d.oy - (dy / dist) * force) - d.y) * 0.18;
        } else {
          d.vx += (d.ox - d.x) * 0.12;
          d.vy += (d.oy - d.y) * 0.12;
        }

        d.vx *= 0.78;
        d.vy *= 0.78;
        d.x += d.vx;
        d.y += d.vy;

        var proximity = pointer.active ? Math.max(0, 1 - dist / radius) : 0;
        d.proximity = proximity;
        if (proximity > 0.2) activeNodes.push(d);

        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.4 + proximity * 2.4, 0, Math.PI * 2);
        ctx.fillStyle = proximity > 0.55
          ? 'rgba(238, 103, 53, ' + (0.35 + proximity * 0.5).toFixed(2) + ')'
          : (proximity > 0.15
            ? 'rgba(29, 78, 216, ' + (0.24 + proximity * 0.55).toFixed(2) + ')'
            : 'rgba(116, 118, 134, 0.18)');
        ctx.fill();

        if (proximity > 0.28) {
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.strokeStyle = 'rgba(29, 78, 216, ' + (proximity * 0.22).toFixed(2) + ')';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      for (var a = 0; a < activeNodes.length; a++) {
        for (var b = a + 1; b < activeNodes.length; b++) {
          var n1 = activeNodes[a];
          var n2 = activeNodes[b];
          var ndx = n1.x - n2.x;
          var ndy = n1.y - n2.y;
          if (Math.sqrt(ndx * ndx + ndy * ndy) < spacing * 1.65) {
            ctx.beginPath();
            ctx.moveTo(n1.x, n1.y);
            ctx.lineTo(n2.x, n2.y);
            ctx.strokeStyle = 'rgba(29, 78, 216, ' + (Math.min(n1.proximity, n2.proximity) * 0.24).toFixed(2) + ')';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      window.requestAnimationFrame(renderGrid);
    }

    buildGrid();
    window.addEventListener('resize', buildGrid);

    var heroSection = canvas.parentElement;
    heroSection.addEventListener('pointermove', function (e) {
      var rect = heroSection.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
      if (coordsEl) {
        coordsEl.textContent = 'X: ' + String(Math.round(pointer.x)).padStart(3, '0') + ' · Y: ' + String(Math.round(pointer.y)).padStart(3, '0');
      }
    });
    heroSection.addEventListener('pointerleave', function () {
      pointer.active = false;
    });

    window.requestAnimationFrame(renderGrid);
  }

  // 3. Spotlight & 3D Tilt Cards
  var activeFocusEl = document.getElementById('active-focus-label');
  document.querySelectorAll('.spotlight-card').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var rect = card.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      card.style.setProperty('--mouse-x', x + 'px');
      card.style.setProperty('--mouse-y', y + 'px');

      if (!prefersReduced) {
        var rx = ((y / rect.height) - 0.5) * -4;
        var ry = ((x / rect.width) - 0.5) * 4;
        card.style.setProperty('--card-rx', rx.toFixed(2) + 'deg');
        card.style.setProperty('--card-ry', ry.toFixed(2) + 'deg');
      }

      var title = card.getAttribute('data-service-title');
      if (title && activeFocusEl) {
        activeFocusEl.textContent = title;
      }
    });

    card.addEventListener('pointerleave', function () {
      card.style.setProperty('--card-rx', '0deg');
      card.style.setProperty('--card-ry', '0deg');
    });
  });

  // 4. Magnetic Buttons
  if (!prefersReduced) {
    document.querySelectorAll('.magnetic-btn').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var rect = btn.getBoundingClientRect();
        var mx = (e.clientX - (rect.left + rect.width / 2)) * 0.2;
        var my = (e.clientY - (rect.top + rect.height / 2)) * 0.2;
        btn.style.setProperty('--mag-x', mx.toFixed(1) + 'px');
        btn.style.setProperty('--mag-y', my.toFixed(1) + 'px');
      });
      btn.addEventListener('pointerleave', function () {
        btn.style.setProperty('--mag-x', '0px');
        btn.style.setProperty('--mag-y', '0px');
      });
    });
  }

  // 5. Step Cards Pointer Highlight & Preview Text
  var stepStatusText = document.getElementById('step-status-text');
  document.querySelectorAll('.step-card').forEach(function (step) {
    step.addEventListener('pointermove', function (e) {
      var rect = step.getBoundingClientRect();
      step.style.setProperty('--mouse-x', (e.clientX - rect.left) + 'px');
      step.style.setProperty('--mouse-y', (e.clientY - rect.top) + 'px');
    });
    step.addEventListener('pointerenter', function () {
      var detail = step.getAttribute('data-step-detail');
      if (detail && stepStatusText) {
        stepStatusText.textContent = detail;
      }
    });
  });

  // 6. Year auto-update
  var yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
