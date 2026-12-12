"use strict";
/* RAMZ data-page analysis (visual inspection zone).
   Reads the printed fields and decides whether anything outside the MRZ
   looks altered:
     1. Cross-checks every printed field against the MRZ fields.
     2. Checks the printed dates/country for internal consistency.
     3. Runs an Error Level Analysis (ELA) on the data page to highlight
        localised re-compression anomalies (experimental heuristic).
   Nothing here touches the MRZ engine; it is an extra detection layer. */
(function (G) {
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const LEVELS = ["clean", "notice", "suspicious", "high"];

  function parseISO(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
    const d = new Date(s + "T00:00:00Z");
    return Number.isNaN(d.getTime()) ? null : d;
  }
  function ageFrom(dob, now = new Date()) {
    const d = parseISO(dob);
    if (!d) return null;
    let age = now.getUTCFullYear() - d.getUTCFullYear();
    const m = now.getUTCMonth() - d.getUTCMonth();
    if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
    return age;
  }
  const isCountry = (c) => !!(G.MRZEngine && c && G.MRZEngine.isCountry(c));

  function analyze(readings, fields, opts = {}) {
    readings = readings || {};
    fields = fields || {};
    const rows = G.KashefVIZ ? G.KashefVIZ.compare(readings, fields, !!opts.uncertain) : [];
    const checks = [];
    const add = (id, status, strength, weight, data = {}) =>
      checks.push(Object.assign({ id, status, strength, weight }, data));

    const today = opts.today || new Date().toISOString().slice(0, 10);
    const dob = readings.dob?.canonical || null;
    const exp = readings.expiry?.canonical || null;
    const nat = readings.nationality?.canonical || null;
    const num = readings.passport_no?.canonical || null;
    const sex = readings.sex?.canonical || null;

    if (parseISO(dob) && parseISO(exp)) {
      if (parseISO(exp) > parseISO(dob)) add("VZ_EXP_AFTER_DOB", "pass", "low", 0);
      else add("VZ_EXP_AFTER_DOB", "fail", "high", 45);
      if (parseISO(exp) < new Date(today + "T00:00:00Z")) add("VZ_EXPIRED", "warn", "low", 6, { value: exp });
      else add("VZ_NOT_EXPIRED", "pass", "low", 0, { value: exp });
    }
    if (parseISO(dob)) {
      const age = ageFrom(dob, new Date(today + "T00:00:00Z"));
      if (age >= 0 && age <= 120) add("VZ_AGE", "pass", "low", 0, { value: age });
      else add("VZ_AGE", "warn", "medium", 15, { value: age });
    }
    if (nat) {
      if (isCountry(nat)) add("VZ_COUNTRY", "pass", "low", 0, { value: nat });
      else add("VZ_COUNTRY", "fail", "high", 30, { value: nat });
    }
    if (num && !/^[A-Z0-9]{5,9}$/.test(num)) add("VZ_NUMBER", "fail", "medium", 20, { value: num });
    if (sex) add("VZ_SEX", "pass", "low", 0, { value: sex });

    let score = 0;
    const counts = { match: 0, different: 0, review: 0, unread: 0 };
    for (const r of rows) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      if (r.status === "different") score += 50;
      else if (r.status === "review") score += 15;
    }
    for (const c of checks) {
      if (c.status === "fail") score += c.weight || 35;
      else if (c.status === "warn") score += c.weight || 8;
    }
    const fore = opts.forensics || null;
    if (fore && fore.suspicious) score += fore.strength === "high" ? 30 : 22;
    score = clamp(Math.round(score), 0, 100);
    const level = score >= 70 ? "high" : score >= 40 ? "suspicious" : score >= 15 ? "notice" : "clean";

    const detected = rows.filter((r) => r.status !== "unread").length;
    const available = rows.length > 0 || !!fore;
    return {
      rows, checks, counts, score, level, available,
      detected,
      differences: counts.different,
      reviews: counts.review,
      forensics: fore,
      dob, exp
    };
  }

  // ---------- Error Level Analysis ----------
  function loadUrl(url) {
    return new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = no;
      im.src = url;
    });
  }

  async function forensics(img, band) {
    try {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return null;
      // Analyse the data page above the MRZ strip (the visible zone).
      const regionH = band && band.y ? Math.max(60, Math.round(band.y)) : Math.round(ih * 0.9);
      const targetW = Math.min(1000, iw);
      const scale = targetW / iw;
      const w = Math.max(80, Math.round(iw * scale));
      const h = Math.max(60, Math.round(regionH * scale));
      if (w * h > 1600000) return null;

      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0, iw, regionH, 0, 0, w, h);
      const base = x.getImageData(0, 0, w, h).data;

      // Recompress at a known quality and compare pixel by pixel.
      const re = await loadUrl(c.toDataURL("image/jpeg", 0.9));
      const c2 = document.createElement("canvas");
      c2.width = w; c2.height = h;
      const x2 = c2.getContext("2d", { willReadFrequently: true });
      x2.drawImage(re, 0, 0, w, h);
      const back = x2.getImageData(0, 0, w, h).data;

      const B = 16;
      const cols = Math.ceil(w / B), rowsN = Math.ceil(h / B);
      const blocks = new Float32Array(cols * rowsN);
      let sum = 0;
      for (let by = 0; by < rowsN; by++) {
        for (let bx = 0; bx < cols; bx++) {
          const y0 = by * B, y1 = Math.min(h, y0 + B), x0 = bx * B, x1 = Math.min(w, x0 + B);
          let s = 0, n = 0;
          for (let y = y0; y < y1; y++) {
            for (let xx = x0; xx < x1; xx++) {
              const i = (y * w + xx) * 4;
              const l1 = (base[i] + base[i + 1] + base[i + 2]) / 3;
              const l2 = (back[i] + back[i + 1] + back[i + 2]) / 3;
              s += Math.abs(l1 - l2); n++;
            }
          }
          const v = n ? s / n : 0;
          blocks[by * cols + bx] = v; sum += v;
        }
      }
      const total = cols * rowsN;
      const mean = sum / total;
      let vs = 0;
      for (let i = 0; i < total; i++) vs += (blocks[i] - mean) ** 2;
      const std = Math.sqrt(vs / total) || 1;
      const threshold = Math.max(9, mean + 3.6 * std);

      const boxes = [];
      let flagged = 0;
      for (let by = 0; by < rowsN; by++) {
        for (let bx = 0; bx < cols; bx++) {
          if (blocks[by * cols + bx] > threshold) {
            flagged++;
            if (boxes.length < 40) boxes.push({ x: bx * B, y: by * B, w: B, h: B });
          }
        }
      }
      const frac = flagged / total;
      // A handful of high blocks in a limited area is suspicious. A large
      // fraction means global re-compression/edge noise, which is not.
      const suspicious = flagged >= 3 && frac > 0.004 && frac < 0.28;

      let thumb = null;
      if (suspicious) {
        const t = document.createElement("canvas");
        t.width = w; t.height = h;
        const tx = t.getContext("2d");
        tx.drawImage(c, 0, 0);
        tx.strokeStyle = "rgba(198,40,64,.9)";
        tx.lineWidth = 2;
        for (const b of boxes) tx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
        thumb = t.toDataURL("image/jpeg", 0.72);
      }
      return {
        suspicious,
        strength: suspicious ? (frac < 0.08 ? "medium" : "high") : "low",
        flagged,
        fraction: Math.round(frac * 1000) / 10,
        mean: Math.round(mean * 10) / 10,
        std: Math.round(std * 10) / 10,
        thumb
      };
    } catch (_) {
      return null;
    }
  }

  G.RAMZPage = { analyze, forensics, LEVELS };
})(typeof globalThis === "object" ? globalThis : window);
