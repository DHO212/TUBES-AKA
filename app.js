/* Data + interaksi — TUBES AKA
 *
 * Semua angka berasal dari dua berkas yang dibangkitkan skrip Python:
 *   accounts.json   posisi fitur aktif seluruh 347 akun ego 0
 *   bench.json      keluaran program C++ untuk 11 ukuran N
 *   validation.json sapuan 190 pasangan, dua representasi
 * Tidak ada angka yang diketik tangan di berkas ini.
 */
(function () {
  "use strict";

  var ACCOUNTS = null;
  var BENCH = null;
  var VALID = null;
  var M = window.MercuryMotion || null;

  function el(id) { return document.getElementById(id); }
  function idf(n, d) {
    return Number(n).toFixed(d === undefined ? 1 : d).replace(".", ",");
  }

  /* ============================================================ LCS */

  function lcsIter(a, b) {
    var m = a.length, n = b.length;
    if (!m || !n) return 0;
    var prev = new Array(n + 1).fill(0);
    var curr = new Array(n + 1).fill(0);
    for (var i = 1; i <= m; i++) {
      curr[0] = 0;
      for (var j = 1; j <= n; j++) {
        curr[j] = (a[i - 1] === b[j - 1])
          ? prev[j - 1] + 1
          : (prev[j] > curr[j - 1] ? prev[j] : curr[j - 1]);
      }
      for (var k = 0; k <= n; k++) prev[k] = curr[k];
    }
    return prev[n];
  }

  function lcsMemo(a, b) {
    var m = a.length, n = b.length;
    if (!m || !n) return 0;
    var w = n + 1;
    var memo = new Int32Array((m + 1) * w);
    for (var r = 1; r <= m; r++) {
      for (var c = 1; c <= n; c++) {
        memo[r * w + c] = (a[r - 1] === b[c - 1])
          ? memo[(r - 1) * w + (c - 1)] + 1
          : Math.max(memo[(r - 1) * w + c], memo[r * w + (c - 1)]);
      }
    }
    return memo[m * w + n];
  }

  function lcsNaif(a, b, budget) {
    var steps = 0;
    function go(m, n) {
      if (steps >= budget) throw new Error("budget");
      steps++;
      if (!m || !n) return 0;
      if (a[m - 1] === b[n - 1]) return 1 + go(m - 1, n - 1);
      var up = go(m - 1, n);
      var left = go(m, n - 1);
      return up > left ? up : left;
    }
    try { return { len: go(a.length, b.length), steps: steps }; }
    catch (e) { return { len: null, steps: steps }; }
  }

  function lcsTrace(a, b) {
    var m = a.length, n = b.length;
    if (!m || !n) return [];
    var dp = [];
    for (var i = 0; i <= m; i++) dp.push(new Int32Array(n + 1));
    for (var r = 1; r <= m; r++) {
      for (var c = 1; c <= n; c++) {
        dp[r][c] = (a[r - 1] === b[c - 1])
          ? dp[r - 1][c - 1] + 1
          : Math.max(dp[r - 1][c], dp[r][c - 1]);
      }
    }
    var out = [], i2 = m, j2 = n;
    while (i2 > 0 && j2 > 0) {
      if (a[i2 - 1] === b[j2 - 1]) { out.push(a[i2 - 1]); i2--; j2--; }
      else if (dp[i2 - 1][j2] >= dp[i2][j2 - 1]) i2--;
      else j2--;
    }
    return out.reverse();
  }

  function jaccard(a, b) {
    var sa = new Set(a), sb = new Set(b), inter = 0;
    sa.forEach(function (v) { if (sb.has(v)) inter++; });
    var uni = sa.size + sb.size - inter;
    return uni ? (inter / uni) * 100 : 0;
  }

  /* ============================================================ akun */

  function findAccount(id) {
    for (var i = 0; i < ACCOUNTS.accounts.length; i++) {
      if (ACCOUNTS.accounts[i].id === id) return ACCOUNTS.accounts[i];
    }
    return null;
  }

  var pickerReady = false;
  var pendingA = 207, pendingB = 250;

  function fillSelect(sel, selected) {
    var frag = document.createDocumentFragment();
    ACCOUNTS.accounts.forEach(function (acc) {
      var o = document.createElement("option");
      o.value = String(acc.id);
      o.textContent = "Akun " + acc.id + " — " + acc.active + " fitur aktif";
      if (acc.id === selected) o.selected = true;
      frag.appendChild(o);
    });
    sel.textContent = "";
    sel.appendChild(frag);
  }

  function initPicker(a, b) {
    if (pickerReady) return;
    pickerReady = true;
    fillSelect(el("akunA"), a);
    fillSelect(el("akunB"), b);
    el("tool-status").textContent = "siap";
  }

  /* ============================================================ render */

  function renderBench() {
    var tb = el("bench-body");
    if (!tb) return;
    tb.innerHTML = "";

    var frag = document.createDocumentFragment();
    /* Skala log, bukan linear. Rentang waktu 0,0003 ms sampai 0,39 ms itu
       empat dekade; pada skala linear semua baris N kecil jadi garis nol dan
       batangnya tidak bisa dibandingkan sama sekali. Log membuat tiap
       kelipatan terlihat sebagai jarak yang sama. */
    var vals = [];
    BENCH.forEach(function (r) {
      ["wI", "wR", "wM"].forEach(function (k) {
        if (r[k] != null && r[k] > 0) vals.push(r[k]);
      });
    });
    var lo = vals.length ? Math.min.apply(null, vals) : 0.0001;
    var hi = vals.length ? Math.max.apply(null, vals) : 1;
    var span = Math.max(1e-9, Math.log10(hi) - Math.log10(lo));

    function ratio(v) {
      if (v == null || v <= 0) return 0;
      var t = (Math.log10(v) - Math.log10(lo)) / span;
      /* sisakan 4% minimum supaya batang terkecil tetap terlihat sebagai batang */
      return Math.max(4, Math.min(100, 4 + t * 96));
    }

    BENCH.forEach(function (r) {
      var tr = document.createElement("tr");

      var th = document.createElement("th");
      th.scope = "row";
      th.textContent = String(r.N);
      tr.appendChild(th);

      function cell(text, cls) {
        var td = document.createElement("td");
        td.textContent = text;
        if (cls) td.className = cls;
        tr.appendChild(td);
      }

      cell(String(r.aA));
      cell(String(r.aB));
      cell(String(r.lcsI));
      cell(idf(r.wI, 4));
      cell(r.wR == null ? "dilewati" : idf(r.wR, 4), r.wR == null ? "na" : "");
      cell(idf(r.wM, 4));
      frag.appendChild(tr);
    });
    tb.appendChild(frag);

    /* batang: scaleX, bukan width */
    var host = el("bars");
    if (!host) return;
    host.innerHTML = "";
    var bfrag = document.createDocumentFragment();

    BENCH.forEach(function (r) {
      var row = document.createElement("div");
      row.className = "bar";

      var n = document.createElement("span");
      n.className = "bar__n";
      n.textContent = "N=" + r.N;
      row.appendChild(n);

      [["wI", "iter", "Iteratif"], ["wR", "rek", "Rekursif naif"], ["wM", "memo", "Memo"]]
        .forEach(function (spec) {
          var cell = document.createElement("div");
          var track = document.createElement("div");
          track.className = "bar__track";
          var fill = document.createElement("div");
          var v = r[spec[0]];
          fill.className = "bar__fill bar__fill--" + spec[1];
          var pct = (v == null) ? 0 : ratio(v);
          fill.setAttribute("data-pct", pct.toFixed(1));
          track.appendChild(fill);
          cell.appendChild(track);
          /* div tanpa role tidak boleh membawa aria-label (ARIA prohibited).
             role="img" membuat label itu sah dan tetap terbaca pembaca layar. */
          cell.setAttribute("role", "img");
          cell.setAttribute("aria-label", spec[2] + " " +
            (v == null ? "dilewati" : idf(v, 4) + " milidetik") + " pada N " + r.N);
          row.appendChild(cell);
        });
      bfrag.appendChild(row);
    });
    host.appendChild(bfrag);

    var at224 = BENCH.filter(function (r) { return r.N === 224; })[0];
    var note = el("ratio-note");
    if (at224 && at224.wR != null && at224.wI > 0 && note) {
      note.textContent = "sekitar " + Math.round(at224.wR / at224.wI) + " kali lebih lambat";
    }
  }

  function renderValidation() {
    var tb = el("validation-body");
    if (!tb || !VALID) return;
    tb.innerHTML = "";
    var frag = document.createDocumentFragment();

    VALID.sapuan.forEach(function (r) {
      var tr = document.createElement("tr");

      var th = document.createElement("th");
      th.scope = "row";
      th.textContent = r.representasi === "mentah" ? "Vektor mentah" : "Posisi fitur aktif";
      tr.appendChild(th);

      function cell(text, cls) {
        var td = document.createElement("td");
        td.textContent = text;
        if (cls) td.className = cls;
        tr.appendChild(td);
      }

      cell(String(r.N));
      cell(idf(r.min, 1) + "%");
      cell(idf(r.median, 1) + "%");
      cell(idf(r.maks, 1) + "%");
      cell(r.lolos + " dari " + r.total, r.lolos === r.total ? "hot" : "");
      frag.appendChild(tr);
    });
    tb.appendChild(frag);

    var cb = el("contoh-body");
    if (!cb) return;
    cb.innerHTML = "";
    var cfrag = document.createDocumentFragment();

    VALID.contoh.forEach(function (c) {
      var tr = document.createElement("tr");

      var th = document.createElement("th");
      th.scope = "row";
      th.textContent = String(c.a);
      tr.appendChild(th);

      function cell(text, cls) {
        var td = document.createElement("td");
        td.textContent = text;
        if (cls) td.className = cls;
        tr.appendChild(td);
      }

      cell(String(c.b));
      cell(c.aktifA + " / " + c.aktifB);
      cell(String(c.lcs));
      cell(idf(c.kemiripan, 1) + "%", c.kemiripan >= 60 ? "hot" : "");
      cell(idf(c.jaccard, 1) + "%");
      cell(c.kemiripan >= 60 ? "Terindikasi mirip" : "Pola berbeda",
        c.kemiripan >= 60 ? "" : "na");
      cfrag.appendChild(tr);
    });
    cb.appendChild(cfrag);
  }

  /* ============================================================ grafik */

  var NS = "http://www.w3.org/2000/svg";

  function makeChart(hostId, series, opts) {
    var host = el(hostId);
    if (!host) return null;
    host.innerHTML = "";
    var note = el("chart-loading");
    if (note && hostId === "chart-host") note.remove();

    var W = 900, H = 420;
    var pad = { top: 24, right: 24, bottom: 52, left: 76 };
    var iw = W - pad.left - pad.right;
    var ih = H - pad.top - pad.bottom;

    var xs = [], ys = [];
    BENCH.forEach(function (r) {
      if (r.N > 0) xs.push(r.N);
      series.forEach(function (s) {
        if (r[s.key] != null && r[s.key] > 0) ys.push(r[s.key]);
      });
    });
    if (!xs.length || !ys.length) return null;

    var xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs);
    var yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys);

    function lx(v) {
      if (xMax === xMin) return pad.left + iw / 2;
      return pad.left + (Math.log10(v) - Math.log10(xMin)) /
        (Math.log10(xMax) - Math.log10(xMin)) * iw;
    }

    var yLo, yHi;
    if (opts.linearY) {
      yLo = 0;
      yHi = yMax * 1.08;
    } else {
      yLo = Math.pow(10, Math.floor(Math.log10(yMin)));
      yHi = Math.pow(10, Math.ceil(Math.log10(yMax)));
    }

    function ly(v) {
      if (opts.linearY) {
        return pad.top + ih - ((v - yLo) / (yHi - yLo)) * ih;
      }
      if (yHi === yLo) return pad.top + ih / 2;
      return pad.top + ih - (Math.log10(v) - Math.log10(yLo)) /
        (Math.log10(yHi) - Math.log10(yLo)) * ih;
    }

    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", opts.label);
    svg.style.aspectRatio = W + " / " + H;

    function add(tag, attrs, text) {
      var e = document.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text != null) e.textContent = text;
      svg.appendChild(e);
      return e;
    }

    /* grid Y */
    if (opts.linearY) {
      for (var s = 0; s <= 4; s++) {
        var yv = yLo + (yHi - yLo) * s / 4;
        var y = ly(yv);
        add("line", { x1: pad.left, y1: y, x2: pad.left + iw, y2: y, "class": "chart__grid" });
        add("text", { x: pad.left - 10, y: y + 4, "text-anchor": "end", "class": "chart__tick" }, idf(yv, 2));
      }
    } else {
      var d0 = Math.log10(yLo), d1 = Math.log10(yHi);
      for (var dec = Math.ceil(d0); dec <= d1 + 1e-9; dec++) {
        var yv2 = Math.pow(10, dec);
        var y2 = ly(yv2);
        add("line", { x1: pad.left, y1: y2, x2: pad.left + iw, y2: y2, "class": "chart__grid" });
        add("text", {
          x: pad.left - 10, y: y2 + 4, "text-anchor": "end", "class": "chart__tick"
        }, idf(yv2, yv2 < 0.01 ? 3 : (yv2 < 1 ? 2 : 0)));
      }
    }

    /* grid X */
    xs.forEach(function (xv) {
      var x = lx(xv);
      add("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + ih, "class": "chart__grid" });
      add("text", { x: x, y: pad.top + ih + 18, "text-anchor": "middle", "class": "chart__tick" }, String(xv));
    });

    /* sumbu */
    add("line", { x1: pad.left, y1: pad.top, x2: pad.left, y2: pad.top + ih, "class": "chart__axis" });
    add("line", { x1: pad.left, y1: pad.top + ih, x2: pad.left + iw, y2: pad.top + ih, "class": "chart__axis" });

    add("text", { x: pad.left, y: 14, "class": "chart__label" }, opts.yLabel);
    add("text", { x: pad.left + iw, y: H - 8, "text-anchor": "end", "class": "chart__label" }, "N (log)");

    /* garis */
    series.forEach(function (sr) {
      var pts = [];
      BENCH.forEach(function (r) {
        if (r[sr.key] != null && r[sr.key] > 0 && r.N > 0) {
          pts.push([lx(r.N), ly(r[sr.key])]);
        }
      });
      if (!pts.length) return;

      add("path", {
        d: pts.map(function (p, i) {
          return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1);
        }).join(" "),
        "class": "chart__line",
        stroke: sr.color
      });

      pts.forEach(function (p) {
        if (sr.shape === "circle") {
          add("circle", { cx: p[0], cy: p[1], r: 3.4, fill: sr.color, "class": "chart__dot" });
        } else if (sr.shape === "square") {
          add("rect", { x: p[0] - 3, y: p[1] - 3, width: 6, height: 6, fill: sr.color, "class": "chart__dot" });
        } else {
          add("polygon", {
            points: p[0] + "," + (p[1] - 4) + " " + (p[0] + 3.6) + "," + (p[1] + 3) +
              " " + (p[0] - 3.6) + "," + (p[1] + 3),
            fill: sr.color, "class": "chart__dot"
          });
        }
      });

      if (sr.key === "wR") {
        var last = pts[pts.length - 1];
        add("line", {
          x1: last[0], y1: last[1], x2: last[0], y2: pad.top + ih,
          stroke: sr.color, "stroke-width": 1, "stroke-dasharray": "3 4", opacity: 0.4
        });
        add("text", {
          x: last[0] - 8, y: last[1] - 10, "text-anchor": "end",
          "class": "chart__tick", fill: sr.color
        }, "batas langkah");
      }
    });

    host.appendChild(svg);
    return svg;
  }

  function renderCharts() {
    makeChart("chart-host", [
      { key: "wI", color: "var(--cobalt)", shape: "circle" },
      { key: "wR", color: "#8a6ad4", shape: "square" },
      { key: "wM", color: "var(--ivory)", shape: "triangle" }
    ], {
      yLabel: "waktu (ms, log)",
      label: "Grafik logaritmik running time tiga varian LCS terhadap N dari 1 sampai 10000."
    });

    makeChart("chart-host-2", [
      { key: "wI", color: "var(--cobalt)", shape: "circle" },
      { key: "wM", color: "var(--ivory)", shape: "triangle" }
    ], {
      yLabel: "waktu (ms, linear)",
      linearY: true,
      label: "Grafik running time iteratif dan rekursif memo, sumbu X logaritmik dan sumbu Y linear."
    });

    if (M) {
      M.fadeOutSkeleton("chart-host");
      M.drawChartLines("chart-host");
      M.drawChartLines("chart-host-2");
      M.growBars();
    }
  }

  /* ============================================================ hitung */

  function drawStrands(A, B, matches) {
    var host = el("strands");
    if (!host) return;
    host.innerHTML = "";
    var matchSet = new Set(matches);
    var setA = new Set(A.pos), setB = new Set(B.pos);
    var frag = document.createDocumentFragment();

    function row(cls, set, label, cap) {
      var wrap = document.createElement("div");
      var p = document.createElement("p");
      p.className = "strand__label";
      p.textContent = label + " — " + cap;
      wrap.appendChild(p);

      var line = document.createElement("div");
      line.className = "strand";
      line.setAttribute("aria-hidden", "true");
      for (var i = 0; i < ACCOUNTS.dim; i++) {
        var d = document.createElement("i");
        d.className = "cell " + cls;
        if (matchSet.has(i)) d.className += " cell--match";
        else if (set.has(i)) d.className += " cell--on";
        line.appendChild(d);
      }
      wrap.appendChild(line);
      frag.appendChild(wrap);
    }

    row("cell--a", setA, "Akun " + A.id, A.active + " fitur aktif");
    row("cell--b", setB, "Akun " + B.id, B.active + " fitur aktif");
    host.appendChild(frag);
  }

  function showError(msg) {
    var old = el("tool-error");
    if (old) old.remove();
    var p = document.createElement("p");
    p.className = "err";
    p.id = "tool-error";
    p.setAttribute("role", "alert");
    p.textContent = msg;
    var picker = el("picker");
    if (picker) picker.appendChild(p);
  }

  function clearError() {
    var old = el("tool-error");
    if (old) old.remove();
  }

  function run() {
    clearError();
    var idA = parseInt(el("akunA").value, 10);
    var idB = parseInt(el("akunB").value, 10);
    var thrRaw = el("threshold").value;
    var thr = parseFloat(thrRaw);
    var metode = el("algo").value;
    var status = el("tool-status");

    if (!isFinite(thr) || thr < 0 || thr > 100) {
      showError("Ambang harus angka antara 0 dan 100. Nilai sekarang: " +
        (thrRaw === "" ? "(kosong)" : thrRaw));
      status.textContent = "ambang tidak valid";
      return;
    }

    if (!isFinite(idA) || !isFinite(idB)) {
      if (!pickerReady) initPicker(pendingA, pendingB);
      showError("Daftar akun belum siap. Pilih akun lalu tekan Hitung lagi.");
      status.textContent = "daftar akun belum siap";
      return;
    }

    var A = findAccount(idA), B = findAccount(idB);
    if (!A || !B) {
      showError("Akun tidak ditemukan pada data yang dimuat.");
      status.textContent = "akun tidak ditemukan";
      return;
    }

    if (idA === idB) {
      showError("Pilih dua akun berbeda. Akun yang dibandingkan dengan dirinya sendiri selalu 100% dan tidak memberi informasi.");
      status.textContent = "akun sama";
      return;
    }

    var t0 = performance.now();
    var lcs = 0, skipped = false, steps = 0;

    if (metode === "naif") {
      var res = lcsNaif(A.pos, B.pos, 50000000);
      steps = res.steps;
      if (res.len === null) { skipped = true; lcs = 0; }
      else lcs = res.len;
    } else if (metode === "memo") {
      lcs = lcsMemo(A.pos, B.pos);
    } else {
      lcs = lcsIter(A.pos, B.pos);
    }

    var ms = performance.now() - t0;
    var total = A.active + B.active;
    var sim = (total > 0 && !skipped) ? (2 * lcs / total) * 100 : 0;

    el("result-empty").hidden = true;
    el("result-body").hidden = false;

    if (skipped) {
      el("out-sim").textContent = "—";
      el("out-verdict").textContent = "Dilewati";
      el("out-verdict").className = "result__verdict verdict--normal";
      status.textContent = "anggaran langkah habis setelah " +
        steps.toLocaleString("id-ID") + " langkah";
    } else {
      el("out-sim").textContent = idf(sim, 1) + "%";
      var isBot = sim >= thr;
      el("out-verdict").textContent = isBot ? "Terindikasi mirip" : "Pola berbeda";
      el("out-verdict").className = "result__verdict " +
        (isBot ? "verdict--bot" : "verdict--normal");
      status.textContent = "selesai dalam " + idf(ms, 2) + " ms";
    }

    el("out-a").textContent = "Akun " + A.id;
    el("out-b").textContent = "Akun " + B.id;
    el("out-lcs").textContent = skipped ? "—" : String(lcs);
    el("out-active").textContent = A.active + " / " + B.active;
    el("out-jac").textContent = skipped ? "—" : idf(jaccard(A.pos, B.pos), 1) + "%";
    el("out-time").textContent = idf(ms, 3) + " ms";

    drawStrands(A, B, skipped ? [] : lcsTrace(A.pos, B.pos));

    try {
      history.replaceState(null, "", "?a=" + A.id + "&b=" + B.id +
        "&t=" + thr + "&m=" + metode + "#alat");
    } catch (e) { /* file:// bisa menolak */ }
  }

  function randomPair() {
    if (!pickerReady) initPicker(pendingA, pendingB);
    var n = ACCOUNTS.accounts.length;
    var i = Math.floor(Math.random() * n), j = Math.floor(Math.random() * n);
    if (n > 1) { while (j === i) j = Math.floor(Math.random() * n); }
    el("akunA").value = String(ACCOUNTS.accounts[i].id);
    el("akunB").value = String(ACCOUNTS.accounts[j].id);
    run();
  }

  /* ============================================================ verifikasi */

  function verify() {
    var badge = el("verify-badge");
    var status = el("verify-status");
    if (!badge || !status || !ACCOUNTS || !BENCH || !VALID) return;

    var checks = 0, fails = 0;

    VALID.contoh.forEach(function (c) {
      var A = findAccount(c.a), B = findAccount(c.b);
      if (!A || !B) { fails++; return; }
      var l = lcsIter(A.pos, B.pos);
      checks++;
      if (l !== c.lcs) fails++;
      checks++;
      if (Math.abs((2 * l / (A.active + B.active)) * 100 - c.kemiripan) > 0.05) fails++;
    });

    var at224 = BENCH.filter(function (r) { return r.N === 224; })[0];
    var a207 = findAccount(207), a250 = findAccount(250);
    if (at224 && a207 && a250) {
      checks++;
      if (lcsIter(a207.pos, a250.pos) !== at224.lcsI) fails++;
    }

    if (VALID.pasanganDisapu) {
      checks++;
      if (VALID.pasanganDisapu !== 190) fails++;
    }

    if (fails === 0) {
      badge.setAttribute("data-state", "ok");
      status.textContent = checks + " dari " + checks +
        " pemeriksaan cocok (LCS di peramban = keluaran C++ = hitungan ulang Python)";
    } else {
      badge.setAttribute("data-state", "fail");
      status.textContent = fails + " dari " + checks +
        " pemeriksaan tidak cocok, data mungkin sudah usang. Jalankan generate_validation.py lagi.";
    }
  }

  /* ============================================================ lazy picker */

  function lazyPicker() {
    var tool = el("alat");
    if (!tool || !("IntersectionObserver" in window)) {
      initPicker(pendingA, pendingB);
      return;
    }

    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        obs.disconnect();
        initPicker(pendingA, pendingB);
      });
    }, { rootMargin: "900px 0px" });
    obs.observe(tool);

    ["akunA", "akunB", "pasangan-acak"].forEach(function (id) {
      var n = el(id);
      if (n) n.addEventListener("focus", function () { initPicker(pendingA, pendingB); }, { once: true });
    });
  }

  /* ============================================================ boot */

  function boot() {
    Promise.all([
      fetch("accounts.json").then(function (r) {
        if (!r.ok) throw new Error("accounts.json: HTTP " + r.status);
        return r.json();
      }),
      fetch("bench.json").then(function (r) {
        if (!r.ok) throw new Error("bench.json: HTTP " + r.status);
        return r.json();
      }),
      fetch("validation.json").then(function (r) {
        if (!r.ok) throw new Error("validation.json: HTTP " + r.status);
        return r.json();
      })
    ]).then(function (res) {
      ACCOUNTS = res[0];
      BENCH = res[1];
      VALID = res[2];

      var scope = el("tool-scope");
      if (scope) {
        scope.textContent = ACCOUNTS.accounts.length + " akun · ego " +
          ACCOUNTS.ego + " · " + ACCOUNTS.dim + " dimensi";
      }

      var qs = new URLSearchParams(location.search);
      var a = parseInt(qs.get("a"), 10);
      var b = parseInt(qs.get("b"), 10);
      var t = qs.get("t");
      var m = qs.get("m");

      pendingA = findAccount(a) ? a : 207;
      pendingB = findAccount(b) ? b : 250;

      if (t !== null && isFinite(parseFloat(t))) el("threshold").value = parseFloat(t);
      if (m && ["iter", "memo", "naif"].indexOf(m) >= 0) el("algo").value = m;

      renderBench();
      renderValidation();
      renderCharts();

      el("picker").addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (!pickerReady) initPicker(pendingA, pendingB);
        run();
      });

      var hasPair = qs.get("a") || qs.get("b");
      if (hasPair) {
        initPicker(pendingA, pendingB);
        run();
      } else {
        lazyPicker();
      }

      verify();

      /* count-up statistik hanya saat kartu masuk viewport */
      var stats = document.querySelectorAll("[data-count]");
      if (stats.length && M) {
        if (!("IntersectionObserver" in window)) {
          stats.forEach(function (n) { M.countUp(n); });
        } else {
          var obs = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
              if (!en.isIntersecting) return;
              obs.unobserve(en.target);
              M.countUp(en.target);
            });
          }, { threshold: 0.5 });
          stats.forEach(function (n) { obs.observe(n); });
        }
      }

      if (M) M.initReveal();
    }).catch(function (err) {
      showError("Data gagal dimuat (" + err.message +
        "). Kalau halaman dibuka lewat file://, jalankan server lokal: python3 -m http.server");
      var st = el("tool-status");
      if (st) st.textContent = "data tidak termuat";
      var vb = el("verify-status");
      if (vb) vb.textContent = "tidak dapat diverifikasi: data tidak termuat";
      if (M) M.initReveal();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
