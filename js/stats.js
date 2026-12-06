/* Statistics and question answers, computed from data/site_data.json.
   No DOM code here, so the same functions can be checked outside the browser. */
(function (root) {
  "use strict";

  const PRICE_MIN = 10000;
  const PRICE_MAX = 5000000;

  function median(values) {
    const a = values.filter((v) => v !== null && v !== undefined && !Number.isNaN(v))
      .sort((x, y) => x - y);
    if (!a.length) return null;
    const m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  function mean(values) {
    if (!values.length) return null;
    let s = 0;
    for (const v of values) s += v;
    return s / values.length;
  }

  // Linear-interpolation quantile on a sorted array (same as pandas' default)
  function quantileSorted(a, q) {
    if (!a.length) return null;
    const pos = (a.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return a[lo] + (a[hi] - a[lo]) * (pos - lo);
  }

  function boxStats(values) {
    const a = values.slice().sort((x, y) => x - y);
    if (!a.length) return null;
    const q1 = quantileSorted(a, 0.25);
    const q3 = quantileSorted(a, 0.75);
    const iqr = q3 - q1;
    const lo = a.find((v) => v >= q1 - 1.5 * iqr);
    let hi = a[a.length - 1];
    for (let i = a.length - 1; i >= 0; i--) {
      if (a[i] <= q3 + 1.5 * iqr) { hi = a[i]; break; }
    }
    return { min: a[0], max: a[a.length - 1], lo, q1, median: median(a), q3, hi, n: a.length };
  }

  // Every item whose value equals the best value (ties are all reported)
  function extremes(items, key, dir) {
    const vals = items.map((d) => d[key]).filter((v) => v !== null && v !== undefined);
    if (!vals.length) return [];
    const best = dir === "max" ? Math.max(...vals) : Math.min(...vals);
    return items.filter((d) => d[key] === best);
  }

  // Rank 1 = highest value; equal values share the lowest rank number
  function rankDesc(items, key) {
    const out = new Map();
    for (const d of items) {
      out.set(d, 1 + items.filter((e) => e[key] > d[key]).length);
    }
    return out;
  }

  function createModel(data) {
    const R = data.rows;
    const N = data.rowCount;
    const cities = data.cities;
    const unis = data.universities;

    const isValid = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const p = R.price[i];
      isValid[i] = p !== null && p >= PRICE_MIN && p <= PRICE_MAX ? 1 : 0;
    }

    function groupBy(indices, keyArr, nGroups) {
      const g = Array.from({ length: nGroups }, () => []);
      for (const i of indices) g[keyArr[i]].push(i);
      return g;
    }

    const all = Array.from({ length: N }, (_, i) => i);
    const valid = all.filter((i) => isValid[i]);
    const pick = (idx, col) => idx.map((i) => R[col][i]);

    // Q1: median sale price by city, valid prices
    function q1() {
      const g = groupBy(valid, R.city, cities.length);
      const items = cities.map((c, k) => ({ city: c, median: median(pick(g[k], "price")), n: g[k].length }));
      return { items, top: extremes(items, "median", "max") };
    }

    // Q2: mean vs median by city, all rows; gap = (mean - median) / median
    function q2() {
      const g = groupBy(all, R.city, cities.length);
      const items = cities.map((c, k) => {
        const prices = pick(g[k], "price");
        const m = mean(prices);
        const md = median(prices);
        const sorted = prices.slice().sort((a, b) => b - a);
        return {
          city: c, mean: m, median: md, gap: ((m - md) / md) * 100, n: prices.length,
          maxPrice: sorted[0],
          overMax: prices.filter((p) => p > PRICE_MAX).length,
          underMin: prices.filter((p) => p < PRICE_MIN).length,
          meanValid: mean(prices.filter((p) => p >= PRICE_MIN && p <= PRICE_MAX)),
          meanWithoutTop: mean(sorted.slice(1)),
        };
      });
      return { items, top: extremes(items, "gap", "max") };
    }

    // Q3: rank by mean price, all rows vs valid prices
    function q3() {
      const ga = groupBy(all, R.city, cities.length);
      const gv = groupBy(valid, R.city, cities.length);
      const items = cities.map((c, k) => ({
        city: c, meanAll: mean(pick(ga[k], "price")), meanValid: mean(pick(gv[k], "price")),
      }));
      const ra = rankDesc(items, "meanAll");
      const rv = rankDesc(items, "meanValid");
      for (const d of items) {
        d.rankAll = ra.get(d);
        d.rankValid = rv.get(d);
        d.change = d.rankAll - d.rankValid; // positive = moved up
      }
      return { items, changed: items.filter((d) => d.change !== 0) };
    }

    // Q4: % change in median price by campus area, 2024 -> 2025, valid prices
    function q4() {
      const items = unis.map((u, k) => {
        const p24 = [], p25 = [];
        for (const i of valid) {
          if (R.uni[i] !== k) continue;
          if (R.year[i] === 2024) p24.push(R.price[i]);
          else if (R.year[i] === 2025) p25.push(R.price[i]);
        }
        const m24 = median(p24), m25 = median(p25);
        return { uni: u, m24, m25, n24: p24.length, n25: p25.length, pct: ((m25 - m24) / m24) * 100 };
      });
      return { items, top: extremes(items, "pct", "max"), down: items.filter((d) => d.pct < 0) };
    }

    // Q5: median days on market by campus area, rows with both dates (valid prices)
    function q5() {
      const items = unis.map((u, k) => {
        const v = [];
        for (const i of valid) if (R.uni[i] === k && R.dom[i] !== null) v.push(R.dom[i]);
        const b = boxStats(v);
        return { uni: u, median: b.median, box: b, n: v.length };
      });
      return { items, slow: extremes(items, "median", "max"), fast: extremes(items, "median", "min") };
    }

    // Q6: sum(tax) / sum(price) by campus area; valid price, 0 < tax < 10% of price
    function q6() {
      const items = unis.map((u, k) => {
        let tax = 0, price = 0, n = 0;
        for (const i of valid) {
          const t = R.tax[i];
          if (R.uni[i] !== k || t === null || !(t > 0) || !(t < 0.1 * R.price[i])) continue;
          tax += t; price += R.price[i]; n++;
        }
        return { uni: u, tax, price, n, pct: (tax / price) * 100 };
      });
      return { items, top: extremes(items, "pct", "max"), low: extremes(items, "pct", "min") };
    }

    // Q7: for exactly `beds` bedrooms, median price by city (valid prices)
    function q7(beds) {
      const g = cities.map(() => []);
      for (const i of valid) if (R.beds[i] === beds) g[R.city[i]].push(R.price[i]);
      const items = cities.map((c, k) => ({ city: c, median: median(g[k]), n: g[k].length }));
      const withSales = items.filter((d) => d.n > 0);
      return { items, withSales, low: extremes(withSales, "median", "min") };
    }

    // Q8: for a price range (inclusive, within the price scope), median days on market by city
    function q8(min, max) {
      const lo = Math.max(PRICE_MIN, min ?? PRICE_MIN);
      const hi = Math.min(PRICE_MAX, max ?? PRICE_MAX);
      const g = cities.map(() => []);
      for (const i of valid) {
        const p = R.price[i];
        if (p >= lo && p <= hi && R.dom[i] !== null) g[R.city[i]].push(R.dom[i]);
      }
      const items = cities.map((c, k) => ({ city: c, median: median(g[k]), n: g[k].length }));
      const withSales = items.filter((d) => d.n > 0);
      return { items, withSales, low: extremes(withSales, "median", "min"), lo, hi };
    }

    // Q9: sales per month for a city and year, all rows with a sale date
    function q9(cityIdx, year) {
      const counts = new Array(12).fill(0);
      for (let i = 0; i < N; i++) {
        if (R.city[i] === cityIdx && R.year[i] === year) counts[R.month[i] - 1]++;
      }
      const items = counts.map((n, m) => ({ month: m, n }));
      const total = counts.reduce((a, b) => a + b, 0);
      return { items, total, top: total ? extremes(items, "n", "max") : [] };
    }

    // Q10: campus area, maximum budget, minimum bedrooms -> median miles_to_campus
    function q10(uniIdx, budget, minBeds) {
      const hi = Math.min(PRICE_MAX, budget ?? PRICE_MAX);
      const miles = [];
      for (const i of valid) {
        if (R.uni[i] === uniIdx && R.price[i] <= hi && R.beds[i] >= (minBeds ?? 0)) miles.push(R.miles[i]);
      }
      return { miles, n: miles.length, median: median(miles), hi };
    }

    // P1: days on market if blanks were wrongly treated as 0, vs. excluded
    function p1() {
      const items = unis.map((u, k) => {
        const kept = [], zeroed = [];
        let blank = 0, total = 0;
        for (const i of valid) {
          if (R.uni[i] !== k) continue;
          total++;
          if (R.dom[i] === null) { blank++; zeroed.push(0); } else { kept.push(R.dom[i]); zeroed.push(R.dom[i]); }
        }
        return {
          uni: u, correct: median(kept), zeroed: median(zeroed), meanCorrect: mean(kept),
          meanZeroed: mean(zeroed), blank, total, blankPct: (blank / total) * 100,
        };
      });
      return { items };
    }

    return {
      N, R, cities, unis, isValid, valid, all, median, mean, boxStats, extremes,
      q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, p1,
      PRICE_MIN, PRICE_MAX,
    };
  }

  const api = { createModel, median, mean, boxStats, extremes, PRICE_MIN, PRICE_MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Stats = api;
})(this);
