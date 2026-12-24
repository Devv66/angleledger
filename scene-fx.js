// AngleLedger interactive scene layer (reel upgrade).
// Scope reticle tracks the cursor with spring lag, angle cones swing
// toward it, a radar sweep flares blips, hero type and scope tilt in 3D,
// scroll shifts the scene and staggers panels in, cards tilt with glare,
// buttons are magnetic, heat cells glow in a wave, clicking the hero
// fires a scope-zoom pulse. Decorative only: app logic lives in app.js
// and core.js and is untouched. Guards: prefers-reduced-motion turns the
// whole layer calm, coarse pointers lose the reticle and tilt, the canvas
// pauses off-screen or when the tab is hidden, DPR is capped.
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var hero = document.querySelector(".hero");
  var scopeEl = document.querySelector(".hero-scope");
  var copyEl = document.querySelector(".hero-copy");
  var demo = /[?&]fx=demo\b/.test(location.search);

  document.body.classList.add("fx-armed");

  /* ---------------- scroll progress + scene shift vars ---------------- */
  var bar = document.createElement("div");
  bar.className = "fx-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  var readout = document.createElement("div");
  readout.className = "fx-progress-readout";
  readout.setAttribute("aria-hidden", "true");
  document.body.appendChild(readout);

  var scrollVel = 0, lastScrollY = window.scrollY, readoutTimer = 0;
  function onScroll() {
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? y / max : 0;
    bar.style.width = (p * 100).toFixed(2) + "%";
    document.documentElement.style.setProperty("--fx-scroll", String(y));
    if (hero) {
      var hp = Math.min(1, Math.max(0, y / Math.max(1, hero.offsetHeight)));
      document.documentElement.style.setProperty("--fx-hero-p", hp.toFixed(3));
    }
    scrollVel += (y - lastScrollY) * 0.35;
    lastScrollY = y;
    if (!reduced && fine) {
      readout.textContent = "SCENE " + String(Math.round(p * 100)).padStart(3, "0") + "%";
      readout.classList.add("fx-on");
      clearTimeout(readoutTimer);
      readoutTimer = setTimeout(function () { readout.classList.remove("fx-on"); }, 900);
    }
  }
  addEventListener("scroll", onScroll, { passive: true });

  /* ---------------- kinetic hero type ---------------- */
  var h1 = hero ? hero.querySelector("h1") : null;
  if (h1 && !reduced) {
    h1.setAttribute("aria-label", h1.textContent.replace(/\s+/g, " ").trim());
    var lines = [[]];
    Array.prototype.slice.call(h1.childNodes).forEach(function (node) {
      if (node.nodeName === "BR") lines.push([]);
      else lines[lines.length - 1].push(node);
    });
    h1.textContent = "";
    lines.forEach(function (nodes, i) {
      var line = document.createElement("span");
      line.className = "fx-line";
      line.setAttribute("aria-hidden", "true");
      var inner = document.createElement("span");
      inner.className = "fx-line-inner";
      inner.style.setProperty("--i", String(i));
      nodes.forEach(function (n) { inner.appendChild(n); });
      line.appendChild(inner);
      h1.appendChild(line);
    });
  }

  /* ---------------- panel reveals + active scene ---------------- */
  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));
  var navLinks = {};
  document.querySelectorAll(".command-nav a").forEach(function (a) {
    navLinks[a.getAttribute("href").slice(1)] = a;
  });
  function staggerChildren(panel) {
    var kids = panel.querySelectorAll(
      ".panel-head, .controls, .note, .table-scroll, .map-frame, .privacy-list li");
    kids.forEach(function (kid, i) { kid.style.setProperty("--i", String(Math.min(i, 7))); });
  }
  function rowStagger(panel) {
    panel.querySelectorAll("tbody tr").forEach(function (tr, i) {
      tr.style.setProperty("--i", String(Math.min(i, 10)));
      tr.classList.remove("fx-row-in");
      void tr.offsetWidth;
      tr.classList.add("fx-row-in");
    });
  }
  if (reduced || !("IntersectionObserver" in window)) {
    panels.forEach(function (p) { p.classList.add("fx-in"); });
  } else {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add("fx-in");
        rowStagger(e.target);
        revealIO.unobserve(e.target);
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -36px 0px" });
    panels.forEach(function (p, i) {
      p.classList.add("fx-reveal");
      p.style.setProperty("--fx-stagger", String(i % 2));
      staggerChildren(p);
      revealIO.observe(p);
    });
    var activeIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        panels.forEach(function (p) { p.classList.toggle("fx-active", p === e.target); });
        var head = e.target.querySelector("h2[id]");
        Object.keys(navLinks).forEach(function (id) {
          navLinks[id].classList.toggle("fx-nav-on", !!head && head.id === id);
        });
      });
    }, { rootMargin: "-42% 0px -48% 0px" });
    panels.forEach(function (p) { activeIO.observe(p); });
  }

  /* re-stagger table rows after filter re-renders (app.js owns the DOM) */
  if (!reduced && "MutationObserver" in window) {
    document.querySelectorAll("tbody").forEach(function (tbody) {
      var pending = 0;
      new MutationObserver(function () {
        var panel = tbody.closest(".panel");
        if (!panel || !panel.classList.contains("fx-in")) return;
        clearTimeout(pending);
        pending = setTimeout(function () { rowStagger(panel); }, 30);
      }).observe(tbody, { childList: true });
    });
  }

  requestAnimationFrame(function () {
    document.body.classList.add("fx-ready");
    onScroll();
  });


  /* ---------------- reel layer: marquee ticker under hero ------------- */
  if (hero) {
    var ticker = document.createElement("div");
    ticker.className = "fx-ticker";
    ticker.setAttribute("aria-hidden", "true");
    var words = ["HOLDER SHARE", "SETUP ZONES", "DEPTH READ", "ECONOMY BUY RATE",
      "FIRST-CONTACT TIMING", "COUNTER-STRAT NOTES", "SYNTHETIC SAMPLE DATA",
      "BROWSER-ONLY", "NOTHING UPLOADED", "ANGLE LEDGER"];
    var trackHtml = "";
    for (var rep = 0; rep < 2; rep++) {
      trackHtml += '<span class="fx-ticker-track">' + words.map(function (w) {
        return '<span class="fx-ticker-word">' + w + '</span><span class="fx-ticker-sep">///</span>';
      }).join("") + "</span>";
    }
    ticker.innerHTML = '<div class="fx-ticker-inner">' + trackHtml + "</div>";
    hero.after(ticker);
  }

  /* kinetic panel headings: letters rise when the scene activates */
  if (!reduced) {
    document.querySelectorAll(".panel-head h2").forEach(function (h2) {
      var text = h2.textContent;
      h2.setAttribute("aria-label", text);
      h2.textContent = "";
      text.split("").forEach(function (ch, i) {
        var sp = document.createElement("span");
        sp.className = "fx-char";
        sp.setAttribute("aria-hidden", "true");
        sp.style.setProperty("--i", String(i));
        sp.textContent = ch === " " ? "\u00a0" : ch;
        h2.appendChild(sp);
      });
    });
  }

  /* scroll scene phase: accent atmosphere shifts per active panel */
  if (!reduced && "IntersectionObserver" in window) {
    var sceneIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var idx = panels.indexOf(e.target);
        document.body.dataset.fxScene = String(idx % 3);
        e.target.classList.add("fx-scene-live");
        /* heatmap auto-wave + map pulse stagger when scene goes live */
        e.target.querySelectorAll("td.heat").forEach(function (td, i) {
          td.style.setProperty("--i", String(i % 14));
          td.classList.remove("fx-heat-sweep"); void td.offsetWidth;
          td.classList.add("fx-heat-sweep");
        });
        e.target.querySelectorAll(".map-point").forEach(function (pt, i) {
          pt.style.setProperty("--i", String(i % 24));
          pt.classList.add("fx-map-pulse");
        });
      });
    }, { rootMargin: "-38% 0px -50% 0px" });
    panels.forEach(function (pn) { sceneIO.observe(pn); });
  }

  if (reduced || !hero) return;

  /* ---------------- hero frame brackets ---------------- */
  var frame = document.createElement("div");
  frame.className = "fx-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.innerHTML = "<i></i><i></i><i></i><i></i>";
  hero.appendChild(frame);

  /* ---------------- shared pointer state ---------------- */
  var mouse = {
    clientX: -9999, clientY: -9999,   // real cursor, viewport space
    x: -9999, y: -9999,               // scene target, hero space
    live: false,                      // real cursor has entered the hero
    inside: false
  };
  var ret = { x: -9999, y: -9999, vx: 0, vy: 0 };        // reticle spring
  var tilt = { x: 0, y: 0, tx: 0, ty: 0 };               // hero 3D tilt
  var heroVisible = true, raf = 0, lastT = performance.now();
  var t0 = performance.now();

  /* ---------------- reticle follower ---------------- */
  var reticle = null, retLabel = null;
  if (fine) {
    reticle = document.createElement("div");
    reticle.className = "fx-reticle";
    reticle.setAttribute("aria-hidden", "true");
    reticle.innerHTML =
      '<span class="fx-r-ticks"><i></i><i></i><i></i><i></i></span>' +
      '<span class="fx-r-ring"></span><span class="fx-r-dot"></span>' +
      '<span class="fx-r-label"></span>';
    document.body.appendChild(reticle);
    retLabel = reticle.querySelector(".fx-r-label");
  }
  var INTERACTIVE = "a, button, select, input, label, .summary-item, .notes li, td.heat, .map-point";
  function setLock(on, text) {
    if (!reticle) return;
    reticle.classList.toggle("fx-lock", on);
    if (on && text) retLabel.textContent = text;
  }
  if (fine) {
    document.addEventListener("pointerover", function (e) {
      var hit = e.target.closest ? e.target.closest(INTERACTIVE) : null;
      setLock(!!hit, hit ? "LOCK" : "");
    }, { passive: true });
    document.addEventListener("focusin", function (e) {
      if (e.target.closest && e.target.closest("a, button, select, input")) setLock(true, "FOCUS");
    });
    document.addEventListener("focusout", function () { setLock(false); });
    document.addEventListener("pointerdown", function () {
      if (reticle) reticle.classList.add("fx-press");
    }, { passive: true });
    document.addEventListener("pointerup", function () {
      if (reticle) reticle.classList.remove("fx-press");
    }, { passive: true });
  }

  /* ---------------- canvas scene ---------------- */
  var canvas = document.createElement("canvas");
  canvas.className = "fx-canvas";
  canvas.setAttribute("aria-hidden", "true");
  hero.prepend(canvas);
  var ctx = canvas.getContext("2d");
  var W = 0, H = 0, scopeC = { x: 0, y: 0, r: 120 };

  function measure() {
    var r = hero.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, fine ? 1.5 : 1.25);
    W = r.width; H = r.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (scopeEl) {
      var s = scopeEl.getBoundingClientRect();
      scopeC.x = s.left - r.left + s.width / 2;
      scopeC.y = s.top - r.top + s.height / 2;
      scopeC.r = s.width / 2;
    } else {
      scopeC.x = W * 0.78; scopeC.y = H * 0.52; scopeC.r = Math.min(W, H) * 0.34;
    }
    if (demo) {
      mouse.x = W * 0.62; mouse.y = H * 0.34; mouse.live = true; mouse.inside = true;
      mouse.clientX = r.left + mouse.x; mouse.clientY = r.top + mouse.y;
      ret.x = mouse.clientX; ret.y = mouse.clientY;
      if (reticle) reticle.classList.add("fx-on");
      tilt.tx = 0.45; tilt.ty = -0.3;
    }
  }
  measure();
  var resizeTimer = 0;
  addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measure, 120);
  });

  /* deterministic blips so the radar reads the same every load */
  var seed = 1337;
  function rand() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  var blips = [];
  var blipCount = fine ? 34 : 18;
  for (var bi = 0; bi < blipCount; bi++) {
    var ba = rand() * Math.PI * 2, br = Math.sqrt(rand());
    blips.push({ a: ba, r: br, energy: 0, hue: rand() });
  }

  /* angle cones: main scope cone plus two flank cones, each with its
     own spring so they swing toward the cursor at different rates */
  var cones = [
    { anchor: function () { return scopeC; }, angle: -0.6, vel: 0, k: 0.045, half: 0.17, len: 0, rgb: "240,166,60", label: true },
    { anchor: function () { return { x: W * 0.05, y: H * 0.92 }; }, angle: -0.9, vel: 0, k: 0.02, half: 0.13, len: 380, rgb: "87,176,140", label: false },
    { anchor: function () { return { x: W * 0.97, y: H * 0.08 }; }, angle: 2.4, vel: 0, k: 0.028, half: 0.13, len: 340, rgb: "198,91,74", label: false }
  ];
  var trail = [], shocks = [];
  var dust = [];
  var dustCount = fine ? 90 : 36;
  for (var di2 = 0; di2 < dustCount; di2++) {
    dust.push({ x: rand(), y: rand(), z: 0.3 + rand() * 0.7,
      vx: (rand() - 0.5) * 0.0006, vy: -(0.0002 + rand() * 0.0007), tw: rand() * 6.28 });
  }
  var tracers = [], shells = [];

  function angleLerpSpring(cone, target) {
    var diff = target - cone.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    cone.vel += diff * cone.k;
    cone.vel *= 0.82;
    cone.angle += cone.vel;
  }

  function drawScene(t) {
    var nx = mouse.live ? (mouse.x / Math.max(1, W) - 0.5) : 0;
    var ny = mouse.live ? (mouse.y / Math.max(1, H) - 0.5) : 0;
    var par = Math.min(window.scrollY * 0.14, 90);
    ctx.clearRect(0, 0, W, H);

    /* layered tactical grid, two parallax depths */
    var layers = [
      { step: 46, alpha: 0.05, ox: -nx * 14, oy: -ny * 10 - par * 0.35 },
      { step: 138, alpha: 0.09, ox: -nx * 30, oy: -ny * 20 - par * 0.7 }
    ];
    layers.forEach(function (L) {
      ctx.strokeStyle = "rgba(236,231,220," + L.alpha + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = ((L.ox % L.step) + L.step) % L.step; gx < W; gx += L.step) {
        ctx.moveTo(gx, 0); ctx.lineTo(gx, H);
      }
      for (var gy = ((L.oy % L.step) + L.step) % L.step; gy < H; gy += L.step) {
        ctx.moveTo(0, gy); ctx.lineTo(W, gy);
      }
      ctx.stroke();
    });

    /* perspective floor grid rolling toward the viewer */
    var horizon = H * 0.78 - par * 0.4;
    var vpx = W * 0.5 + nx * 90;
    ctx.strokeStyle = "rgba(240,166,60,0.13)";
    ctx.beginPath();
    for (var fi = -8; fi <= 8; fi++) {
      ctx.moveTo(vpx + fi * 26, horizon);
      ctx.lineTo(vpx + fi * (W * 0.16), H + 10);
    }
    ctx.stroke();
    for (var fj = 0; fj < 7; fj++) {
      var fp = ((fj / 7) + (t * 0.045) % (1 / 7)) % 1;
      var fy = horizon + Math.pow(fp, 2.1) * (H - horizon + 14);
      ctx.strokeStyle = "rgba(240,166,60," + (0.03 + fp * 0.13).toFixed(3) + ")";
      ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(W, fy); ctx.stroke();
    }

    /* radar rings around the DOM scope */
    var cx = scopeC.x, cy = scopeC.y - par * 0.25, R = scopeC.r;
    [1.28, 1.0, 0.68, 0.38].forEach(function (s, k) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(240,166,60," + (0.3 - k * 0.055) + ")";
      ctx.setLineDash(k === 0 ? [3, 9] : []);
      ctx.arc(cx, cy, R * s, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    /* degree ticks on the outer ring, rotating slowly */
    ctx.strokeStyle = "rgba(240,166,60,0.4)";
    ctx.beginPath();
    for (var ti = 0; ti < 36; ti++) {
      var ta = (ti / 36) * Math.PI * 2 + t * 0.03;
      var tr1 = R * 1.28, tr2 = tr1 + (ti % 9 === 0 ? 12 : 6);
      ctx.moveTo(cx + Math.cos(ta) * tr1, cy + Math.sin(ta) * tr1);
      ctx.lineTo(cx + Math.cos(ta) * tr2, cy + Math.sin(ta) * tr2);
    }
    ctx.stroke();

    /* radar sweep with trailing fade; blips flare as it passes */
    var sweep = t * 0.7;
    for (var si = 0; si < 26; si++) {
      var sa = sweep - si * 0.028;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R * 1.24, sa - 0.03, sa);
      ctx.closePath();
      ctx.fillStyle = "rgba(240,166,60," + (0.11 * (1 - si / 26)).toFixed(3) + ")";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.strokeStyle = "rgba(240,166,60,0.75)";
    ctx.lineWidth = 1.4;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * R * 1.24, cy + Math.sin(sweep) * R * 1.24);
    ctx.stroke();
    ctx.lineWidth = 1;
    blips.forEach(function (b) {
      var bx = cx + Math.cos(b.a) * b.r * R * 1.2;
      var by = cy + Math.sin(b.a) * b.r * R * 1.2;
      var d = Math.atan2(Math.sin(b.a - sweep), Math.cos(b.a - sweep));
      if (Math.abs(d) < 0.05) b.energy = 1;
      b.energy *= 0.965;
      var near = mouse.live ? Math.max(0, 1 - Math.hypot(bx - mouse.x, by - mouse.y) / 200) : 0;
      var a = 0.14 + b.energy * 0.8 + near * 0.5;
      var col = b.hue > 0.82 ? "87,176,140" : b.hue > 0.68 ? "198,91,74" : "240,166,60";
      ctx.beginPath();
      ctx.fillStyle = "rgba(" + col + "," + Math.min(1, a).toFixed(3) + ")";
      ctx.arc(bx, by, 1.8 + b.energy * 2.6 + near * 1.6, 0, Math.PI * 2);
      ctx.fill();
      if (b.energy > 0.55) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(" + col + "," + (b.energy * 0.55).toFixed(3) + ")";
        ctx.arc(bx, by, 6 + (1 - b.energy) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    /* scan band drifting down the hero */
    var bandY = ((t * 46) % (H + 160)) - 80;
    var band = ctx.createLinearGradient(0, bandY - 42, 0, bandY + 42);
    band.addColorStop(0, "rgba(240,166,60,0)");
    band.addColorStop(0.5, "rgba(240,166,60,0.05)");
    band.addColorStop(1, "rgba(240,166,60,0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, bandY - 42, W, 84);

    /* scene target: cursor, or an idle orbit so the desk stays alive */
    var tx, ty;
    if (mouse.live) { tx = mouse.x; ty = mouse.y; }
    else {
      tx = cx + Math.cos(t * 0.42) * R * 1.55;
      ty = cy + Math.sin(t * 0.61) * R * 0.95;
    }

    /* angle cones swing toward the target */
    cones.forEach(function (cone, ci) {
      var an = cone.anchor();
      var ay = ci === 0 ? cy : an.y;
      var target = Math.atan2(ty - ay, tx - an.x);
      if (!mouse.live) target += Math.sin(t * 0.5 + ci * 2.1) * 0.22;
      angleLerpSpring(cone, target);
      var dist = Math.hypot(tx - an.x, ty - ay);
      var len = cone.len ? Math.min(cone.len, dist + 90) : Math.max(150, dist);
      var tipX = an.x + Math.cos(cone.angle) * len;
      var tipY = ay + Math.sin(cone.angle) * len;
      var grad = ctx.createLinearGradient(an.x, ay, tipX, tipY);
      grad.addColorStop(0, "rgba(" + cone.rgb + ",0.20)");
      grad.addColorStop(1, "rgba(" + cone.rgb + ",0.015)");
      ctx.beginPath();
      ctx.moveTo(an.x, ay);
      ctx.arc(an.x, ay, len, cone.angle - cone.half, cone.angle + cone.half);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(" + cone.rgb + ",0.5)";
      ctx.beginPath();
      ctx.moveTo(an.x, ay);
      ctx.lineTo(an.x + Math.cos(cone.angle - cone.half) * len,
                 ay + Math.sin(cone.angle - cone.half) * len);
      ctx.moveTo(an.x, ay);
      ctx.lineTo(an.x + Math.cos(cone.angle + cone.half) * len,
                 ay + Math.sin(cone.angle + cone.half) * len);
      ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = "rgba(" + cone.rgb + ",0.95)";
      ctx.arc(an.x, ay, 3, 0, Math.PI * 2);
      ctx.fill();
      if (cone.label) {
        /* bearing arc + readout: the ledger angle, live */
        var bearing = ((Math.atan2(-(ty - ay), tx - an.x) * 180 / Math.PI) + 360) % 360;
        ctx.beginPath();
        ctx.strokeStyle = "rgba(240,166,60,0.85)";
        ctx.lineWidth = 1.6;
        ctx.arc(an.x, ay, 58, -Math.PI / 2, cone.angle, cone.angle < -Math.PI / 2);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.font = "600 12px ui-monospace, monospace";
        ctx.fillStyle = "rgba(255,214,140,0.96)";
        ctx.fillText(bearing.toFixed(1) + " DEG", an.x + 66, ay - 30);
        ctx.fillStyle = "rgba(236,231,220,0.55)";
        ctx.fillText("RNG " + Math.round(dist), an.x + 66, ay - 14);
      }
    });

    /* sightline + full-hero crosshair through the target */
    ctx.strokeStyle = "rgba(240,166,60,0.16)";
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(tx, 0); ctx.lineTo(tx, H);
    ctx.moveTo(0, ty); ctx.lineTo(W, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(240,166,60,0.45)";
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(tx, ty);
    ctx.stroke();
    /* target brackets */
    var bs = 15 + Math.sin(t * 3.2) * 2.5;
    ctx.strokeStyle = "rgba(240,166,60,0.95)";
    ctx.lineWidth = 1.6;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(tx + c[0] * bs, ty + c[1] * bs - c[1] * 7);
      ctx.lineTo(tx + c[0] * bs, ty + c[1] * bs);
      ctx.lineTo(tx + c[0] * bs - c[0] * 7, ty + c[1] * bs);
      ctx.stroke();
    });
    ctx.lineWidth = 1;
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillStyle = "rgba(236,231,220,0.6)";
    ctx.fillText("X " + String(Math.max(0, Math.round(tx))).padStart(4, "0") +
                 "  Y " + String(Math.max(0, Math.round(ty))).padStart(4, "0"),
                 tx + 22, ty + 26);


    /* drifting dust particle field, repelled by the cursor */
    dust.forEach(function (d) {
      d.x += d.vx + Math.sin(t * 0.6 + d.tw) * 0.00012;
      d.y += d.vy;
      if (d.y < -0.02) { d.y = 1.02; d.x = rand(); }
      if (d.x < -0.02) d.x = 1.02; if (d.x > 1.02) d.x = -0.02;
      var px = d.x * W - nx * 26 * d.z, py = d.y * H - ny * 18 * d.z - par * 0.3 * d.z;
      if (mouse.live) {
        var dx = px - mouse.x, dy = py - mouse.y, dd = Math.hypot(dx, dy);
        if (dd > 1 && dd < 130) { px += dx / dd * (130 - dd) * 0.28; py += dy / dd * (130 - dd) * 0.28; }
      }
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + d.tw));
      ctx.beginPath();
      ctx.fillStyle = "rgba(240,200,130," + (0.34 * d.z * tw).toFixed(3) + ")";
      ctx.arc(px, py, 0.8 + d.z * 1.7, 0, Math.PI * 2);
      ctx.fill();
    });

    /* angle arc sweep: bright arc segment orbiting the scope ring */
    var arcA = t * 0.9;
    ctx.beginPath();
    ctx.strokeStyle = "rgba(240,166,60,0.9)";
    ctx.lineWidth = 3;
    ctx.arc(cx, cy, R * 1.13, arcA, arcA + 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = "rgba(87,176,140,0.75)";
    ctx.lineWidth = 2;
    ctx.arc(cx, cy, R * 0.83, -arcA * 1.35, -arcA * 1.35 + 0.6);
    ctx.stroke();
    ctx.lineWidth = 1;
    /* arc head flare */
    var ahx = cx + Math.cos(arcA + 0.85) * R * 1.13, ahy = cy + Math.sin(arcA + 0.85) * R * 1.13;
    ctx.beginPath();
    ctx.fillStyle = "rgba(255,224,170,0.95)";
    ctx.arc(ahx, ahy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    /* shot tracers + ejected shells from click fire */
    tracers = tracers.filter(function (tr) { return tr.life > 0; });
    tracers.forEach(function (tr) {
      tr.life -= 0.045;
      var grad2 = ctx.createLinearGradient(tr.x1, tr.y1, tr.x2, tr.y2);
      grad2.addColorStop(0, "rgba(240,166,60,0)");
      grad2.addColorStop(0.75, "rgba(240,166,60," + (0.75 * tr.life).toFixed(3) + ")");
      grad2.addColorStop(1, "rgba(255,240,210," + tr.life.toFixed(3) + ")");
      ctx.beginPath();
      ctx.strokeStyle = grad2; ctx.lineWidth = 2;
      ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke(); ctx.lineWidth = 1;
      /* hit marker X at impact */
      var hs = 9 + (1 - tr.life) * 7;
      ctx.strokeStyle = "rgba(198,91,74," + tr.life.toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tr.x2 - hs, tr.y2 - hs); ctx.lineTo(tr.x2 - hs * 0.35, tr.y2 - hs * 0.35);
      ctx.moveTo(tr.x2 + hs, tr.y2 - hs); ctx.lineTo(tr.x2 + hs * 0.35, tr.y2 - hs * 0.35);
      ctx.moveTo(tr.x2 - hs, tr.y2 + hs); ctx.lineTo(tr.x2 - hs * 0.35, tr.y2 + hs * 0.35);
      ctx.moveTo(tr.x2 + hs, tr.y2 + hs); ctx.lineTo(tr.x2 + hs * 0.35, tr.y2 + hs * 0.35);
      ctx.stroke(); ctx.lineWidth = 1;
    });
    shells = shells.filter(function (sh) { return sh.life > 0; });
    shells.forEach(function (sh) {
      sh.life -= 0.03; sh.x += sh.vx; sh.y += sh.vy; sh.vy += 0.16; sh.rot += 0.3;
      ctx.save();
      ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot);
      ctx.fillStyle = "rgba(240,190,90," + Math.max(0, sh.life).toFixed(3) + ")";
      ctx.fillRect(-3, -1.2, 6, 2.4);
      ctx.restore();
    });

    /* cursor trail sparks */
    trail = trail.filter(function (p) { return p.life > 0; });
    trail.forEach(function (p) {
      p.life -= 0.035; p.x += p.vx; p.y += p.vy; p.vx *= 0.92; p.vy *= 0.92;
      ctx.beginPath();
      ctx.fillStyle = "rgba(240,166,60," + Math.max(0, p.life * 0.75).toFixed(3) + ")";
      ctx.arc(p.x, p.y, 1 + p.life * 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    /* click shockwaves */
    shocks = shocks.filter(function (s) { return s.r < s.max; });
    shocks.forEach(function (s) {
      s.r += 9;
      var a = Math.max(0, 1 - s.r / s.max);
      ctx.beginPath();
      ctx.strokeStyle = "rgba(240,166,60," + (a * 0.8).toFixed(3) + ")";
      ctx.lineWidth = 1.6;
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = "rgba(87,176,140," + (a * 0.55).toFixed(3) + ")";
      ctx.arc(s.x, s.y, s.r * 0.66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    });
  }

  /* ---------------- main loop: springs, tilt, canvas ---------------- */
  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    var t = (now - t0) / 1000;
    lastT = now;

    /* reticle spring with lag and overshoot */
    if (reticle && mouse.clientX > -9000) {
      ret.vx += (mouse.clientX - ret.x) * 0.16;
      ret.vy += (mouse.clientY - ret.y) * 0.16;
      ret.vx *= 0.68; ret.vy *= 0.68;
      ret.x += ret.vx; ret.y += ret.vy;
      var speed = Math.min(1, Math.hypot(ret.vx, ret.vy) / 26);
      var stretch = 1 + speed * 0.22;
      var heading = Math.atan2(ret.vy, ret.vx);
      reticle.style.transform =
        "translate(" + (ret.x - 23) + "px," + (ret.y - 23) + "px)" +
        " rotate(" + (speed > 0.12 ? heading : 0) + "rad)" +
        " scale(" + stretch.toFixed(3) + "," + (2 - stretch).toFixed(3) + ")";
      if (!reticle.classList.contains("fx-lock")) {
        var hr = hero.getBoundingClientRect();
        var bx = mouse.clientX - hr.left - scopeC.x;
        var by = mouse.clientY - hr.top - scopeC.y;
        var bearing = ((Math.atan2(-by, bx) * 180 / Math.PI) + 360) % 360;
        retLabel.textContent = mouse.inside ? bearing.toFixed(0) + " DEG" : "";
      }
      reticle.classList.toggle("fx-outside", !mouse.inside);
    }

    /* hero 3D tilt, eased; scroll velocity adds a kinetic skew */
    tilt.x += (tilt.tx - tilt.x) * 0.055;
    tilt.y += (tilt.ty - tilt.y) * 0.055;
    scrollVel *= 0.88;
    if (heroVisible) {
      var skew = Math.max(-2.4, Math.min(2.4, scrollVel * 0.045));
      if (copyEl) {
        copyEl.style.transform =
          "perspective(1100px) rotateY(" + (tilt.x * 5).toFixed(2) + "deg)" +
          " rotateX(" + (-tilt.y * 4).toFixed(2) + "deg)" +
          " translate3d(" + (tilt.x * 14).toFixed(1) + "px," + (tilt.y * 10).toFixed(1) + "px,0)" +
          " skewY(" + skew.toFixed(2) + "deg)";
      }
      if (scopeEl) {
        scopeEl.style.transform =
          "perspective(900px) rotateY(" + (tilt.x * 16).toFixed(2) + "deg)" +
          " rotateX(" + (-tilt.y * 13).toFixed(2) + "deg)" +
          " translate3d(" + (tilt.x * -20).toFixed(1) + "px," + (tilt.y * -14).toFixed(1) + "px,0)";
      }
      drawScene(t);
    }

    if (heroVisible || fine) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
  /* paint one settled frame immediately so the hero is never blank
     before the first animation frame (and demo captures show the scene) */
  if (demo) {
    for (var di = 0; di < 60; di++) drawScene(0.9 + di * 0.016);
    tilt.x = tilt.tx; tilt.y = tilt.ty;
    if (reticle) {
      reticle.style.transform =
        "translate(" + (ret.x - 23) + "px," + (ret.y - 23) + "px)";
      var db = ((Math.atan2(-(mouse.y - scopeC.y), mouse.x - scopeC.x) * 180 / Math.PI) + 360) % 360;
      retLabel.textContent = db.toFixed(0) + " DEG";
    }
    if (copyEl) copyEl.style.transform =
      "perspective(1100px) rotateY(2.3deg) rotateX(1.2deg) translate3d(6px,-3px,0)";
    if (scopeEl) scopeEl.style.transform =
      "perspective(900px) rotateY(7.2deg) rotateX(3.9deg) translate3d(-9px,4px,0)";
  } else {
    drawScene(0.8);
  }
  kick();
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else kick();
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      heroVisible = entries[0].isIntersecting;
      if (heroVisible) { measure(); kick(); }
    }).observe(hero);
  }

  /* ---------------- pointer wiring ---------------- */
  var lastTrail = { x: -9999, y: -9999 };
  if (fine) {
    document.addEventListener("pointermove", function (e) {
      mouse.clientX = e.clientX; mouse.clientY = e.clientY;
      if (ret.x < -9000) { ret.x = e.clientX; ret.y = e.clientY; }
      if (reticle) reticle.classList.add("fx-on");
      var r = hero.getBoundingClientRect();
      mouse.inside = e.clientY >= r.top && e.clientY <= r.bottom &&
                     e.clientX >= r.left && e.clientX <= r.right;
      hero.classList.toggle("fx-cursor-live", mouse.inside);
      if (mouse.inside) {
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
        mouse.live = true;
        tilt.tx = (mouse.x / Math.max(1, W) - 0.5) * 2;
        tilt.ty = (mouse.y / Math.max(1, H) - 0.5) * 2;
        if (Math.hypot(mouse.x - lastTrail.x, mouse.y - lastTrail.y) > 26) {
          lastTrail.x = mouse.x; lastTrail.y = mouse.y;
          trail.push({
            x: mouse.x, y: mouse.y,
            vx: (Math.random() - 0.5) * 1.6, vy: (Math.random() - 0.5) * 1.6,
            life: 0.9
          });
          if (trail.length > 42) trail.shift();
        }
      }
      kick();
    }, { passive: true });
    document.addEventListener("pointerleave", function () {
      if (reticle) reticle.classList.remove("fx-on");
      hero.classList.remove("fx-cursor-live");
    });
    hero.addEventListener("pointerleave", function () {
      mouse.inside = false;
      tilt.tx = 0; tilt.ty = 0;
      hero.classList.remove("fx-cursor-live");
    });
  }

  /* scope zoom pulse on hero click / tap */
  function firePulse(clientX, clientY) {
    [1, 2, 3].forEach(function (n) {
      var ring = document.createElement("span");
      ring.className = "fx-pulse" + (n > 1 ? " fx-pulse-" + n : "") +
        (demo ? " fx-pulse-demo" : "");
      var size = 90 + n * 90;
      ring.style.width = size + "px";
      ring.style.height = size + "px";
      ring.style.left = clientX + "px";
      ring.style.top = clientY + "px";
      document.body.appendChild(ring);
      if (!demo) setTimeout(function () { ring.remove(); }, 1250);
    });
    var r = hero.getBoundingClientRect();
    shocks.push({ x: clientX - r.left, y: clientY - r.top, r: 8, max: 260 });
    tracers.push({ x1: scopeC.x, y1: scopeC.y, x2: clientX - r.left, y2: clientY - r.top, life: 1 });
    for (var shi = 0; shi < 5; shi++) {
      shells.push({ x: scopeC.x, y: scopeC.y, vx: 1.5 + Math.random() * 2.6,
        vy: -2.4 - Math.random() * 1.8, rot: Math.random() * 3, life: 1 });
    }
    document.body.classList.remove("fx-shot");
    void document.body.offsetWidth;
    document.body.classList.add("fx-shot");
    if (scopeEl) {
      scopeEl.classList.remove("fx-zoom");
      void scopeEl.offsetWidth;
      scopeEl.classList.add("fx-zoom");
    }
    kick();
  }
  hero.addEventListener("pointerdown", function (e) {
    if (e.target.closest && e.target.closest("a, button, select, input, label")) return;
    firePulse(e.clientX, e.clientY);
  });
  if (demo) {
    var dr = hero.getBoundingClientRect();
    firePulse(dr.left + W * 0.62, dr.top + H * 0.34);
    drawScene(1.9);
  }

  /* ---------------- cards: 3D tilt + glare, re-bound on re-render ------- */
  function bindCard(card) {
    if (card.dataset.fxBound) return;
    card.dataset.fxBound = "1";
    card.classList.add("fx-tilt");
    var glare = document.createElement("span");
    glare.className = "fx-glare";
    glare.setAttribute("aria-hidden", "true");
    card.appendChild(glare);
    if (!fine) return;
    card.addEventListener("pointermove", function (e) {
      var r = card.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width;
      var py = (e.clientY - r.top) / r.height;
      card.style.setProperty("--fx-mx", (px * 100).toFixed(1) + "%");
      card.style.setProperty("--fx-my", (py * 100).toFixed(1) + "%");
      card.style.transition = "transform 0.12s ease-out";
      card.style.transform =
        "perspective(760px) rotateX(" + ((0.5 - py) * 9).toFixed(2) + "deg)" +
        " rotateY(" + ((px - 0.5) * 11).toFixed(2) + "deg) translateY(-3px) scale(1.015)";
    });
    card.addEventListener("pointerleave", function () {
      card.style.transition = "transform 0.55s cubic-bezier(0.16, 1, 0.3, 1)";
      card.style.transform = "";
    });
  }
  function bindCards(root) {
    root.querySelectorAll(".summary-item, .notes li").forEach(function (card, i) {
      card.style.setProperty("--i", String(i % 6));
      card.classList.remove("fx-pop");
      void card.offsetWidth;
      card.classList.add("fx-pop");
      bindCard(card);
    });
  }
  bindCards(document);
  if ("MutationObserver" in window) {
    ["summary-grid", "notes-list"].forEach(function (id) {
      var host = document.getElementById(id);
      if (!host) return;
      new MutationObserver(function () { bindCards(host); })
        .observe(host, { childList: true });
    });
  }

  /* ---------------- magnetic controls + press pulse ---------------- */
  if (fine) {
    document.querySelectorAll("button, .command-nav a, .brand, .hero-tags span")
      .forEach(function (el) {
        el.classList.add("fx-magnetic");
        el.addEventListener("pointermove", function (e) {
          var r = el.getBoundingClientRect();
          el.style.transition = "transform 0.14s ease-out";
          el.style.transform = "translate(" +
            ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + "px," +
            ((e.clientY - r.top - r.height / 2) * 0.34).toFixed(1) + "px)";
        });
        el.addEventListener("pointerleave", function () {
          el.style.transition = "transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)";
          el.style.transform = "";
        });
      });
  }
  document.querySelectorAll("button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var ring = document.createElement("span");
      ring.className = "fx-btn-pulse";
      ring.setAttribute("aria-hidden", "true");
      btn.appendChild(ring);
      setTimeout(function () { ring.remove(); }, 650);
    });
  });

  /* ---------------- heat cells: glow wave across the table -------------- */
  if (fine) {
    var heatTimers = [];
    document.addEventListener("pointerover", function (e) {
      var cell = e.target.closest ? e.target.closest("td.heat") : null;
      if (!cell) return;
      var table = cell.closest("table");
      if (!table) return;
      heatTimers.forEach(clearTimeout);
      heatTimers = [];
      var row = cell.parentElement.rowIndex;
      var col = cell.cellIndex;
      table.querySelectorAll("td.heat").forEach(function (td) {
        var dist = Math.abs(td.parentElement.rowIndex - row) +
                   Math.abs(td.cellIndex - col);
        td.classList.remove("fx-heat-hot");
        if (dist > 4) return;
        heatTimers.push(setTimeout(function () {
          td.classList.add("fx-heat-hot");
          heatTimers.push(setTimeout(function () {
            td.classList.remove("fx-heat-hot");
          }, 520));
        }, dist * 55));
      });
    }, { passive: true });
  }

  /* ---------------- map points: proximity wave -------------------------- */
  var mapSvg = document.getElementById("position-map");
  if (mapSvg && fine) {
    mapSvg.addEventListener("pointerover", function (e) {
      var pt = e.target.closest ? e.target.closest(".map-point") : null;
      var points = mapSvg.querySelectorAll(".map-point");
      if (!pt) return;
      var px = parseFloat(pt.getAttribute("cx"));
      var py = parseFloat(pt.getAttribute("cy"));
      points.forEach(function (p) {
        var d = Math.hypot(parseFloat(p.getAttribute("cx")) - px,
                           parseFloat(p.getAttribute("cy")) - py);
        p.classList.toggle("fx-map-hot", p === pt);
        p.classList.toggle("fx-map-near", p !== pt && d < 13);
      });
    }, { passive: true });
    mapSvg.addEventListener("pointerleave", function () {
      mapSvg.querySelectorAll(".map-point").forEach(function (p) {
        p.classList.remove("fx-map-hot", "fx-map-near");
      });
    });
  }
})();
