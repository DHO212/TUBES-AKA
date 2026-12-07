/* Hero terrain — canvas wireframe 3D dengan parallax halus.
 *
 * Bukan Three.js: proyeksi perspektif dihitung sendiri atas grid height field
 * kecil (200x112), lalu digambar sebagai garis. Biaya per frame rendah karena
 * yang diproyeksikan hanya ~22.000 titik, bukan piksel.
 *
 * Motion gated: kalau prefers-reduced-motion: reduce, hanya satu frame statis
 * yang digambar dan tidak ada loop rAF sama sekali.
 */
(function () {
  "use strict";

  var canvas = document.getElementById("terrain");
  if (!canvas) return;

  var ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  var MQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduce = MQ.matches;

  var ROWS = 120;
  var COLS = 216;
  var field = null;
  var rafId = 0;
  var running = false;

  var pointer = { x: 0, y: 0 };
  var target = { x: 0, y: 0 };

  var dpr = 1;
  var W = 0, H = 0;

  /* ---------- height field fBm di browser ---------- */

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function noiseGrid(gh, gw, seed) {
    var rand = rng(seed);
    var g = new Float32Array(gh * gw);
    for (var i = 0; i < g.length; i++) g[i] = rand();
    return g;
  }

  function smooth(t) { return t * t * (3 - 2 * t); }

  function sampleGrid(g, gh, gw, u, v) {
    var fx = u * (gw - 1), fy = v * (gh - 1);
    var x0 = Math.floor(fx), y0 = Math.floor(fy);
    var x1 = Math.min(x0 + 1, gw - 1), y1 = Math.min(y0 + 1, gh - 1);
    var tx = smooth(fx - x0), ty = smooth(fy - y0);
    var a = g[y0 * gw + x0], b = g[y0 * gw + x1];
    var c = g[y1 * gw + x0], d = g[y1 * gw + x1];
    var top = a + (b - a) * tx;
    var bot = c + (d - c) * tx;
    return top + (bot - top) * ty;
  }

  function buildField(rows, cols) {
    var out = new Float32Array(rows * cols);
    var octaves = 6;
    var grids = [];
    for (var o = 0; o < octaves; o++) {
      var freq = Math.pow(2.05, o) * 2;
      var gh = Math.max(2, Math.round(freq));
      var gw = Math.max(2, Math.round(freq * cols / rows));
      grids.push({ g: noiseGrid(gh, gw, 7 + o * 131), gh: gh, gw: gw, amp: Math.pow(0.5, o) });
    }
    var ridgeGrids = [];
    for (var r = 0; r < octaves; r++) {
      var rfreq = Math.pow(2.1, r) * 2;
      var rgh = Math.max(2, Math.round(rfreq));
      var rgw = Math.max(2, Math.round(rfreq * cols / rows));
      ridgeGrids.push({ g: noiseGrid(rgh, rgw, 48 + r * 97), gh: rgh, gw: rgw, amp: Math.pow(0.52, r) });
    }

    var min = Infinity, max = -Infinity;

    for (var y = 0; y < rows; y++) {
      var v = y / (rows - 1);
      var depth = v;
      var crest = Math.exp(-Math.pow(depth - 0.30, 2) / 0.075);
      for (var x = 0; x < cols; x++) {
        var u = x / (cols - 1);

        var base = 0, norm = 0;
        for (var i = 0; i < octaves; i++) {
          var G = grids[i];
          base += G.amp * sampleGrid(G.g, G.gh, G.gw, u, v);
          norm += G.amp;
        }
        base /= norm;

        var ridge = 0, rnorm = 0;
        for (var j = 0; j < octaves; j++) {
          var R = ridgeGrids[j];
          var n = sampleGrid(R.g, R.gh, R.gw, u, v);
          n = 1 - Math.abs(n * 2 - 1);
          ridge += R.amp * n * n;
          rnorm += R.amp;
        }
        ridge /= rnorm;

        var hgt = base * 0.40 + ridge * crest * 1.32;

        /* lembah tengah untuk teks hero */
        var cx = u * 2 - 1;
        hgt -= Math.exp(-(cx * cx) / 0.15) * 0.20 * (0.4 + depth);

        out[y * cols + x] = hgt;
        if (hgt < min) min = hgt;
        if (hgt > max) max = hgt;
      }
    }

    var span = Math.max(1e-6, max - min);
    for (var k = 0; k < out.length; k++) out[k] = (out[k] - min) / span;
    return out;
  }

  /* ---------- render satu frame ---------- */

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(t) {
    if (!field) return;
    ctx.clearRect(0, 0, W, H);

    var near = 0.46, far = 1.0;
    var rowStep = Math.max(1, Math.floor(ROWS / 84));
    var colStep = Math.max(3, Math.floor(COLS / 40));

    /* parallax dari pointer, maksimal 18px supaya tidak norak */
    var ox = pointer.x * 18;
    var oy = pointer.y * 10;
    /* drift sangat halus supaya terasa hidup tanpa mengganggu */
    /* tidak ada drift permanen: itu yang membuat rAF hidup selamanya dan
       membakar main thread. Gerak hanya datang dari pointer. */
    var drift = 0;

    /* garis kontur horizontal */
    for (var r = 0; r < ROWS - rowStep; r += rowStep) {
      var depth = near + (far - near) * (r / (ROWS - 1));
      var scale = 1 / depth;
      var fade = Math.max(0, Math.min(1, (far - depth) / 0.42));

      var alpha = 0.035 + 0.30 * fade;
      var width = fade > 0.72 ? 1.35 : (fade > 0.34 ? 0.9 : 0.55);

      /* warna: campur ash -> cobalt di baris berpunggung tinggi */
      var peak = 0;
      var rowOff = r * COLS;
      for (var px = 0; px < COLS; px += 6) {
        var hv = field[rowOff + px];
        if (hv > peak) peak = hv;
      }
      var mix = Math.max(0, Math.min(1, (peak - 0.52) / 0.34));
      var cr = Math.round(195 + (82 - 195) * mix);
      var cg = Math.round(195 + (102 - 195) * mix);
      var cb = Math.round(204 + (235 - 204) * mix);

      ctx.beginPath();
      ctx.strokeStyle = "rgba(" + cr + "," + cg + "," + cb + "," + alpha.toFixed(3) + ")";
      ctx.lineWidth = width;

      for (var c = 0; c < COLS; c += 3) {
        var hx = c / (COLS - 1);
        var wx = (hx * 2 - 1) * 1.45 * scale;
        var wy = (field[rowOff + c] - 0.42) * scale;

        var sx = W * 0.5 + wx * (W * 0.30) + ox * (1 - scale * 0.5) + drift;
        var sy = H * 0.63 - wy * (H * 0.40) + oy * (1 - scale * 0.4);

        if (c === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    /* rusuk vertikal, lebih redup */
    ctx.lineWidth = 0.5;
    for (var cc = 0; cc < COLS; cc += colStep) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(195,195,204,0.055)";
      for (var rr = 0; rr < ROWS; rr += 6) {
        var depth2 = near + (far - near) * (rr / (ROWS - 1));
        var scale2 = 1 / depth2;
        var hx2 = cc / (COLS - 1);
        var wx2 = (hx2 * 2 - 1) * 1.45 * scale2;
        var wy2 = (field[rr * COLS + cc] - 0.42) * scale2;
        var sx2 = W * 0.5 + wx2 * (W * 0.30) + ox * (1 - scale2 * 0.5) + drift;
        var sy2 = H * 0.63 - wy2 * (H * 0.40) + oy * (1 - scale2 * 0.4);
        if (rr === 0) ctx.moveTo(sx2, sy2);
        else ctx.lineTo(sx2, sy2);
      }
      ctx.stroke();
    }
  }

  /* ---------- loop ---------- */

  /* Frame budget. Canvas ini latar dekoratif, bukan konten; 24fps sudah
     lebih dari cukup dan menghemat dua pertiga kerja main thread dibanding
     60fps. Loop juga berhenti sendiri saat parallax sudah diam, lalu hidup
     lagi hanya ketika pointer bergerak. */
  var MIN_FRAME_MS = 1000 / 20;
  var lastFrame = 0;
  var idleFrames = 0;

  function loop(ts) {
    if (!running) return;

    if (ts - lastFrame < MIN_FRAME_MS) {
      rafId = window.requestAnimationFrame(loop);
      return;
    }
    lastFrame = ts;

    var dx = target.x - pointer.x;
    var dy = target.y - pointer.y;

    pointer.x += dx * 0.10;
    pointer.y += dy * 0.10;

    draw(ts);

    /* Selesai bergerak: hitung frame diam. Setelah cukup, hentikan loop
       sama sekali. pointermove yang akan menyalakannya lagi. */
    if (Math.abs(dx) < 0.003 && Math.abs(dy) < 0.003) {
      idleFrames++;
      if (idleFrames > 8) { stop(); return; }
    } else {
      idleFrames = 0;
    }

    rafId = window.requestAnimationFrame(loop);
  }

  function start() {
    if (running || reduce || !field) return;
    running = true;
    rafId = window.requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
    idleFrames = 0;
  }

  function onPointer(e) {
    var rect = canvas.getBoundingClientRect();
    target.x = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    target.y = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
  }

  function init() {
    resize();

    /* buildField menghitung ~26.000 sampel fBm. Menjalankannya di dalam
       event DOMContentLoaded menahan LCP, jadi ditunda ke idle time.
       Poster WebP sudah tampil lebih dulu, canvas menyusul. */
    var build = function () {
      field = buildField(ROWS, COLS);
      draw(0);
      if (!reduce) start();
    };

    /* Tunggu sampai halaman selesai dimuat DAN pengguna sudah melihat
       hero-nya. Poster WebP sudah menjadi latar sejak paint pertama, jadi
       canvas boleh menyusul tanpa mengurangi apa pun yang terlihat. */
    function later() {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(build, { timeout: 2000 });
      } else {
        window.setTimeout(build, 600);
      }
    }
    if (document.readyState === "complete") window.setTimeout(later, 400);
    else window.addEventListener("load", function () { window.setTimeout(later, 400); }, { once: true });

    if (!reduce) {
      window.addEventListener("resize", function () {
        resize();
        draw(performance.now());
      }, { passive: true });

      var hero = canvas.closest(".hero") || canvas.parentElement;
      if (hero) {
        hero.addEventListener("pointermove", function (e) {
        onPointer(e);
        idleFrames = 0;
        start();
      }, { passive: true });
        hero.addEventListener("pointerleave", function () {
          target.x = 0; target.y = 0;
        }, { passive: true });
      }

      /* jeda loop saat hero tidak terlihat supaya tidak membakar CPU */
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) start();
            else stop();
          });
        }, { threshold: 0.02 });
        io.observe(canvas);
      } else {
        start();
      }

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) stop();
        else start();
      });
    }

    if (MQ.addEventListener) {
      MQ.addEventListener("change", function (e) {
        reduce = e.matches;
        if (reduce) { stop(); draw(0); }
        else start();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
