/* College-Town Home Sales: page logic. Numbers come from js/stats.js. */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const FONT = "Inter, system-ui, sans-serif";
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const fmt$ = (v) => (v === null || v === undefined ? "–" : usd.format(v));
  const fmtN = (v) => (v === null || v === undefined ? "–" : int.format(v));
  const fmt1 = (v) => (v === null || v === undefined ? "–" : (Math.round(v * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1 }));
  const fmtPct = (v, d = 1) => (v === null || v === undefined ? "–" : `${v.toFixed(d)}%`);
  const fmtSigned = (v, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}%`;
  const fmtK = (v) => (v >= 1e6 ? `$${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}K` : `$${v}`);
  const days = (v) => (v === null ? "–" : `${fmt1(v)} ${v === 1 ? "day" : "days"}`);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MON = MONTHS.map((m) => m.slice(0, 3));
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  const SHORT = {
    "Purdue University": "Purdue",
    "The Pennsylvania State University": "Penn State",
    "The University of Iowa": "Iowa",
    "The University of North Carolina at Chapel Hill": "UNC Chapel Hill",
    "University of California, Davis": "UC Davis",
    "University of Florida": "Florida",
    "University of Georgia": "Georgia",
    "University of Illinois Urbana-Champaign": "Illinois",
    "University of Michigan": "Michigan",
    "University of Virginia": "Virginia",
    "University of Wisconsin-Madison": "Wisconsin",
  };
  const short = (u) => SHORT[u] || u;

  // Join names as "A", "A and B", "A, B and C"
  const list = (arr) => (arr.length < 2 ? arr.join("") : `${arr.slice(0, -1).join(", ")} and ${arr[arr.length - 1]}`);

  let D, M, R;
  let F; // current settings (filters + question controls)
  let DEF;

  /* ---------------- theme colors (read from CSS variables) ---------------- */
  function C() {
    const cs = getComputedStyle(document.documentElement);
    const g = (n) => cs.getPropertyValue(n).trim();
    return {
      bg: g("--bg"), surface: g("--surface"), ink: g("--ink"), muted: g("--muted"), line: g("--line"),
      grid: g("--grid"), quiet: g("--quiet"), accent: g("--accent"), teal: g("--teal"), soft: g("--accent-soft"),
    };
  }

  /* ---------------- charts ---------------- */
  const charts = new Map();

  // Let long chart titles wrap on narrow screens and push the plot down to make room
  function fitTitle(opt, w) {
    const t = opt.title;
    if (!t || !t.text || !w) return opt;
    const lines = (text, px) => Math.max(1, Math.ceil((text.length * px) / (w - 8)));
    const tl = lines(t.text, 8.2), sl = t.subtext ? lines(t.subtext, 6.6) : 1;
    t.textStyle.width = w - 8; t.textStyle.overflow = "break";
    t.subtextStyle.width = w - 8; t.subtextStyle.overflow = "break";
    const extra = (tl - 1) * 20 + (sl - 1) * 16;
    if (extra) {
      if (opt.grid && !Array.isArray(opt.grid)) opt.grid.top += extra;
      if (opt.legend && typeof opt.legend.top === "number" && opt.legend.top >= 40) opt.legend.top += extra;
    }
    return opt;
  }

  function drawChart(id, build) {
    const el = document.getElementById(id);
    let rec = charts.get(id);
    if (!rec) {
      rec = { inst: echarts.init(el, null, { renderer: "svg" }), build };
      charts.set(id, rec);
      let t;
      new ResizeObserver(() => {
        clearTimeout(t);
        t = setTimeout(() => { rec.inst.resize(); rec.inst.setOption(fitTitle(rec.build(C(), el.clientWidth), el.clientWidth), true); }, 120);
      }).observe(el);
    }
    rec.build = build;
    rec.inst.setOption(fitTitle(build(C(), el.clientWidth), el.clientWidth), true);
  }

  function redrawAll() {
    for (const rec of charts.values()) {
      const w = rec.inst.getDom().clientWidth;
      rec.inst.setOption(fitTitle(rec.build(C(), w), w), true);
    }
  }

  function base(c, title, sub) {
    return {
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT, color: c.ink },
      title: {
        text: title, subtext: sub || "", left: 0, top: 0, itemGap: 6,
        textStyle: { fontFamily: FONT, fontSize: 15, fontWeight: 650, color: c.ink, lineHeight: 20 },
        subtextStyle: { fontFamily: FONT, color: c.muted, fontSize: 12.5, lineHeight: 16 },
      },
      tooltip: {
        backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, padding: [8, 12], confine: true,
        textStyle: { color: c.ink, fontFamily: FONT, fontSize: 13 },
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.16);",
      },
      grid: { left: 4, right: 28, top: sub ? 72 : 50, bottom: 40, containLabel: true },
      animationDuration: 350,
      animationDurationUpdate: 350,
    };
  }

  function axis(c, extra) {
    return Object.assign({
      axisLine: { lineStyle: { color: c.line } },
      axisTick: { show: false },
      axisLabel: { color: c.muted, fontSize: 12, fontFamily: FONT },
      splitLine: { lineStyle: { color: c.grid } },
      nameTextStyle: { color: c.muted, fontSize: 12, fontWeight: 500, fontFamily: FONT },
      nameLocation: "middle",
      nameGap: 28,
    }, extra || {});
  }

  // A vertical value axis with its name above the axis, so it never gets clipped
  function yValue(c, name, extra) {
    return axis(c, Object.assign({
      type: "value", name, nameLocation: "end", nameGap: 14,
      nameTextStyle: { color: c.muted, fontSize: 12, fontWeight: 500, fontFamily: FONT, align: "left", padding: [0, 0, 0, -6] },
      axisLabel: { color: c.muted, fontSize: 12, fontFamily: FONT, formatter: (v) => fmtN(v) },
    }, extra || {}));
  }

  // Horizontal bar chart. `items` are given top to bottom.
  function hbar(c, o, w) {
    const items = o.items.slice().reverse();
    const opt = base(c, o.title, o.sub);
    const narrow = w && w < 520;
    if (narrow && o.labelShort) o.label = o.labelShort;
    opt.grid.right = narrow && o.rightShort ? o.rightShort : o.right ?? 96;
    opt.tooltip.trigger = "axis";
    opt.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
    opt.tooltip.formatter = (ps) => o.tip(items[ps[0].dataIndex]);
    opt.xAxis = axis(c, { type: "value", name: o.xName, axisLabel: { color: c.muted, fontSize: 12, formatter: o.axisFmt, hideOverlap: true }, min: o.min, max: o.max, splitNumber: narrow ? 3 : 5 });
    opt.yAxis = axis(c, { type: "category", data: items.map(o.cat), splitLine: { show: false }, axisLabel: { color: c.ink, fontSize: 12 } });
    opt.series = [{
      type: "bar",
      barWidth: "64%",
      data: items.map((d) => ({
        value: o.value(d),
        itemStyle: { color: o.color(d), borderRadius: o.value(d) < 0 ? [3, 0, 0, 3] : [0, 3, 3, 0] },
        label: { position: o.value(d) < 0 ? "left" : "right" },
      })),
      label: {
        show: true, color: c.ink, fontSize: 12, fontFamily: FONT,
        formatter: (p) => o.label(items[p.dataIndex]),
      },
      emphasis: { focus: "none", itemStyle: { opacity: 0.85 } },
    }];
    return opt;
  }

  /* ---------------- settings and the page address ---------------- */
  const FEATURE = [{ v: "any", l: "Any" }, { v: "yes", l: "Yes" }, { v: "no", l: "No" }, { v: "unknown", l: "Unknown" }];
  const NUM_KEYS = ["yr", "bd", "pmin", "pmax", "mmin", "mmax", "bmin", "bmax", "q7", "q8a", "q8b", "q9y", "q10b", "q10m"];

  function defaults() {
    const miles = R.miles.filter((v) => v !== null);
    const built = R.built.filter((v) => v !== null);
    return {
      uni: "", city: "", yr: "", bd: "",
      pmin: M.PRICE_MIN, pmax: M.PRICE_MAX,
      mmin: Math.min(...miles), mmax: Math.max(...miles),
      bmin: Math.min(...built), bmax: Math.max(...built),
      gar: "any", bsm: "any", fp: "any",
      ct: "city", ca: "Champaign, IL", cb: "Urbana, IL",
      q7: 3, q8a: 200000, q8b: 400000,
      q9c: "Champaign, IL", q9y: 2025,
      q10u: "University of Illinois Urbana-Champaign", q10b: 400000, q10m: 3,
    };
  }

  function readURL() {
    const p = new URLSearchParams(location.search);
    const s = Object.assign({}, DEF);
    for (const [k, v] of p) {
      if (!(k in DEF)) continue;
      if (NUM_KEYS.includes(k)) {
        if (v === "") s[k] = "";
        else if (Number.isFinite(+v)) s[k] = +v;
      } else s[k] = v;
    }
    // keep only values that exist
    if (s.uni && !M.unis.includes(s.uni)) s.uni = "";
    if (s.city && !M.cities.includes(s.city)) s.city = "";
    for (const k of ["gar", "bsm", "fp"]) if (!FEATURE.some((f) => f.v === s[k])) s[k] = "any";
    if (!["city", "uni"].includes(s.ct)) s.ct = "city";
    return s;
  }

  function writeURL() {
    const p = new URLSearchParams();
    for (const k of Object.keys(DEF)) if (F[k] !== DEF[k]) p.set(k, F[k]);
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}${location.hash}` : `${location.pathname}${location.hash}`);
  }

  /* ---------------- filtering ---------------- */
  const featureOK = (val, want) =>
    want === "any" || (want === "yes" && val === 1) || (want === "no" && val === 0) || (want === "unknown" && val === null);

  function matches(i, skipArea) {
    if (!M.isValid[i]) return false;
    const p = R.price[i];
    if (F.pmin !== "" && p < F.pmin) return false;
    if (F.pmax !== "" && p > F.pmax) return false;
    if (!skipArea) {
      if (F.uni && M.unis[R.uni[i]] !== F.uni) return false;
      if (F.city && M.cities[R.city[i]] !== F.city) return false;
    }
    if (F.yr !== "" && R.year[i] !== F.yr) return false;
    if (F.bd !== "" && (F.bd >= 6 ? R.beds[i] < 6 : R.beds[i] !== F.bd)) return false;
    if (F.mmin > DEF.mmin || F.mmax < DEF.mmax) {
      if (R.miles[i] < F.mmin - 1e-9 || R.miles[i] > F.mmax + 1e-9) return false;
    }
    if (F.bmin > DEF.bmin || F.bmax < DEF.bmax) {
      const b = R.built[i];
      if (b === null || b < F.bmin || b > F.bmax) return false;
    }
    return featureOK(R.garage[i], F.gar) && featureOK(R.basement[i], F.bsm) && featureOK(R.fireplace[i], F.fp);
  }

  function filtered(skipArea) {
    const out = [];
    for (let i = 0; i < M.N; i++) if (matches(i, skipArea)) out.push(i);
    return out;
  }

  // Summary numbers for a set of row indices
  function summarize(idx) {
    const price = [], dom = [], area = [], ppsf = [], miles = [];
    for (const i of idx) {
      price.push(R.price[i]);
      miles.push(R.miles[i]);
      if (R.dom[i] !== null) dom.push(R.dom[i]);
      const a = R.area[i];
      if (a !== null && a > 0) { area.push(a); ppsf.push(R.price[i] / a); }
    }
    return {
      n: idx.length, median: M.median(price), mean: M.mean(price), dom: M.median(dom), domN: dom.length,
      area: M.median(area), ppsf: M.median(ppsf), miles: M.median(miles),
    };
  }

  /* ---------------- controls ---------------- */
  function fillSelect(sel, options, value) {
    sel.innerHTML = options.map((o) => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join("");
    sel.value = String(value);
  }

  function segmented(el, options, get, set) {
    el.innerHTML = options.map((o) =>
      `<button type="button" role="radio" data-v="${esc(o.v)}">${esc(o.l)}</button>`).join("");
    const sync = () => el.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.v === String(get());
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
    });
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      set(b.dataset.v);
      sync();
    });
    el.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      const btns = [...el.querySelectorAll("button")];
      const k = btns.findIndex((b) => b.dataset.v === String(get()));
      const n = (k + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) + btns.length) % btns.length;
      set(btns[n].dataset.v);
      sync();
      btns[n].focus();
    });
    sync();
    return sync;
  }

  // A range filter with a two-handle slider and two number inputs that stay in sync
  function rangeControl(fieldset, o) {
    const id = fieldset.id;
    const wrap = document.createElement("div");
    wrap.className = "range";
    wrap.innerHTML = `
      <div class="range-slider" style="--lo:0%;--hi:100%">
        <div class="range-track"><div class="range-fill"></div></div>
        <input type="range" class="r-lo" min="${o.min}" max="${o.max}" step="${o.step}" aria-label="${esc(o.label)} minimum (slider)">
        <input type="range" class="r-hi" min="${o.min}" max="${o.max}" step="${o.step}" aria-label="${esc(o.label)} maximum (slider)">
      </div>
      <div class="pair">
        <label><span class="sr-only">${esc(o.label)} minimum</span><input type="number" class="n-lo" id="${id}Min" min="${o.min}" max="${o.max}" step="${o.step}"></label>
        <span class="pair-sep">to</span>
        <label><span class="sr-only">${esc(o.label)} maximum</span><input type="number" class="n-hi" id="${id}Max" min="${o.min}" max="${o.max}" step="${o.step}"></label>
      </div>`;
    fieldset.appendChild(wrap);
    const [rLo, rHi, nLo, nHi] = [".r-lo", ".r-hi", ".n-lo", ".n-hi"].map((s) => wrap.querySelector(s));
    const slider = wrap.querySelector(".range-slider");
    const round = (v) => Math.round(v / o.step) * o.step;
    const clean = (v) => +round(v).toFixed(o.decimals || 0);

    function paint() {
      const [lo, hi] = o.get();
      rLo.value = lo; rHi.value = hi;
      nLo.value = lo; nHi.value = hi;
      slider.style.setProperty("--lo", `${((lo - o.min) / (o.max - o.min)) * 100}%`);
      slider.style.setProperty("--hi", `${((hi - o.min) / (o.max - o.min)) * 100}%`);
    }
    rLo.addEventListener("input", () => {
      const hi = o.get()[1];
      const lo = Math.min(clean(+rLo.value), hi);
      o.set(lo, hi); paint();
    });
    rHi.addEventListener("input", () => {
      const lo = o.get()[0];
      const hi = Math.max(clean(+rHi.value), lo);
      o.set(lo, hi); paint();
    });
    const fromNumbers = () => {
      let lo = nLo.value === "" ? o.min : +nLo.value;
      let hi = nHi.value === "" ? o.max : +nHi.value;
      lo = Math.min(Math.max(lo, o.min), o.max);
      hi = Math.min(Math.max(hi, o.min), o.max);
      if (lo > hi) [lo, hi] = [hi, lo];
      o.set(lo, hi); paint();
    };
    nLo.addEventListener("change", fromNumbers);
    nHi.addEventListener("change", fromNumbers);
    paint();
    return paint;
  }

  const syncers = [];

  function initControls() {
    const uniOpts = [{ v: "", l: "All campus areas" }].concat(M.unis.map((u) => ({ v: u, l: u })));
    fillSelect($("#fUni"), uniOpts, F.uni);
    const years = [...new Set(R.year.filter((y) => y !== null))].sort();
    fillSelect($("#fYear"), [{ v: "", l: "All years" }].concat(years.map((y) => ({ v: y, l: y }))), F.yr);
    fillSelect($("#fBeds"), [{ v: "", l: "Any" }].concat([1, 2, 3, 4, 5].map((b) => ({ v: b, l: b })), [{ v: 6, l: "6 or more" }]), F.bd);
    fillCitySelect();

    $("#fUni").addEventListener("change", (e) => {
      F.uni = e.target.value;
      if (F.city && F.uni && D.cityUniversity[M.cities.indexOf(F.city)] !== M.unis.indexOf(F.uni)) F.city = "";
      fillCitySelect();
      update();
    });
    $("#fCity").addEventListener("change", (e) => { F.city = e.target.value; update(); });
    $("#fYear").addEventListener("change", (e) => { F.yr = e.target.value === "" ? "" : +e.target.value; update(); });
    $("#fBeds").addEventListener("change", (e) => { F.bd = e.target.value === "" ? "" : +e.target.value; update(); });

    const priceInput = (el, key) => {
      el.value = F[key];
      el.addEventListener("change", () => {
        let v = el.value === "" ? DEF[key] : +el.value;
        v = Math.min(Math.max(v, M.PRICE_MIN), M.PRICE_MAX);
        F[key] = v;
        if (F.pmin > F.pmax) [F.pmin, F.pmax] = [F.pmax, F.pmin];
        $("#fPriceMin").value = F.pmin; $("#fPriceMax").value = F.pmax;
        update();
      });
    };
    priceInput($("#fPriceMin"), "pmin");
    priceInput($("#fPriceMax"), "pmax");
    syncers.push(() => { $("#fPriceMin").value = F.pmin; $("#fPriceMax").value = F.pmax; });

    syncers.push(rangeControl($("#milesRange"), {
      label: "Distance to campus", min: DEF.mmin, max: DEF.mmax, step: 0.1, decimals: 1,
      get: () => [F.mmin, F.mmax], set: (lo, hi) => { F.mmin = lo; F.mmax = hi; schedule(); },
    }));
    syncers.push(rangeControl($("#builtRange"), {
      label: "Year built", min: DEF.bmin, max: DEF.bmax, step: 1,
      get: () => [F.bmin, F.bmax], set: (lo, hi) => { F.bmin = lo; F.bmax = hi; schedule(); },
    }));

    syncers.push(segmented($("#fGarage"), FEATURE, () => F.gar, (v) => { F.gar = v; update(); }));
    syncers.push(segmented($("#fBasement"), FEATURE, () => F.bsm, (v) => { F.bsm = v; update(); }));
    syncers.push(segmented($("#fFireplace"), FEATURE, () => F.fp, (v) => { F.fp = v; update(); }));

    $("#resetFilters").addEventListener("click", resetFilters);
    document.addEventListener("click", (e) => { if (e.target.closest("[data-action=reset]")) resetFilters(); });
    $("#copyLink").addEventListener("click", copyLink);

    // compare
    syncers.push(segmented($("#cmpType"), [{ v: "city", l: "Cities" }, { v: "uni", l: "Campus areas" }], () => F.ct, (v) => {
      F.ct = v;
      if (v === "city") { F.ca = "Champaign, IL"; F.cb = "Urbana, IL"; } else { F.ca = "University of Illinois Urbana-Champaign"; F.cb = "Purdue University"; }
      fillCompareSelects(); update();
    }));
    fillCompareSelects();
    $("#cmpA").addEventListener("change", (e) => { F.ca = e.target.value; update(); });
    $("#cmpB").addEventListener("change", (e) => { F.cb = e.target.value; update(); });

    // question controls
    const bedsPresent = [...new Set(M.valid.map((i) => R.beds[i]))].sort((a, b) => a - b);
    fillSelect($("#q7Beds"), bedsPresent.map((b) => ({ v: b, l: `${b} ${b === 1 ? "bedroom" : "bedrooms"}` })), F.q7);
    $("#q7Beds").addEventListener("change", (e) => { F.q7 = +e.target.value; update(); });

    const numInput = (sel, key) => {
      const el = $(sel);
      el.value = F[key];
      el.addEventListener("input", () => { F[key] = el.value === "" ? "" : +el.value; schedule(); });
      syncers.push(() => { if (document.activeElement !== el) el.value = F[key]; });
    };
    numInput("#q8Min", "q8a");
    numInput("#q8Max", "q8b");
    numInput("#q10Budget", "q10b");
    numInput("#q10Beds", "q10m");

    fillSelect($("#q9City"), M.cities.map((c) => ({ v: c, l: c })), F.q9c);
    fillSelect($("#q9Year"), years.map((y) => ({ v: y, l: y })), F.q9y);
    $("#q9City").addEventListener("change", (e) => { F.q9c = e.target.value; update(); });
    $("#q9Year").addEventListener("change", (e) => { F.q9y = +e.target.value; update(); });
    fillSelect($("#q10Uni"), M.unis.map((u) => ({ v: u, l: u })), F.q10u);
    $("#q10Uni").addEventListener("change", (e) => { F.q10u = e.target.value; update(); });
  }

  function fillCitySelect() {
    const k = M.unis.indexOf(F.uni);
    const cities = M.cities.filter((c, j) => !F.uni || D.cityUniversity[j] === k);
    fillSelect($("#fCity"), [{ v: "", l: F.uni ? `All cities near ${short(F.uni)}` : "All cities" }].concat(cities.map((c) => ({ v: c, l: c }))), F.city);
  }

  function fillCompareSelects() {
    const names = F.ct === "city" ? M.cities : M.unis;
    if (!names.includes(F.ca)) F.ca = names[0];
    if (!names.includes(F.cb)) F.cb = names[1];
    const opts = names.map((n) => ({ v: n, l: n }));
    fillSelect($("#cmpA"), opts, F.ca);
    fillSelect($("#cmpB"), opts, F.cb);
  }

  function resetFilters() {
    for (const k of ["uni", "city", "yr", "bd", "pmin", "pmax", "mmin", "mmax", "bmin", "bmax", "gar", "bsm", "fp"]) F[k] = DEF[k];
    $("#fUni").value = ""; fillCitySelect();
    $("#fYear").value = ""; $("#fBeds").value = "";
    syncers.forEach((s) => s());
    update();
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      toast("Link copied. It opens this exact view.");
    } catch {
      toast("Copy the address from your browser's address bar to share this view.");
    }
  }

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; update(); });
  }

  /* ---------------- map ---------------- */
  let map, tiles, labels, markers = [];
  // Esri gray canvas basemaps: free with attribution, no API key, light and dark versions
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
  const TILE = {
    light: [`${ESRI}World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, `${ESRI}World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`],
    dark: [`${ESRI}World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, `${ESRI}World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`],
  };

  function initMap() {
    map = L.map("map", { scrollWheelZoom: false, worldCopyJump: false, attributionControl: true });
    // place names sit above the basemap but below the city circles, and ignore clicks
    const lp = map.createPane("labels");
    lp.style.zIndex = 350;
    lp.style.pointerEvents = "none";
    setTiles();
    const pts = D.cityCenters;
    map.fitBounds(L.latLngBounds(pts).pad(0.08));
    lastView = "|";
    markers = M.cities.map((c, k) => {
      const m = L.circleMarker(pts[k], { radius: 8, weight: 2 }).addTo(map);
      m.on("click", () => {
        F.city = F.city === c ? "" : c;
        if (F.city) F.uni = "";
        $("#fUni").value = F.uni;
        fillCitySelect();
        update();
      });
      m.bindTooltip("", { direction: "top", offset: [0, -6], className: "map-tip" });
      return m;
    });
    new ResizeObserver(() => map.invalidateSize()).observe($("#map"));
  }

  function setTiles() {
    const theme = document.documentElement.getAttribute("data-theme");
    if (tiles) map.removeLayer(tiles);
    if (labels) map.removeLayer(labels);
    tiles = L.tileLayer(TILE[theme][0], {
      maxZoom: 16, attribution: "Basemap &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors",
    }).addTo(map);
    labels = L.tileLayer(TILE[theme][1], { maxZoom: 16, pane: "labels", opacity: 0.9 }).addTo(map);
  }

  // Zoom to the selected city or campus area, or to every city
  let lastView = null;
  function fitMap() {
    let pts = D.cityCenters;
    if (F.city) pts = [D.cityCenters[M.cities.indexOf(F.city)]];
    else if (F.uni) pts = D.cityCenters.filter((_, k) => D.cityUniversity[k] === M.unis.indexOf(F.uni));
    const key = `${F.uni}|${F.city}`;
    if (key === lastView) return;
    lastView = key;
    if (pts.length === 1) map.flyTo(pts[0], 10, { duration: 0.6 });
    else map.flyToBounds(L.latLngBounds(pts).pad(0.15), { duration: 0.6, maxZoom: 10 });
  }

  function updateMap(idxNoArea) {
    const c = C();
    const counts = new Array(M.cities.length).fill(0);
    const prices = M.cities.map(() => []);
    for (const i of idxNoArea) { counts[R.city[i]]++; prices[R.city[i]].push(R.price[i]); }
    const maxN = Math.max(1, ...counts);
    const uniK = M.unis.indexOf(F.uni);
    markers.forEach((m, k) => {
      const name = M.cities[k];
      const selected = F.city === name;
      const inUni = !F.uni || D.cityUniversity[k] === uniK;
      const n = counts[k];
      m.setRadius(n ? 5 + 17 * Math.sqrt(n / maxN) : 4);
      m.setStyle({
        color: selected ? c.ink : c.surface,
        weight: selected ? 3 : 1.5,
        fillColor: selected ? c.accent : inUni ? c.teal : c.quiet,
        fillOpacity: n ? (inUni ? 0.8 : 0.45) : 0.2,
      });
      m.setTooltipContent(
        `<strong>${esc(name)}</strong><br>${esc(short(M.unis[D.cityUniversity[k]]))} campus area<br>` +
        `${fmtN(n)} sales · median ${fmt$(M.median(prices[k]))}<br><em>${selected ? "Click to clear" : "Click to filter"}</em>`);
      if (selected) m.bringToFront();
    });
  }

  /* ---------------- explore ---------------- */
  function renderKPIs(s) {
    const k = [
      ["Sales", fmtN(s.n), "matching the filters"],
      ["Median sale price", fmt$(s.median), `mean ${fmt$(s.mean)}`],
      ["Median days on market", s.dom === null ? "–" : fmt1(s.dom), `${fmtN(s.domN)} sales with both dates`],
      ["Median living area", s.area === null ? "–" : `${fmtN(s.area)} sq ft`, s.ppsf === null ? "" : `${fmt$(s.ppsf)} per sq ft`],
      ["Median distance to campus", s.miles === null ? "–" : `${fmt1(s.miles)} mi`, "straight-line miles"],
    ];
    $("#kpis").innerHTML = k.map(([l, v, sub]) =>
      `<div class="kpi card"><div class="kpi-label">${l}</div><div class="kpi-value">${v}</div><div class="kpi-sub">${sub}</div></div>`).join("");
  }

  function describeFilters() {
    const parts = [];
    if (F.city) parts.push(F.city);
    else if (F.uni) parts.push(`${short(F.uni)} campus area`);
    if (F.yr !== "") parts.push(`sold in ${F.yr}`);
    if (F.bd !== "") parts.push(F.bd >= 6 ? "6 or more bedrooms" : `${F.bd} ${F.bd === 1 ? "bedroom" : "bedrooms"}`);
    if (F.pmin !== DEF.pmin || F.pmax !== DEF.pmax) parts.push(`${fmt$(F.pmin)} to ${fmt$(F.pmax)}`);
    if (F.mmin !== DEF.mmin || F.mmax !== DEF.mmax) parts.push(`${fmt1(F.mmin)} to ${fmt1(F.mmax)} miles from campus`);
    if (F.bmin !== DEF.bmin || F.bmax !== DEF.bmax) parts.push(`built ${F.bmin} to ${F.bmax}`);
    const feat = { gar: "garage", bsm: "basement", fp: "fireplace" };
    for (const k in feat) {
      if (F[k] === "yes") parts.push(`with a ${feat[k]}`);
      if (F[k] === "no") parts.push(`no ${feat[k]}`);
      if (F[k] === "unknown") parts.push(`${feat[k]} not reported`);
    }
    return parts.length ? `Showing: ${parts.join(" · ")}` : "Showing all sales from $10,000 to $5,000,000.";
  }

  let tableSort = { key: "n", dir: "desc" };
  const TABLE_COLS = [
    { key: "city", label: "City", fmt: (d) => esc(d.city), text: true },
    { key: "uni", label: "Campus area", fmt: (d) => esc(short(d.uni)), text: true, cls: "col-uni" },
    { key: "n", label: "Sales", fmt: (d) => fmtN(d.n) },
    { key: "median", label: "Median price", fmt: (d) => fmt$(d.median) },
    { key: "mean", label: "Mean price", fmt: (d) => fmt$(d.mean), cls: "col-mean" },
    { key: "dom", label: "Median days on market", fmt: (d) => (d.dom === null ? "–" : fmt1(d.dom)), cls: "col-dom" },
    { key: "area", label: "Median sq ft", fmt: (d) => fmtN(d.area), cls: "col-area" },
    { key: "ppsf", label: "Median $ per sq ft", fmt: (d) => fmt$(d.ppsf), cls: "col-ppsf" },
  ];

  function renderTable(idx) {
    const groups = M.cities.map(() => []);
    for (const i of idx) groups[R.city[i]].push(i);
    const rows = M.cities.map((c, k) => Object.assign({ city: c, uni: M.unis[D.cityUniversity[k]] }, summarize(groups[k])))
      .filter((d) => d.n > 0);
    const col = TABLE_COLS.find((c) => c.key === tableSort.key);
    const dir = tableSort.dir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      const x = a[col.key], y = b[col.key];
      if (x === null) return 1;
      if (y === null) return -1;
      return (col.text ? String(x).localeCompare(String(y)) : x - y) * dir;
    });
    const icon = (k) => {
      const on = tableSort.key === k;
      return `<svg class="sort-icon ${on ? `on ${tableSort.dir}` : ""}" viewBox="0 0 12 16" aria-hidden="true"><path class="up" d="M6 1 11 6.5H1z"/><path class="down" d="M6 15 1 9.5h10z"/></svg>`;
    };
    const head = TABLE_COLS.map((c) => {
      const on = tableSort.key === c.key;
      const aria = on ? (tableSort.dir === "asc" ? "ascending" : "descending") : "none";
      return `<th scope="col" aria-sort="${aria}" class="${c.text ? "" : "num"} ${c.cls || ""}"><button type="button" data-key="${c.key}">${c.label}${icon(c.key)}</button></th>`;
    }).join("");
    const body = rows.map((d) => `<tr class="${F.city === d.city ? "selected" : ""}">${TABLE_COLS.map((c, j) =>
      j === 0 ? `<th scope="row">${c.fmt(d)}</th>` : `<td class="${c.text ? "" : "num"} ${c.cls || ""}">${c.fmt(d)}</td>`).join("")}</tr>`).join("");
    $("#cityTable").innerHTML = `<caption class="sr-only">Results by city, sorted by ${col.label} ${tableSort.dir === "asc" ? "ascending" : "descending"}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  }

  function initTable() {
    $("#cityTable").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-key]");
      if (!b) return;
      const k = b.dataset.key;
      const col = TABLE_COLS.find((c) => c.key === k);
      tableSort = tableSort.key === k
        ? { key: k, dir: tableSort.dir === "asc" ? "desc" : "asc" }
        : { key: k, dir: col.text ? "asc" : "desc" };
      renderTable(currentIdx);
      $(`#cityTable button[data-key="${k}"]`).focus();
    });
  }

  function renderExploreCharts(idx, s) {
    // price distribution: $50K bins up to $2M, then one bin for $2M and above
    const W = 50000, TOP = 2000000, nb = TOP / W + 1;
    const bins = new Array(nb).fill(0);
    for (const i of idx) bins[Math.min(Math.floor(R.price[i] / W), nb - 1)]++;
    const labels = bins.map((_, b) => (b === nb - 1 ? "$2M+" : fmtK(b * W)));
    const medBin = Math.min(Math.floor(s.median / W), nb - 1);
    drawChart("cPriceHist", (c) => {
      const o = base(c, "Sale price distribution", `$50K bins · median ${fmt$(s.median)}`);
      o.grid.bottom = 40;
      o.tooltip.trigger = "axis";
      o.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
      o.tooltip.formatter = (ps) => {
        const b = ps[0].dataIndex;
        const range = b === nb - 1 ? "$2,000,000 and above" : `${fmt$(b * W)} to ${fmt$((b + 1) * W - 1)}`;
        return `<strong>${range}</strong><br>${fmtN(bins[b])} sales`;
      };
      o.grid.top = 96;
      o.xAxis = axis(c, { type: "category", data: labels, name: "Sale price", axisLabel: { color: c.muted, fontSize: 11, interval: (i) => i % 10 === 0 || i === nb - 1 } });
      o.yAxis = yValue(c, "Number of sales");
      o.series = [{
        type: "bar", barCategoryGap: "12%",
        data: bins.map((v, b) => ({ value: v, itemStyle: { color: b === medBin ? c.accent : c.quiet, borderRadius: [2, 2, 0, 0] } })),
      }];
      return o;
    });

    // sales and median price by month
    const byMonth = new Map();
    for (const i of idx) {
      if (R.year[i] === null) continue;
      const key = R.year[i] * 100 + R.month[i];
      if (!byMonth.has(key)) byMonth.set(key, []);
      byMonth.get(key).push(R.price[i]);
    }
    const keys = [...byMonth.keys()].sort((a, b) => a - b);
    const ml = keys.map((k) => `${MON[(k % 100) - 1]} ${Math.floor(k / 100)}`);
    const counts = keys.map((k) => byMonth.get(k).length);
    const meds = keys.map((k) => M.median(byMonth.get(k)));
    drawChart("cMonthly", (c) => {
      const o = base(c, "Sales and median price by month", "Bars: number of sales · line: median sale price");
      o.grid.bottom = 40;
      o.grid.right = 8;
      o.tooltip.trigger = "axis";
      o.tooltip.formatter = (ps) => `<strong>${ml[ps[0].dataIndex]}</strong><br>${fmtN(counts[ps[0].dataIndex])} sales<br>Median ${fmt$(meds[ps[0].dataIndex])}`;
      o.xAxis = axis(c, { type: "category", data: ml, name: "Month of sale", axisLabel: { color: c.muted, fontSize: 11, interval: (i) => (keys[i] % 100) === 1 || i === 0, formatter: (v) => v.replace(/^[A-Z][a-z]{2} /, (m, i) => (m === "Jan " ? "" : m)) } });
      o.grid.top = 96;
      o.yAxis = [
        yValue(c, "Number of sales"),
        yValue(c, "Median price", {
          splitLine: { show: false }, scale: true, axisLabel: { color: c.muted, fontSize: 12, formatter: fmtK },
          nameTextStyle: { color: c.muted, fontSize: 12, fontWeight: 500, fontFamily: FONT, align: "right", padding: [0, -6, 0, 0] },
        }),
      ];
      o.series = [
        { type: "bar", data: counts, itemStyle: { color: c.quiet, borderRadius: [2, 2, 0, 0] }, barCategoryGap: "25%" },
        { type: "line", yAxisIndex: 1, data: meds, smooth: true, symbol: "circle", symbolSize: 5, lineStyle: { color: c.accent, width: 2.5 }, itemStyle: { color: c.accent } },
      ];
      return o;
    });
  }

  /* ---------------- compare ---------------- */
  function renderCompare(idxNoArea) {
    const pick = (name) => idxNoArea.filter((i) => (F.ct === "city" ? M.cities[R.city[i]] : M.unis[R.uni[i]]) === name);
    const A = summarize(pick(F.ca));
    const B = summarize(pick(F.cb));
    const metrics = [
      ["Median sale price", "median", fmt$],
      ["Sales", "n", fmtN],
      ["Median days on market", "dom", (v) => (v === null ? "–" : fmt1(v))],
      ["Median living area (sq ft)", "area", fmtN],
      ["Median price per sq ft", "ppsf", fmt$],
      ["Median distance to campus (mi)", "miles", (v) => (v === null ? "–" : fmt1(v))],
    ];
    const name = (n) => (F.ct === "city" ? n : short(n));
    const rows = metrics.map(([label, k, f]) => {
      const a = A[k], b = B[k];
      const mx = Math.max(a || 0, b || 0) || 1;
      const diff = a && b ? ((a - b) / b) * 100 : null;
      return `<div class="cmp-row">
        <div class="cmp-label">${label}</div>
        <div class="cmp-cell a"><span class="cmp-val">${f(a)}</span><span class="cmp-bar"><i style="width:${((a || 0) / mx) * 100}%"></i></span></div>
        <div class="cmp-cell b"><span class="cmp-val">${f(b)}</span><span class="cmp-bar"><i style="width:${((b || 0) / mx) * 100}%"></i></span></div>
        <div class="cmp-diff">${diff === null || !Number.isFinite(diff) ? "–" : fmtSigned(diff)}</div>
      </div>`;
    }).join("");
    $("#compareBody").innerHTML = (A.n === 0 && B.n === 0)
      ? `<div class="empty-inline">Neither place has sales that match the filters. <button class="btn btn-ghost" type="button" data-action="reset">Reset filters</button></div>`
      : `<div class="cmp-head"><div></div><div class="cmp-name a">${esc(name(F.ca))}</div><div class="cmp-name b">${esc(name(F.cb))}</div><div class="cmp-diff-h">A vs B</div></div>${rows}`;
  }

  /* ---------------- Q1 to Q6 (full dataset, fixed) ---------------- */
  function renderStaticQuestions() {
    // Q1
    const q1 = M.q1();
    const q1s = q1.items.slice().sort((a, b) => b.median - a.median);
    const top1 = new Set(q1.top.map((d) => d.city));
    const last = q1s[q1s.length - 1];
    $("#q1Answer").innerHTML = `<strong>${esc(list(q1.top.map((d) => d.city)))}</strong> has the highest median sale price, <strong>${fmt$(q1.top[0].median)}</strong> across ${fmtN(q1.top[0].n)} sales. The next highest is ${esc(q1s[q1.top.length].city)} at ${fmt$(q1s[q1.top.length].median)}, and the lowest is ${esc(last.city)} at ${fmt$(last.median)}.`;
    drawChart("cQ1", (c) => hbar(c, {
      title: "Median sale price by city", sub: "Sales from $10,000 to $5,000,000",
      items: q1s, cat: (d) => d.city, value: (d) => d.median,
      color: (d) => (top1.has(d.city) ? c.accent : c.quiet), label: (d) => fmt$(d.median),
      axisFmt: fmtK, xName: "Median sale price",
      tip: (d) => `<strong>${esc(d.city)}</strong><br>Median ${fmt$(d.median)}<br>${fmtN(d.n)} sales`,
    }));

    // Q2
    const q2 = M.q2();
    const q2s = q2.items.slice().sort((a, b) => b.gap - a.gap);
    const t2 = q2.top[0];
    const gapNoTop = ((t2.meanWithoutTop - t2.median) / t2.median) * 100;
    const second = q2s[q2.top.length];
    $("#q2Answer").innerHTML = `<strong>${esc(list(q2.top.map((d) => d.city)))}</strong> has the largest gap: a mean of <strong>${fmt$(t2.mean)}</strong> against a median of <strong>${fmt$(t2.median)}</strong>, so the mean is <strong>${fmtPct(t2.gap)}</strong> above the median. ${esc(second.city)} is next at ${fmtPct(second.gap)}. ` +
      `<span class="why">Why: a mean is pulled up by a few very expensive sales, and a median is not. ${esc(t2.city)} has ${t2.overMax} ${t2.overMax === 1 ? "sale" : "sales"} above $5,000,000, including one at ${fmt$(t2.maxPrice)}. That single sale lifts the mean of ${fmtN(t2.n)} sales by ${fmt$(t2.mean - t2.meanWithoutTop)}; without it the gap would be ${fmtPct(gapNoTop)}.</span>`;
    drawChart("cQ2", (c, w) => {
      const items = q2s.slice().reverse();
      const o = base(c, "Mean and median sale price by city", "All rows, no price rule · sorted by gap");
      o.grid.right = 70;
      o.legend = { top: 0, right: 0, textStyle: { color: c.muted, fontFamily: FONT }, itemWidth: 10, itemHeight: 10, data: ["Median", "Mean"] };
      if (w < 560) { o.legend.top = 44; o.grid.top = 84; }
      o.tooltip.trigger = "axis";
      o.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
      o.tooltip.formatter = (ps) => {
        const d = items[ps[0].dataIndex];
        return `<strong>${esc(d.city)}</strong><br>Mean ${fmt$(d.mean)}<br>Median ${fmt$(d.median)}<br>Gap ${fmtPct(d.gap)} of the median<br>${fmtN(d.n)} sales`;
      };
      o.xAxis = axis(c, { type: "value", name: "Sale price", axisLabel: { color: c.muted, formatter: fmtK }, min: 0 });
      o.yAxis = axis(c, { type: "category", data: items.map((d) => d.city), splitLine: { show: false }, axisLabel: { color: c.ink, fontSize: 12 } });
      const topSet = new Set(q2.top.map((d) => d.city));
      o.series = [
        {
          type: "custom", silent: true, tooltip: { show: false },
          renderItem: (params, api) => {
            const a = api.coord([api.value(1), api.value(0)]);
            const b = api.coord([api.value(2), api.value(0)]);
            const hot = topSet.has(items[params.dataIndex].city);
            return { type: "line", shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, style: { stroke: hot ? c.accent : c.line, lineWidth: hot ? 4 : 3, opacity: hot ? 0.5 : 1 } };
          },
          encode: { x: [1, 2], y: 0 },
          data: items.map((d, i) => [i, d.median, d.mean]),
          z: 1,
        },
        { name: "Median", type: "scatter", symbolSize: 10, itemStyle: { color: c.teal }, data: items.map((d, i) => [d.median, i]), z: 3 },
        {
          name: "Mean", type: "scatter", symbolSize: 10, z: 3, itemStyle: { color: c.accent },
          data: items.map((d, i) => ({ value: [d.mean, i], itemStyle: { color: c.accent } })),
          label: {
            show: true, position: "right", distance: 8, fontSize: 12, fontFamily: FONT,
            formatter: (p) => `+${items[p.dataIndex].gap.toFixed(1)}%`,
            color: c.ink,
          },
        },
      ];
      return o;
    });

    // Q3
    const q3 = M.q3();
    const ch = q3.changed.slice().sort((a, b) => a.rankValid - b.rankValid);
    const ord = (n) => {
      const t = n % 100;
      return `${n}${t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
    };
    const dropped = q2.items.find((d) => d.city === "Athens, GA");
    $("#q3Answer").innerHTML = ch.length
      ? `${ch.length} cities change rank. ` + ch.map((d) =>
        `<strong>${esc(d.city)}</strong> ${d.change > 0 ? "moves up" : "moves down"} <strong>${Math.abs(d.change)} ${Math.abs(d.change) === 1 ? "position" : "positions"}</strong> (${ord(d.rankAll)} with all rows, ${ord(d.rankValid)} with the price rule)`).join("; ") +
        `. The other ${q3.items.length - ch.length} cities keep their rank. Athens drops because the rule removes its ${dropped.overMax} sales above $5,000,000, including one at ${fmt$(dropped.maxPrice)}, which had inflated its mean.`
      : "No city changes rank.";
    // keep the last sentence honest: only say it if Athens is the city that drops
    if (!ch.some((d) => d.city === "Athens, GA" && d.change < 0)) $("#q3Answer").innerHTML = $("#q3Answer").innerHTML.replace(/ Athens drops.*$/, "");
    drawChart("cQ3", (c, w) => {
      const narrow = w < 560;
      const o = base(c, "Rank by mean sale price", "Left: all rows · right: $10K to $5M price rule · 1 = highest mean");
      o.grid = { left: narrow ? 112 : 170, right: narrow ? 112 : 170, top: 92, bottom: 12 };
      o.tooltip.trigger = "item";
      o.tooltip.formatter = (p) => {
        const d = q3.items.find((x) => x.city === p.seriesName);
        return `<strong>${esc(d.city)}</strong><br>All rows: rank ${d.rankAll}, mean ${fmt$(d.meanAll)}<br>Price rule: rank ${d.rankValid}, mean ${fmt$(d.meanValid)}`;
      };
      o.xAxis = { type: "category", data: ["All rows", "Price rule"], boundaryGap: false, position: "top", axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: c.ink, fontWeight: 600, fontSize: 13, fontFamily: FONT, margin: 14 } };
      o.yAxis = { type: "value", inverse: true, min: 1, max: q3.items.length, show: false };
      const nm = (d) => (narrow ? d.city.replace(/, [A-Z]{2}$/, "") : d.city);
      o.series = q3.items.map((d) => {
        const hot = d.change !== 0;
        const col = hot ? (d.change > 0 ? c.teal : c.accent) : c.quiet;
        return {
          name: d.city, type: "line", symbol: "circle", symbolSize: hot ? 9 : 6, z: hot ? 3 : 2,
          lineStyle: { color: col, width: hot ? 3 : 1.5 }, itemStyle: { color: col },
          emphasis: { focus: "series" },
          data: [
            { value: d.rankAll, label: { show: true, position: "left", formatter: `${nm(d)}  ${d.rankAll}`, color: hot ? c.ink : c.muted, fontWeight: hot ? 600 : 400, fontSize: narrow ? 11 : 12, fontFamily: FONT } },
            { value: d.rankValid, label: { show: true, position: "right", formatter: `${d.rankValid}  ${nm(d)}`, color: hot ? c.ink : c.muted, fontWeight: hot ? 600 : 400, fontSize: narrow ? 11 : 12, fontFamily: FONT } },
          ],
        };
      });
      return o;
    });

    // Q4
    const q4 = M.q4();
    const q4s = q4.items.slice().sort((a, b) => b.pct - a.pct);
    const top4 = new Set(q4.top.map((d) => d.uni));
    $("#q4Answer").innerHTML = `<strong>${esc(list(q4.top.map((d) => d.uni)))}</strong> had the largest increase, <strong>${fmtSigned(q4.top[0].pct)}</strong> (median ${fmt$(q4.top[0].m24)} in 2024 to ${fmt$(q4.top[0].m25)} in 2025). ` +
      (q4.down.length
        ? `${q4.down.length === 1 ? "One campus area" : `${q4.down.length} campus areas`} had a decrease: ${q4.down.sort((a, b) => a.pct - b.pct).map((d) => `<strong>${esc(d.uni)}</strong> (${fmtSigned(d.pct)}, ${fmt$(d.m24)} to ${fmt$(d.m25)})`).join(" and ")}. `
        : "No campus area had a decrease. ") +
      `The other campus areas rose between ${fmtSigned(Math.min(...q4.items.filter((d) => d.pct >= 0 && !top4.has(d.uni)).map((d) => d.pct)))} and ${fmtSigned(Math.max(...q4.items.filter((d) => d.pct >= 0 && !top4.has(d.uni)).map((d) => d.pct)))}.`;
    drawChart("cQ4", (c) => hbar(c, {
      title: "Change in median sale price, 2024 to 2025", sub: "By campus area · sales from $10,000 to $5,000,000",
      items: q4s, cat: (d) => short(d.uni), value: (d) => +d.pct.toFixed(2), right: 64,
      color: (d) => (top4.has(d.uni) ? c.accent : d.pct < 0 ? c.teal : c.quiet),
      label: (d) => fmtSigned(d.pct), axisFmt: (v) => `${v}%`, xName: "Change in median sale price",
      tip: (d) => `<strong>${esc(d.uni)}</strong><br>2024: ${fmt$(d.m24)} (${fmtN(d.n24)} sales)<br>2025: ${fmt$(d.m25)} (${fmtN(d.n25)} sales)<br>Change ${fmtSigned(d.pct)}`,
    }));

    // Q5
    const q5 = M.q5();
    const q5s = q5.items.slice().sort((a, b) => b.median - a.median || a.uni.localeCompare(b.uni));
    const slow = new Set(q5.slow.map((d) => d.uni)), fast = new Set(q5.fast.map((d) => d.uni));
    $("#q5Answer").innerHTML = `The slowest is <strong>${esc(list(q5.slow.map((d) => d.uni)))}</strong>, with a median of <strong>${days(q5.slow[0].median)}</strong> from listing to contract. ` +
      `The fastest ${q5.fast.length > 1 ? `is a ${q5.fast.length}-way tie` : "is"} at <strong>${days(q5.fast[0].median)}</strong>: <strong>${esc(list(q5.fast.map((d) => d.uni)))}</strong>. ` +
      `Days on market is contract date minus list date, on the ${fmtN(q5.items.reduce((a, d) => a + d.n, 0))} sales with both dates.`;
    drawChart("cQ5", (c) => {
      const items = q5s.slice().reverse();
      const o = base(c, "Days on market by campus area", "Box: middle 50% of sales · line: median · whiskers: 1.5 × IQR");
      o.grid.right = 70;
      o.tooltip.trigger = "item";
      o.tooltip.formatter = (p) => {
        const d = items[p.dataIndex];
        const b = d.box;
        return `<strong>${esc(d.uni)}</strong><br>Median ${days(b.median)}<br>Middle 50%: ${fmt1(b.q1)} to ${fmt1(b.q3)} days<br>${fmtN(d.n)} sales with both dates<br>Longest: ${fmtN(b.max)} days`;
      };
      o.xAxis = axis(c, { type: "value", name: "Days from listing to contract", min: 0 });
      o.yAxis = axis(c, { type: "category", data: items.map((d) => short(d.uni)), splitLine: { show: false }, axisLabel: { color: c.ink, fontSize: 12 } });
      const col = (d) => (slow.has(d.uni) ? c.accent : fast.has(d.uni) ? c.teal : c.quiet);
      o.series = [
        {
          type: "boxplot", boxWidth: ["40%", "62%"],
          data: items.map((d) => ({ value: [d.box.lo, d.box.q1, d.box.median, d.box.q3, d.box.hi], itemStyle: { color: col(d), borderColor: col(d) === c.quiet ? c.muted : col(d), borderWidth: 1.5, opacity: 0.9 } })),
        },
        {
          type: "scatter", symbolSize: 0, silent: true, tooltip: { show: false },
          data: items.map((d, i) => [d.box.hi, i]),
          label: { show: true, position: "right", distance: 8, formatter: (p) => `median ${fmt1(items[p.dataIndex].median)}`, color: c.ink, fontSize: 12, fontFamily: FONT },
        },
      ];
      return o;
    });

    // Q6
    const q6 = M.q6();
    const q6s = q6.items.slice().sort((a, b) => b.pct - a.pct);
    const hi6 = new Set(q6.top.map((d) => d.uni)), lo6 = new Set(q6.low.map((d) => d.uni));
    $("#q6Answer").innerHTML = `<strong>${esc(list(q6.top.map((d) => d.uni)))}</strong> has the highest tax burden: total annual property tax is <strong>${fmtPct(q6.top[0].pct, 2)}</strong> of total sale price. ` +
      `<strong>${esc(list(q6.low.map((d) => d.uni)))}</strong> has the lowest, <strong>${fmtPct(q6.low[0].pct, 2)}</strong>. ` +
      `In dollars, that is about ${fmt$(q6.top[0].pct * 1000)} a year on a $100,000 home versus ${fmt$(q6.low[0].pct * 1000)}. Uses ${fmtN(q6.items.reduce((a, d) => a + d.n, 0))} sales with a valid price and a tax amount above $0 and below 10% of the sale price.`;
    drawChart("cQ6", (c) => {
      const items = q6s.slice().reverse();
      const o = base(c, "Annual property tax as a share of sale price", "Sum of annual tax ÷ sum of sale price, by campus area");
      o.grid.right = 64;
      o.tooltip.trigger = "axis";
      o.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
      o.tooltip.formatter = (ps) => {
        const d = items[ps[0].dataIndex];
        return `<strong>${esc(d.uni)}</strong><br>Tax burden ${fmtPct(d.pct, 2)}<br>Total tax ${fmt$(d.tax)}<br>Total sale price ${fmt$(d.price)}<br>${fmtN(d.n)} sales`;
      };
      o.xAxis = axis(c, { type: "value", name: "Annual tax as % of sale price", axisLabel: { color: c.muted, formatter: (v) => `${v}%` }, min: 0 });
      o.yAxis = axis(c, { type: "category", data: items.map((d) => short(d.uni)), splitLine: { show: false }, axisLabel: { color: c.ink, fontSize: 12 } });
      const col = (d) => (hi6.has(d.uni) ? c.accent : lo6.has(d.uni) ? c.teal : c.quiet);
      o.series = [
        { type: "bar", barWidth: 3, data: items.map((d) => ({ value: +d.pct.toFixed(3), itemStyle: { color: col(d) } })) },
        {
          type: "scatter", symbolSize: 13, data: items.map((d, i) => ({ value: [+d.pct.toFixed(3), i], itemStyle: { color: col(d) } })),
          label: { show: true, position: "right", distance: 8, formatter: (p) => fmtPct(items[p.dataIndex].pct, 2), color: c.ink, fontSize: 12, fontFamily: FONT },
        },
      ];
      return o;
    });
  }

  /* ---------------- Q7 to Q10 (visitor settings) ---------------- */
  function noData(id, msg) {
    drawChart(id, (c) => {
      const o = base(c, "", "");
      o.graphic = { type: "text", left: "center", top: "middle", style: { text: msg, fill: c.muted, font: `14px ${FONT}` } };
      return o;
    });
  }

  function renderQ7() {
    const r = M.q7(F.q7);
    const b = `${F.q7} ${F.q7 === 1 ? "bedroom" : "bedrooms"}`;
    if (!r.withSales.length) {
      $("#q7Answer").innerHTML = `No sales have exactly ${b} in the price range. Pick another number of bedrooms.`;
      noData("cQ7", "No sales with this number of bedrooms");
      return;
    }
    const low = new Set(r.low.map((d) => d.city));
    const none = r.items.filter((d) => d.n === 0).map((d) => d.city);
    $("#q7Answer").innerHTML = `For homes with exactly ${b}, <strong>${esc(list(r.low.map((d) => d.city)))}</strong> has the lowest median sale price, <strong>${fmt$(r.low[0].median)}</strong> (${fmtN(r.low[0].n)} ${r.low[0].n === 1 ? "sale" : "sales"}). ` +
      `${r.withSales.length} of ${r.items.length} cities have at least one sale with ${b}.` +
      (none.length ? ` No sales in ${esc(list(none))}.` : "");
    const items = r.withSales.slice().sort((a, b2) => a.median - b2.median);
    drawChart("cQ7", (c, w) => hbar(c, {
      title: `Median sale price of ${F.q7}-bedroom homes by city`, sub: "Bar label: median price and number of sales",
      items, cat: (d) => d.city, value: (d) => d.median, right: 150,
      color: (d) => (low.has(d.city) ? c.accent : c.quiet),
      label: (d) => `${fmt$(d.median)}  ·  ${fmtN(d.n)} ${d.n === 1 ? "sale" : "sales"}`,
      labelShort: (d) => `${fmtK(d.median)} · ${fmtN(d.n)}`, rightShort: 92,
      axisFmt: fmtK, xName: "Median sale price",
      tip: (d) => `<strong>${esc(d.city)}</strong><br>Median ${fmt$(d.median)}<br>${fmtN(d.n)} sales with ${b}`,
    }, w));
  }

  function renderQ8() {
    const min = F.q8a === "" ? null : F.q8a;
    const max = F.q8b === "" ? null : F.q8b;
    const r = M.q8(min, max);
    const notes = [];
    if (min !== null && min < M.PRICE_MIN) notes.push(`the minimum is raised to ${fmt$(M.PRICE_MIN)}`);
    if (max !== null && max > M.PRICE_MAX) notes.push(`the maximum is capped at ${fmt$(M.PRICE_MAX)}`);
    const scope = notes.length ? ` To stay within the price scope, ${list(notes)}.` : "";
    if (r.lo > r.hi) {
      $("#q8Answer").innerHTML = `The minimum price is above the maximum. Enter a minimum that is lower than the maximum.`;
      noData("cQ8", "Set a minimum below the maximum");
      return;
    }
    if (!r.withSales.length) {
      $("#q8Answer").innerHTML = `No sales from ${fmt$(r.lo)} to ${fmt$(r.hi)} have both a list date and a contract date.${scope} Try a wider range.`;
      noData("cQ8", "No sales in this price range");
      return;
    }
    const low = new Set(r.low.map((d) => d.city));
    $("#q8Answer").innerHTML = `For sales from <strong>${fmt$(r.lo)}</strong> to <strong>${fmt$(r.hi)}</strong>, ` +
      (r.low.length > 1
        ? `${r.low.length} cities tie for the shortest median days on market, <strong>${days(r.low[0].median)}</strong>: ${r.low.map((d) => `<strong>${esc(d.city)}</strong> (${fmtN(d.n)} sales)`).join(", ")}.`
        : `<strong>${esc(r.low[0].city)}</strong> has the shortest median days on market, <strong>${days(r.low[0].median)}</strong> (${fmtN(r.low[0].n)} sales).`) +
      ` Counts are sales with both dates.${scope}`;
    const items = r.withSales.slice().sort((a, b) => a.median - b.median || a.city.localeCompare(b.city));
    drawChart("cQ8", (c, w) => hbar(c, {
      title: "Median days on market by city", sub: `Sales from ${fmt$(r.lo)} to ${fmt$(r.hi)} with both dates`,
      items, cat: (d) => d.city, value: (d) => d.median, right: 140,
      color: (d) => (low.has(d.city) ? c.accent : c.quiet),
      label: (d) => `${fmt1(d.median)} days  ·  ${fmtN(d.n)} ${d.n === 1 ? "sale" : "sales"}`,
      labelShort: (d) => `${fmt1(d.median)} d · ${fmtN(d.n)}`, rightShort: 84,
      xName: "Median days from listing to contract",
      tip: (d) => `<strong>${esc(d.city)}</strong><br>Median ${days(d.median)}<br>${fmtN(d.n)} sales used`,
    }, w));
  }

  function renderQ9() {
    const k = M.cities.indexOf(F.q9c);
    const r = M.q9(k, F.q9y);
    if (!r.total) {
      $("#q9Answer").innerHTML = `${esc(F.q9c)} has no recorded sales in ${F.q9y}.`;
      noData("cQ9", "No sales in this city and year");
      return;
    }
    const top = new Set(r.top.map((d) => d.month));
    const zero = r.items.filter((d) => d.n === 0).map((d) => MONTHS[d.month]);
    const partial = F.q9y === Math.max(...R.year.filter((y) => y !== null));
    $("#q9Answer").innerHTML = `${esc(F.q9c)} recorded <strong>${fmtN(r.total)}</strong> sales in ${F.q9y}. ` +
      `<strong>${list(r.top.map((d) => MONTHS[d.month]))}</strong> had the most, <strong>${fmtN(r.top[0].n)}</strong> ${r.top[0].n === 1 ? "sale" : "sales"}${r.top.length > 1 ? " each" : ""}.` +
      (zero.length ? ` ${list(zero)} had no sales${partial ? ", because the data was collected in March 2026" : ""}.` : "");
    drawChart("cQ9", (c) => {
      const o = base(c, `Sales per month, ${F.q9c}, ${F.q9y}`, "All rows with a sale date, by month of sale");
      o.grid.bottom = 40;
      o.tooltip.trigger = "axis";
      o.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
      o.tooltip.formatter = (ps) => `<strong>${MONTHS[ps[0].dataIndex]} ${F.q9y}</strong><br>${fmtN(r.items[ps[0].dataIndex].n)} sales`;
      o.xAxis = axis(c, { type: "category", data: MON, name: "Month of sale", axisLabel: { color: c.muted, fontSize: 12 } });
      o.grid.top = 96;
      o.yAxis = yValue(c, "Number of sales", { minInterval: 1 });
      o.series = [{
        type: "bar", barCategoryGap: "28%",
        data: r.items.map((d) => ({ value: d.n, itemStyle: { color: top.has(d.month) ? c.accent : c.quiet, borderRadius: [3, 3, 0, 0] } })),
        label: { show: true, position: "top", color: c.ink, fontSize: 12, fontFamily: FONT, formatter: (p) => fmtN(p.value) },
      }];
      return o;
    });
  }

  function renderQ10() {
    const k = M.unis.indexOf(F.q10u);
    const budget = F.q10b === "" ? null : F.q10b;
    const minBeds = F.q10m === "" ? null : F.q10m;
    const r = M.q10(k, budget, minBeds);
    const cond = `${esc(F.q10u)}, at most ${fmt$(r.hi)}, ${minBeds === null ? "any number of" : `${minBeds} or more`} bedrooms`;
    const cap = budget !== null && budget > M.PRICE_MAX ? ` The budget is capped at ${fmt$(M.PRICE_MAX)}, the top of the price scope.` : "";
    if (!r.n) {
      $("#q10Answer").innerHTML = `No sales match: ${cond}.${cap} Try a higher budget or fewer bedrooms.`;
      noData("cQ10", "No sales match these settings");
      return;
    }
    $("#q10Answer").innerHTML = `<strong>${fmtN(r.n)}</strong> ${r.n === 1 ? "sale meets" : "sales meet"} the conditions (${cond}). Their median distance to campus is <strong>${fmt1(r.median)} miles</strong>.${cap}`;
    const W = 0.5;
    const nb = Math.ceil(Math.max(...r.miles) / W + 1e-9) || 1;
    const bins = new Array(nb).fill(0);
    for (const m of r.miles) bins[Math.min(Math.floor(m / W + 1e-9), nb - 1)]++;
    const labels = bins.map((_, b) => `${(b * W).toFixed(1)}–${((b + 1) * W).toFixed(1)}`);
    const medBin = Math.min(Math.floor(r.median / W + 1e-9), nb - 1);
    drawChart("cQ10", (c) => {
      const o = base(c, "How far the matching homes are from campus", `Half-mile bins · median ${fmt1(r.median)} miles (highlighted)`);
      o.grid.bottom = 40;
      o.tooltip.trigger = "axis";
      o.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
      o.tooltip.formatter = (ps) => `<strong>${labels[ps[0].dataIndex]} miles</strong><br>${fmtN(bins[ps[0].dataIndex])} sales`;
      o.xAxis = axis(c, { type: "category", data: labels.map((_, b) => `${b * W}`), name: "Miles to campus (half-mile bars)", axisLabel: { color: c.muted, fontSize: 11, interval: (i) => i % 2 === 0 } });
      o.grid.top = 96;
      o.yAxis = yValue(c, "Number of sales", { minInterval: 1 });
      o.series = [{
        type: "bar", barCategoryGap: "8%",
        data: bins.map((v, b) => ({ value: v, itemStyle: { color: b === medBin ? c.accent : c.quiet, borderRadius: [2, 2, 0, 0] } })),
      }];
      return o;
    });
  }

  /* ---------------- insights and methods ---------------- */
  function renderInsights() {
    const p = M.p1();
    const kept = [], zero = [];
    let blank = 0, total = 0;
    for (const i of M.valid) {
      total++;
      if (R.dom[i] === null) { blank++; zero.push(0); } else { kept.push(R.dom[i]); zero.push(R.dom[i]); }
    }
    const mk = M.median(kept), mz = M.median(zero), ak = M.mean(kept), az = M.mean(zero);
    const sorted = p.items.slice().sort((a, b) => b.blankPct - a.blankPct);
    const worst = sorted[0];
    const rankBy = (key) => p.items.slice().sort((a, b) => b[key] - a[key]).map((d) => d.uni);
    const slowC = rankBy("correct")[0], slowZ = rankBy("zeroed")[0];
    const fastZ = p.items.filter((d) => d.zeroed === Math.min(...p.items.map((x) => x.zeroed)));
    $("#p1Body").innerHTML = `
      <p>Days on market is the contract date minus the list date, so it needs both dates. Of the ${fmtN(total)} sales with a valid price, <strong>${fmtN(blank)}</strong> (${fmtPct((blank / total) * 100)}) are missing one or both. The blanks are not random: they range from ${fmtPct(Math.min(...p.items.map((d) => d.blankPct)))} of sales in the ${esc(short(p.items.find((d) => d.blankPct === Math.min(...p.items.map((x) => x.blankPct))).uni))} campus area to <strong>${fmtPct(worst.blankPct)}</strong> in ${esc(short(worst.uni))}. The description sheet explains that many unlisted sales are off-market or builder sales of new homes.</p>
      <p><strong>How I handled it:</strong> every days-on-market number on this site (the key numbers, the table, Q5, Q8 and the comparison) uses only the rows that have both dates. A blank is left out, never counted as zero, and each chart reports how many sales were used.</p>
      <p><strong>What it changed:</strong> a quick spreadsheet-style shortcut that fills blanks with 0 makes those homes look as if they sold the day they were listed. Overall, the median would fall from <strong>${days(mk)}</strong> to <strong>${days(mz)}</strong> and the mean from <strong>${days(ak)}</strong> to <strong>${days(az)}</strong>. The damage is uneven. In ${esc(short(worst.uni))}, where the most dates are blank, the median falls from ${days(worst.correct)} to ${days(worst.zeroed)}. ${slowC === slowZ ? `${esc(short(slowC))} stays the slowest campus area either way,` : `The slowest campus area would change from ${esc(short(slowC))} to ${esc(short(slowZ))},`} but the fastest would become ${esc(list(fastZ.map((d) => short(d.uni))))} at ${days(fastZ[0].zeroed)} instead of the four-way tie at ${days(Math.min(...p.items.map((d) => d.correct)))} shown in Q5. The chart shows each campus area both ways.</p>`;
    drawChart("cP1", (c) => {
      const items = p.items.slice().sort((a, b) => b.correct - a.correct || a.uni.localeCompare(b.uni)).reverse();
      const o = base(c, "Median days on market: blanks excluded vs. blanks counted as 0", "By campus area · sales from $10,000 to $5,000,000");
      o.grid.right = 40;
      o.legend = { top: 44, left: 0, textStyle: { color: c.muted, fontFamily: FONT }, itemWidth: 10, itemHeight: 10 };
      o.grid.top = 84;
      o.tooltip.trigger = "axis";
      o.tooltip.axisPointer = { type: "shadow", shadowStyle: { color: c.grid, opacity: 0.6 } };
      o.tooltip.formatter = (ps) => {
        const d = items[ps[0].dataIndex];
        return `<strong>${esc(d.uni)}</strong><br>Blanks excluded: ${days(d.correct)}<br>Blanks as 0: ${days(d.zeroed)}<br>${fmtPct(d.blankPct)} of sales have a blank date`;
      };
      o.xAxis = axis(c, { type: "value", name: "Median days from listing to contract", min: 0 });
      o.yAxis = axis(c, { type: "category", data: items.map((d) => short(d.uni)), splitLine: { show: false }, axisLabel: { color: c.ink, fontSize: 12 } });
      const lab = { show: true, position: "right", color: c.ink, fontSize: 11, fontFamily: FONT, formatter: (q) => fmt1(q.value) };
      o.series = [
        { name: "Blanks excluded (used on this site)", type: "bar", data: items.map((d) => d.correct), itemStyle: { color: c.teal, borderRadius: [0, 3, 3, 0] }, label: lab, barGap: "15%" },
        { name: "Blanks counted as 0 (wrong)", type: "bar", data: items.map((d) => d.zeroed), itemStyle: { color: c.accent, borderRadius: [0, 3, 3, 0] }, label: lab },
      ];
      return o;
    });

    $("#p2Body").innerHTML = `
      <p>I built this site with Claude Code, an AI coding agent, running on my own computer. In a Jupyter notebook I would have written each pandas step myself: load the CSV, parse the dates, filter the price range, group, and plot. With the agent, I described the result I wanted and it wrote the data script, the calculations and the page. The biggest speed-up was everything around the analysis. A notebook gives you static charts, while this site needed a map, linked filters, a shareable address and a dark mode. That is days of JavaScript I could not have written by hand before the deadline.</p>
      <p>The trade-off is that I could no longer see every line of the analysis as it ran, so checking became my main job. Before building the page, I had the agent compute reference answers for Q1 to Q6 separately in pandas, then compared them with the numbers the website computes in JavaScript. This caught real issues. The first pandas check for Q5 used every row instead of only sales from $10,000 to $5,000,000, so I asked for it to be rerun under the price rule (the medians did not change). The agent also first matched each city to a campus by its first row, which is fragile because a few rows carry a city that does not match their coordinates, so it was changed to use the campus most of a city's sales belong to. Small details also mattered: for an even number of sales, the median is the average of the two middle values, which is why Pittsboro's median ends in 50 cents.</p>
      <p>For a one-off question, I still prefer a notebook, because each step is visible and easy to rerun. For a product that other people will use, I prefer the agent, as long as I check its numbers against an independent calculation.</p>`;
  }

  function renderMethods() {
    const blankList = M.valid.filter((i) => R.dom[i] === null).length;
    const noSaleDate = R.year.filter((y) => y === null).length;
    const q5fast = M.q5().fast.length;
    const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
    $("#methodsBody").innerHTML = `
      <h3>Data</h3>
      <p>College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026. ${fmtN(M.N)} completed home sales in ${M.cities.length} cities around ${M.unis.length} university campuses. The site reads <code>data/site_data.json</code>, which <code>scripts/build_site_data.py</code> makes from the unedited <code>data/college_town_home_sales.csv</code>. It keeps every row and only the columns the site uses.</p>
      <h3>Rules</h3>
      <ul>
        <li><strong>Price rule.</strong> Every number uses sales with a sale price from $10,000 to $5,000,000, inclusive (${fmtN(M.valid.length)} of ${fmtN(M.N)} sales), except Q2 and the "all rows" ranking in Q3, which use every row, and Q9, which uses every row with a sale date. The rule removes clear errors such as a $0 sale and a small number of very high sales, up to $81,510,000. In Q7, Q8 and Q10, a typed amount outside the range is limited to it.</li>
        <li><strong>Days on market</strong> is the contract date minus the list date, in days. Only sales with both dates are used (${fmtN(M.valid.length - blankList)} of the ${fmtN(M.valid.length)} sales with a valid price). A blank date is left out, never treated as zero.</li>
        <li><strong>Year and month</strong> come from the sale date. ${words[noSaleDate] ? words[noSaleDate][0].toUpperCase() + words[noSaleDate].slice(1) : fmtN(noSaleDate)} sales have no sale date. They are left out of anything by year or month, and stay in everything else.</li>
        <li><strong>City</strong> means city and state together, such as "Champaign, IL" (18 values). <strong>Campus area</strong> is the <code>university</code> column (11 values), the nearest campus to each home.</li>
        <li><strong>Medians</strong> are used unless a question asks for the mean. For an even count, the median is the average of the two middle values.</li>
        <li><strong>Ties</strong> are all reported.${q5fast > 1 ? ` Q5's fastest campus area is a ${words[q5fast] || q5fast}-way tie.` : ""}</li>
        <li><strong>Duplicates.</strong> No rows are removed because they share a street address. <code>listing_id</code> is the key.</li>
        <li><strong>Property tax (Q6)</strong> uses sales with a valid price and an annual tax above $0 and below 10% of the sale price, which removes errors such as a $1,000,000,000 tax bill.</li>
        <li><strong>Missing values.</strong> Garage, basement and fireplace blanks are "Unknown", not "No". Living area of 0 or blank is left out of the living area and price per square foot figures. When the year-built filter is narrowed, the one sale without a year built is left out.</li>
        <li><strong>Map.</strong> Each city sits at the median latitude and longitude of its sales. Each city's campus area is the one most of its sales belong to.</li>
      </ul>
      <h3>Charts</h3>
      <p>Q1 to Q10 use seven chart types: horizontal bar charts (Q1, Q4, Q7, Q8), a dumbbell chart (Q2), a slope chart (Q3), a box plot (Q5), a lollipop chart (Q6), a column chart (Q9) and a histogram (Q10). Accent orange marks each answer; teal marks the opposite end, such as a decrease or the fastest campus area.</p>
      <h3>Tools</h3>
      <p>Built with Claude Code (Claude Opus 5.5). Charts by <a href="https://echarts.apache.org/">Apache ECharts</a>, map by <a href="https://leafletjs.com/">Leaflet</a> with Esri gray canvas basemaps (Esri, HERE, Garmin and <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors). Fonts: Inter and Fraunces from Google Fonts.</p>`;
  }

  function renderHero() {
    const med = M.median(M.valid.map((i) => R.price[i]));
    const dom = M.median(M.valid.filter((i) => R.dom[i] !== null).map((i) => R.dom[i]));
    $("#heroStats").innerHTML = [
      [fmtN(M.N), "home sales"],
      [M.cities.length, "cities"],
      [M.unis.length, "campus areas"],
      [fmt$(med), "median sale price"],
      [days(dom), "median time to contract"],
    ].map(([v, l]) => `<div><strong>${v}</strong><span>${l}</span></div>`).join("");
  }

  /* ---------------- update loop ---------------- */
  let currentIdx = [];

  function update() {
    const idx = filtered(false);
    const idxNoArea = filtered(true);
    currentIdx = idx;
    const s = summarize(idx);
    renderKPIs(s);
    $("#activeFilters").textContent = describeFilters();
    updateMap(idxNoArea);
    fitMap();
    const empty = idx.length === 0;
    $("#exploreEmpty").hidden = !empty;
    $("#exploreCharts").hidden = empty;
    $("#tableCard").hidden = empty;
    if (!empty) { renderExploreCharts(idx, s); renderTable(idx); }
    renderCompare(idxNoArea);
    renderQ7(); renderQ8(); renderQ9(); renderQ10();
    writeURL();
  }

  function initTheme() {
    const btn = $("#themeToggle");
    const label = () => btn.setAttribute("aria-label",
      document.documentElement.getAttribute("data-theme") === "dark" ? "Switch to light mode" : "Switch to dark mode");
    label();
    btn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("theme", next);
      label();
      setTiles();
      redrawAll();
      update();
    });
  }

  async function main() {
    try {
      const res = await fetch("data/site_data.json");
      if (!res.ok) throw new Error(res.status);
      D = await res.json();
    } catch (e) {
      $("#loading").innerHTML = `<p>Sorry, the data could not be loaded. Please refresh the page.</p>`;
      return;
    }
    M = Stats.createModel(D);
    R = M.R;
    DEF = defaults();
    F = readURL();
    initTheme();
    initControls();
    initTable();
    initMap();
    renderHero();
    renderStaticQuestions();
    renderInsights();
    renderMethods();
    update();
    $("#loading").classList.add("done");
    setTimeout(() => $("#loading").remove(), 400);
  }

  main();
})();
