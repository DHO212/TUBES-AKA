/* Motion layer — Mercury TUBES AKA
 *
 * Dipisah dari index.html supaya bisa diuji dan di-revert sendiri.
 * Aturan yang dipegang:
 *   - hanya transform, opacity, clip-path, filter yang dianimasikan
 *   - tidak ada transition: all
 *   - semua gerak di belakang prefers-reduced-motion: no-preference
 *   - IntersectionObserver dipakai sekali per elemen lalu dilepas
 *   - count-up memakai rAF dan berhenti di nilai akhir, bukan animasi abadi
 */
(function () {
  "use strict";

  var MQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduce = MQ.matches;

  function el(id) { return document.getElementById(id); }

  /* ---------- 1. Hero entrance: stagger 100ms ---------- */

  function heroEntrance() {
    var hero = document.querySelector(".hero");
    if (!hero) return;
    if (reduce) return;
    if (!hero.querySelector("[data-enter]")) return;
    /* Cukup nyalakan saklar; heroIn di mercury.css yang mengurus geraknya.
       Dengan animation-fill-mode: both, keadaan akhir (opacity 1) menempel
       permanen sehingga frame yang dibekukan tidak bisa menyembunyikan teks. */
    document.documentElement.classList.add("motion-ready");
  }

  /* ---------- 2. Scroll reveal: 300ms, sekali per elemen ---------- */

  var revealObs = null;
  var revealList = [];

  function revealAll() {
    revealList.forEach(function (n) { n.classList.add("is-in"); });
    revealList = [];
    /* lepas pengunci supaya tidak ada sisa elemen yang masih disembunyikan */
    document.documentElement.classList.remove("motion-ready");
  }

  /* Jaring pengaman: apa pun yang sudah terlewati atau sedang terlihat
     langsung ditandai, tanpa menunggu callback observer. Ini yang membuat
     lompatan anchor dan scroll cepat tidak meninggalkan bagian tersembunyi. */
  function sweepReveal() {
    if (!revealList.length) return;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var keep = [];
    revealList.forEach(function (n) {
      var r = n.getBoundingClientRect();
      /* sudah lewat atas viewport, atau mulai masuk 92% bawah */
      if (r.bottom < 0 || r.top < vh * 0.92) n.classList.add("is-in");
      else keep.push(n);
    });
    revealList = keep;
  }

  var sweepTick = false;
  function onScrollSweep() {
    if (sweepTick) return;
    sweepTick = true;
    (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(function () {
      sweepTick = false;
      sweepReveal();
    });
  }

  function initReveal() {
    var targets = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
    if (!targets.length) return;

    /* Tanpa observer atau dengan reduced motion: jangan sembunyikan apa pun. */
    if (reduce || !("IntersectionObserver" in window)) {
      targets.forEach(function (n) { n.classList.add("is-in"); });
      return;
    }

    /* Baru sekarang aman menyembunyikan, karena observer sudah hidup. */
    document.documentElement.classList.add("motion-ready");
    revealList = targets;

    revealObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("is-in");
        revealObs.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.01 });

    targets.forEach(function (n) { revealObs.observe(n); });

    window.addEventListener("scroll", onScrollSweep, { passive: true });
    window.addEventListener("resize", onScrollSweep, { passive: true });
    window.addEventListener("load", onScrollSweep);

    /* jalan sekali sekarang: kalau halaman dibuka dengan #anchor, bagian
       di atas anchor harus langsung terlihat, bukan menunggu scroll */
    sweepReveal();

    /* Failsafe terakhir. Tab yang di-throttle atau rAF yang dibekukan membuat
       animasi tidak pernah maju; setelah 2,5 detik apa pun yang masih
       tersembunyi dibuka paksa supaya tidak ada konten yang hilang. */
    window.setTimeout(function () {
      if (!revealList.length) return;
      var stillHidden = document.querySelectorAll("[data-reveal]:not(.is-in)").length;
      if (stillHidden > 0) revealAll();
    }, 2500);
  }

  /* ---------- 3. Count-up untuk angka statistik ---------- */

  function countUp(node) {
    var raw = node.getAttribute("data-count");
    if (raw === null) return;
    var target = parseFloat(raw);
    if (!isFinite(target)) return;
    var decimals = parseInt(node.getAttribute("data-decimals") || "0", 10);
    var suffix = node.getAttribute("data-suffix") || "";
    var prefix = node.getAttribute("data-prefix") || "";
    var durationMs = 900;

    function paint(v) {
      var s = v.toFixed(decimals);
      if (decimals === 0) s = String(Math.round(v));
      node.textContent = prefix + s.replace(".", ",") + suffix;
    }

    if (reduce) { paint(target); return; }

    var start = null;
    var from = 0;
    function tick(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / durationMs);
      /* ease-out kuat, sama dengan kurva UI */
      var e = 1 - Math.pow(1 - p, 3);
      paint(from + (target - from) * e);
      if (p < 1) window.requestAnimationFrame(tick);
      else paint(target);
    }
    window.requestAnimationFrame(tick);
  }

  /* ---------- 4. Bar benchmark: scaleX bukan width ---------- */

  function growBars() {
    var bars = document.querySelectorAll(".bar__fill");
    if (!bars.length) return;
    /* scaleX(1) adalah keadaan CSS dasar. Kalau reduced motion, biarkan.
       Kalau tidak, mainkan dari 0 lalu ke nilai data lewat WAAPI, yang
       jalan di compositor dan tidak butuh rAF dari skrip ini. */
    bars.forEach(function (b) {
      var pct = parseFloat(b.getAttribute("data-pct") || "100") / 100;
      if (reduce) { b.style.transform = "scaleX(" + pct + ")"; return; }
      b.style.transform = "scaleX(" + pct + ")";
      if (!b.animate) return;
      try {
        b.animate(
          [{ transform: "scaleX(0)" }, { transform: "scaleX(" + pct + ")" }],
          { duration: 560, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "none" }
        );
      } catch (e) { /* biarkan nilai akhir statis */ }
    });
  }

  /* ---------- 5. Skeleton -> konten: cross-fade ---------- */

  function fadeOutSkeleton(hostId) {
    var skel = document.querySelector("#" + hostId + " .skel");
    if (!skel) return;
    if (reduce) { skel.remove(); return; }
    skel.style.transition = "opacity 180ms var(--ease-out)";
    skel.style.opacity = "0";
    window.setTimeout(function () { skel.remove(); }, 200);
  }

  /* ---------- 6. Garis grafik: draw-in pakai stroke-dashoffset ---------- */

  function drawChartLines(hostId) {
    var host = el(hostId);
    if (!host) return;
    var paths = host.querySelectorAll(".chart__line");
    if (!paths.length) return;

    if (reduce) return;

    paths.forEach(function (p, i) {
      var len;
      try { len = p.getTotalLength(); } catch (e) { return; }
      if (!len) return;
      p.style.strokeDasharray = len + " " + len;
      p.style.strokeDashoffset = String(len);
      p.style.transition = "stroke-dashoffset 780ms var(--ease-out)";
      window.setTimeout(function () {
        p.style.strokeDashoffset = "0";
      }, 120 + i * 110);
      window.setTimeout(function () {
        /* bersihkan supaya tidak mengganggu print dan resize */
        p.style.strokeDasharray = "";
        p.style.strokeDashoffset = "";
        p.style.transition = "";
      }, 1200 + i * 110);
    });
  }

  /* ---------- 7. Progress bar: scaleX, rAF-throttled ---------- */

  var progressTick = false;
  function syncProgress() {
    if (progressTick) return;
    progressTick = true;
    (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(function () {
      progressTick = false;
      var bar = el("progress");
      if (!bar) return;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? window.scrollY / h : 0;
      p = Math.min(1, Math.max(0, p));
      bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    });
  }

  /* ---------- 8. Nav: frosted setelah lewat hero ---------- */

  var navTick = false;
  function syncNav() {
    if (navTick) return;
    navTick = true;
    (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(function () {
      navTick = false;
      var bar = el("topbar");
      if (!bar) return;
      if (window.scrollY > 24) bar.classList.add("is-stuck");
      else bar.classList.remove("is-stuck");
    });
  }

  /* ---------- 9. Tab aktif di nav ---------- */

  function initSectionSpy() {
    if (!("IntersectionObserver" in window)) return;
    var links = {};
    document.querySelectorAll('.topbar nav a[href^="#"]').forEach(function (a) {
      links[a.getAttribute("href").slice(1)] = a;
    });
    if (!Object.keys(links).length) return;
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = links[en.target.id];
        if (!a) return;
        if (en.isIntersecting) {
          Object.keys(links).forEach(function (k) { links[k].removeAttribute("aria-current"); });
          a.setAttribute("aria-current", "true");
        }
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    Object.keys(links).forEach(function (id) {
      var s = document.getElementById(id);
      if (s) obs.observe(s);
    });
  }

  /* ---------- 10. Hover tilt pada kartu, hanya pointer presisi ---------- */

  function initCardTilt() {
    if (reduce) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    document.querySelectorAll("[data-tilt]").forEach(function (card) {
      var raf = 0, tx = 0, ty = 0;

      function apply() {
        raf = 0;
        card.style.transform = "translateY(-2px) rotateX(" + ty + "deg) rotateY(" + tx + "deg)";
      }

      card.addEventListener("pointermove", function (ev) {
        var b = card.getBoundingClientRect();
        var px = (ev.clientX - b.left) / b.width - 0.5;
        var py = (ev.clientY - b.top) / b.height - 0.5;
        tx = px * 2.4;
        ty = -py * 2.4;
        if (!raf) raf = window.requestAnimationFrame(apply);
      });

      card.addEventListener("pointerleave", function () {
        if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
        card.style.transition = "transform 220ms var(--ease-out)";
        card.style.transform = "translateY(0) rotateX(0) rotateY(0)";
        window.setTimeout(function () { card.style.transition = ""; }, 240);
      });
    });
  }

  /* ---------- 11. Page transition in ---------- */

  function pageIn() {
    if (reduce) return;
    document.documentElement.classList.add("is-entering");
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        document.documentElement.classList.remove("is-entering");
      });
    });
  }

  /* ---------- expose untuk index.html ---------- */

  window.MercuryMotion = {
    heroEntrance: heroEntrance,
    initReveal: initReveal,
    countUp: countUp,
    growBars: growBars,
    drawChartLines: drawChartLines,
    fadeOutSkeleton: fadeOutSkeleton,
    syncProgress: syncProgress,
    syncNav: syncNav,
    initSectionSpy: initSectionSpy,
    initCardTilt: initCardTilt,
    pageIn: pageIn,
    reduced: function () { return reduce; }
  };

  /* pasang yang tidak bergantung data */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  function boot() {
    pageIn();
    heroEntrance();
    initSectionSpy();
    initCardTilt();
    syncNav();
    syncProgress();
    window.addEventListener("scroll", syncProgress, { passive: true });
    window.addEventListener("scroll", syncNav, { passive: true });
    window.addEventListener("resize", syncProgress, { passive: true });

    if (MQ.addEventListener) {
      MQ.addEventListener("change", function (e) {
        reduce = e.matches;
      });
    }
  }
})();
