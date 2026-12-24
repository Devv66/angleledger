// Interactive scene layer. Decorative canvas + depth interactions.
// Guards: reduced-motion off, pauses off-screen, DPR capped, touch-safe.
(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  var bar = document.createElement("div");
  bar.className = "fx-progress"; bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var max = document.documentElement.scrollHeight - innerHeight;
      bar.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + "%";
      document.documentElement.style.setProperty("--fx-scroll", String(scrollY));
    });
  }
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  var revealEls = document.querySelectorAll(".panel");
  if (reduced || !("IntersectionObserver" in window)) {
    revealEls.forEach(function (el) { el.classList.add("fx-in"); });
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("fx-in"); io.unobserve(e.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function (el, i) {
      el.classList.add("fx-reveal");
      el.style.transitionDelay = (i % 4) * 60 + "ms";
      io.observe(el);
    });
  }

  if (!reduced && fine) {
    document.querySelectorAll(".panel").forEach(function (el) {
      el.classList.add("fx-tilt");
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.style.setProperty("--fx-mx", px * 100 + "%");
        el.style.setProperty("--fx-my", py * 100 + "%");
        el.style.transform = "perspective(900px) rotateX(" + ((0.5 - py) * 5).toFixed(2) +
          "deg) rotateY(" + ((px - 0.5) * 6).toFixed(2) + "deg) translateY(-2px)";
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; });
    });
    document.querySelectorAll("button, .brand").forEach(function (el) {
      el.classList.add("fx-magnetic");
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        el.style.transform = "translate(" + ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) +
          "px," + ((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1) + "px)";
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; });
    });
  }

  var host = document.querySelector(".hero");
  if (!host || reduced) return;
  var canvas = document.createElement("canvas");
  canvas.className = "fx-canvas"; canvas.setAttribute("aria-hidden", "true");
  host.prepend(canvas);
  var ctx = canvas.getContext("2d");
  var W = 0, H = 0, mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 }, visible = true, raf = 0, t0 = performance.now();
  function resize() {
    var r = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = r.width; H = r.height;
    canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize(); addEventListener("resize", resize);
  host.addEventListener("pointermove", function (e) {
    var r = host.getBoundingClientRect();
    mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top;
    if (mouse.x < -9000) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
  });
  host.addEventListener("pointerleave", function () { mouse.tx = -9999; mouse.ty = -9999; });
  new IntersectionObserver(function (es) {
    visible = es[0].isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  }).observe(host);
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    var t = (now - t0) / 1000;
    mouse.x += (mouse.tx - mouse.x) * 0.08;
    mouse.y += (mouse.ty - mouse.y) * 0.08;
    ctx.clearRect(0, 0, W, H);
    draw(t);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  var blips = [];
  for (var i = 0; i < 26; i++) blips.push({ x: Math.random(), y: Math.random(), p: Math.random() * 6.28 });
  function draw(t) {
    var cx = W * 0.78, cy = H * 0.52, R = Math.min(W, H) * 0.42;
    ctx.strokeStyle = "rgba(255,70,85,.10)"; ctx.lineWidth = 1;
    for (var gx = 0; gx < W; gx += 44) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 0; gy < H; gy += 44) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    var par = Math.min(scrollY * 0.12, 60);
    [1, 0.72, 0.44].forEach(function (s, k) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(255,70,85," + (0.35 - k * 0.09) + ")";
      ctx.arc(cx, cy - par * (k + 1) * 0.4, R * s, 0, 6.283); ctx.stroke();
    });
    var sweep = t * 0.55;
    var grad = ctx.createConicGradient ? null : null;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, sweep, sweep + 0.7); ctx.closePath();
    ctx.fillStyle = "rgba(255,70,85,.07)"; ctx.fill();
    blips.forEach(function (b) {
      var bx = b.x * W, by = b.y * H - par * 0.5;
      var d = Math.hypot(bx - mouse.x, by - mouse.y);
      var a = 0.25 + 0.55 * Math.max(0, 1 - d / 220) + 0.2 * Math.sin(t * 2 + b.p);
      ctx.beginPath(); ctx.fillStyle = "rgba(255,120,130," + Math.max(0.05, a) + ")";
      ctx.arc(bx, by, d < 120 ? 3.4 : 2, 0, 6.283); ctx.fill();
    });
    if (mouse.x > -9000) {
      ctx.strokeStyle = "rgba(255,70,85,.55)"; ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.moveTo(mouse.x, 0); ctx.lineTo(mouse.x, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, mouse.y); ctx.lineTo(W, mouse.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.strokeStyle = "rgba(255,70,85,.9)"; ctx.lineWidth = 1.6;
      ctx.arc(mouse.x, mouse.y, 17 + Math.sin(t * 3) * 2, 0, 6.283); ctx.stroke();
      var ang = Math.atan2(cy - mouse.y, mouse.x - cx);
      ctx.beginPath(); ctx.strokeStyle = "rgba(255,200,90,.85)";
      ctx.arc(cx, cy, 54, 0, -ang, ang > 0); ctx.stroke();
      ctx.fillStyle = "rgba(255,210,120,.95)";
      ctx.font = "600 12px ui-monospace, monospace";
      ctx.fillText(Math.abs(ang * 180 / Math.PI).toFixed(1) + " deg", cx + 62, cy - 8);
      ctx.beginPath(); ctx.strokeStyle = "rgba(255,200,90,.4)";
      ctx.moveTo(cx, cy); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
    }
  }

})();
