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

(function () { if (document.getElementById('cartoon-drop-layer')) return; var fxStyle = document.createElement('style'); fxStyle.textContent = '#cartoon-drop-layer{position:fixed;inset:0;pointer-events:none;z-index:50;overflow:hidden}.cartoon-drop-item{position:absolute;top:0;left:0;width:56px;height:56px;pointer-events:none;will-change:transform,opacity;filter:drop-shadow(0 8px 12px rgba(26,27,35,.18))}.cartoon-pop-ring{position:absolute;width:24px;height:24px;border-radius:9999px;border:3px solid #1D4ED8;pointer-events:none;transform:translate3d(-50%,-50%,0) scale(.4);opacity:.9;animation:cartoonPopRing 420ms cubic-bezier(.22,1,.36,1) forwards}@keyframes cartoonPopRing{to{transform:translate3d(-50%,-50%,0) scale(3.2);opacity:0}}#toggle-drop-fx{position:fixed;bottom:16px;left:16px;z-index:51;border:1px solid #1D4ED8;border-radius:9999px;padding:8px 12px;background:#fff;color:#1D4ED8;font:600 12px sans-serif;cursor:pointer}'; document.head.appendChild(fxStyle); var fxLayer = document.createElement('div'); fxLayer.id = 'cartoon-drop-layer'; fxLayer.setAttribute('aria-hidden', 'true'); document.body.appendChild(fxLayer); var fxToggle = document.createElement('button'); fxToggle.id = 'toggle-drop-fx'; fxToggle.type = 'button'; var fxOn = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); fxToggle.setAttribute('aria-label', 'Toggle cartoon click effects'); fxToggle.setAttribute('aria-pressed', String(fxOn)); fxToggle.innerHTML = '<span>FX: ' + (fxOn ? 'On' : 'Off') + '</span>'; document.body.appendChild(fxToggle);
               var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // 0. Cartoon Mouse-Hover Drop Physics (Yellow Bag, Add-to-Cart, Cartoon Phone, Cartoon Product)
      var dropLayer = document.getElementById('cartoon-drop-layer');
      var dropCounterEl = document.getElementById('drop-counter');
      var toggleBtn = document.getElementById('toggle-drop-fx');
      var dropEnabled = !prefersReduced;
      var dropCount = 0;
      var lastSpawn = 0;
      var activeDrops = [];
      var maxDrops = 24;

      var cartoonSvgs = [
        // 1. Yellow Shopping Bag (Cartoon)
        '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M17 16V13C17 9.134 20.134 6 24 6C27.866 6 31 9.134 31 13V16" stroke="#1A1B23" stroke-width="2.6" stroke-linecap="round"/>' +
          '<rect x="9" y="15" width="30" height="26" rx="6" fill="#FACC15" stroke="#1A1B23" stroke-width="2.6"/>' +
          '<path d="M19 23C19 25.5 21.2 27.5 24 27.5C26.8 27.5 29 25.5 29 23" stroke="#1A1B23" stroke-width="2.4" stroke-linecap="round"/>' +
          '<circle cx="19" cy="20" r="1.6" fill="#1A1B23"/><circle cx="29" cy="20" r="1.6" fill="#1A1B23"/>' +
        '</svg>',
        // 2. Add to Cart Logo (Cartoon)
        '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M7 11H12L16 30H35L39 17H14" fill="#DBEAFE" stroke="#1A1B23" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<circle cx="18.5" cy="37" r="3.2" fill="#FACC15" stroke="#1A1B23" stroke-width="2.4"/>' +
          '<circle cx="32.5" cy="37" r="3.2" fill="#FACC15" stroke="#1A1B23" stroke-width="2.4"/>' +
          '<circle cx="35" cy="12" r="7" fill="#1D4ED8" stroke="#1A1B23" stroke-width="2.2"/>' +
          '<path d="M35 9V15M32 12H38" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>' +
        '</svg>',
        // 3. Cartoon Phone Photo
        '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<rect x="13" y="5" width="22" height="38" rx="5" fill="#1D4ED8" stroke="#1A1B23" stroke-width="2.6"/>' +
          '<rect x="16.5" y="10" width="15" height="24" rx="2.5" fill="#FFFFFF" stroke="#1A1B23" stroke-width="1.8"/>' +
          '<circle cx="24" cy="38.5" r="1.8" fill="#FACC15"/>' +
          '<path d="M20 22L23 25L29 18.5" stroke="#16A34A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>',
        // 4. Cartoon Product Box / Tag
        '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<rect x="9" y="14" width="30" height="25" rx="5" fill="#FB923C" stroke="#1A1B23" stroke-width="2.6"/>' +
          '<path d="M9 21H39" stroke="#1A1B23" stroke-width="2.4"/>' +
          '<rect x="20" y="14" width="8" height="25" fill="#FACC15" stroke="#1A1B23" stroke-width="2.2"/>' +
          '<path d="M24 14C20.5 14 17 11.5 17 9C17 7 18.8 6 20.5 6C22.5 6 24 8.5 24 14Z" fill="#FACC15" stroke="#1A1B23" stroke-width="2.2"/>' +
          '<path d="M24 14C27.5 14 31 11.5 31 9C31 7 29.2 6 27.5 6C25.5 6 24 8.5 24 14Z" fill="#FACC15" stroke="#1A1B23" stroke-width="2.2"/>' +
        '</svg>'
      ];

      function spawnCartoonDrop(clientX, clientY, svgIndex, vxOverride, vyOverride) {
        if (!dropLayer || !dropEnabled) return;
        if (activeDrops.length >= maxDrops) {
          var oldest = activeDrops.shift();
          if (oldest && oldest.el.parentNode) oldest.el.parentNode.removeChild(oldest.el);
        }

        var el = document.createElement('div');
        el.className = 'cartoon-drop-item';
        var idx = typeof svgIndex === 'number' ? svgIndex % cartoonSvgs.length : Math.floor(Math.random() * cartoonSvgs.length);
        el.innerHTML = cartoonSvgs[idx];
        dropLayer.appendChild(el);

        var item = {
          el: el,
          x: clientX - 28 + (Math.random() - 0.5) * 16,
          y: clientY - 28,
          vx: typeof vxOverride === 'number' ? vxOverride : (Math.random() - 0.5) * 3.6,
          vy: typeof vyOverride === 'number' ? vyOverride : (-5.2 - Math.random() * 2.4),
          rot: (Math.random() - 0.5) * 28,
          vrot: (Math.random() - 0.5) * 7,
          life: 1
        };
        activeDrops.push(item);

        dropCount += 1;
        if (dropCounterEl) dropCounterEl.textContent = String(dropCount);
      }

      function spawnCartoonBurst(clientX, clientY) {
        if (!dropEnabled || !dropLayer) return;
        var ring = document.createElement('div');
        ring.className = 'cartoon-pop-ring';
        ring.style.left = clientX + 'px';
        ring.style.top = clientY + 'px';
        dropLayer.appendChild(ring);
        window.setTimeout(function () {
          if (ring.parentNode) ring.parentNode.removeChild(ring);
        }, 450);

        var velocities = [-4.2, -1.6, 1.6, 4.2];
        for (var i = 0; i < cartoonSvgs.length; i++) {
          spawnCartoonDrop(clientX, clientY, i, velocities[i] + (Math.random() - 0.5) * 0.9, -5.6 - Math.random() * 2.6);
        }
      }

      function tickDrops() {
        for (var i = activeDrops.length - 1; i >= 0; i--) {
          var d = activeDrops[i];
          d.vy += 0.34;
          d.x += d.vx;
          d.y += d.vy;
          d.rot += d.vrot;
          d.life -= 0.016;

          if (d.life <= 0 || d.y > window.innerHeight + 60) {
            if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
            activeDrops.splice(i, 1);
          } else {
            d.el.style.transform = 'translate3d(' + d.x.toFixed(1) + 'px, ' + d.y.toFixed(1) + 'px, 0) rotate(' + d.rot.toFixed(1) + 'deg) scale(' + (0.75 + d.life * 0.25).toFixed(2) + ')';
            d.el.style.opacity = Math.min(1, d.life * 1.4).toFixed(2);
          }
        }
        window.requestAnimationFrame(tickDrops);
      }

      if (!prefersReduced) {
        window.addEventListener('click', function (e) {
          if (toggleBtn && toggleBtn.contains(e.target)) return;
          spawnCartoonBurst(e.clientX, e.clientY);
        });
        window.requestAnimationFrame(tickDrops);
      }

      if (toggleBtn) {
        toggleBtn.addEventListener('click', function () {
          dropEnabled = !dropEnabled;
          toggleBtn.setAttribute('aria-pressed', String(dropEnabled));
          var label = toggleBtn.querySelector('span');
          if (label) label.textContent = dropEnabled ? 'FX: On' : 'FX: Off';
        });
      }
})();
