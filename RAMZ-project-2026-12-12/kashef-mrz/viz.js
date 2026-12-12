"use strict";
/* قراءة البيانات المطبوعة (VIZ) من صورة صفحة الجواز ومقارنتها بالـ MRZ.
   - موديل Tesseract العام (eng) بيقرا الصفحة كلها ما عدا سطور الـ MRZ.
   - بيدوّر على عناوين الخانات (Surname / Date of birth / ...) وياخد القيمة اللي جنبها أو تحتها.
   - أي اختلاف مع الـ MRZ بيتأكد بقراءة تانية لنفس المكان قبل ما يتحسب «تلاعب».
   - الصورة كلها بتتقري على الجهاز، مفيش أي رفع للسيرفر. */
(function (G) {
  const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
  const workers = {};
  let statusCb = null;

  function loadScript(src) {
    return new Promise((ok, no) => {
      if (G.Tesseract) return ok();
      const s = document.createElement("script");
      s.src = src; s.onload = ok;
      s.onerror = () => no(new Error("تحميل مكتبة قراءة البيانات المطبوعة فشل — محتاج إنترنت أول مرة"));
      document.head.appendChild(s);
    });
  }
  async function getWorker() {
    if (!workers.eng) workers.eng = (async () => {
      await loadScript(TESS);
      const w = await Tesseract.createWorker("eng", 1, {
        logger: (m) => { if (m.status === "recognizing text" && statusCb) statusCb(m.progress); },
      });
      await w.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "1", user_defined_dpi: "300" });
      return w;
    })().catch((e) => { delete workers.eng; throw e; });
    return workers.eng;
  }

  // ---------- أدوات الصورة ----------
  function rawPage(img, ang, W) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = Math.min(1.8, W / iw), w = Math.round(iw * k), h = Math.round(ih * k);
    const pad = Math.ceil(Math.max(w, h) * Math.abs(Math.sin(ang || 0))) + 4;
    const c = document.createElement("canvas");
    c.width = w + pad * 2; c.height = h + pad * 2;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.translate(c.width / 2, c.height / 2);
    x.rotate(ang || 0);
    x.drawImage(img, -w / 2, -h / 2, w, h);
    return c;
  }
  function clone(c) {
    const d = document.createElement("canvas"); d.width = c.width; d.height = c.height;
    d.getContext("2d", { willReadFrequently: true }).drawImage(c, 0, 0);
    return d;
  }
  function gray(c) {
    const x = c.getContext("2d", { willReadFrequently: true });
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    const g = new Float32Array(c.width * c.height);
    for (let i = 0, j = 0; i < p.length; i += 4, j++) g[j] = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    return { g, d, x, w: c.width, h: c.height };
  }
  function stretch(c) {
    const o = gray(c), hist = new Uint32Array(256);
    o.g.forEach((v) => hist[v | 0]++);
    let lo = 0, hi = 255, acc = 0, n = o.g.length;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.02) { lo = i; break; } }
    acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
    const k = 255 / Math.max(1, hi - lo), p = o.d.data;
    for (let j = 0, i = 0; j < o.g.length; j++, i += 4) {
      const v = Math.max(0, Math.min(255, (o.g[j] - lo) * k));
      p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255;
    }
    o.x.putImageData(o.d, 0, 0);
    return c;
  }
  function adaptive(c) {
    const o = gray(c), { w, h, g } = o, S = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) { row += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; }
    }
    const r = Math.max(8, Math.round(w / 40)), p = o.d.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x, x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(h, y + r + 1);
      const sum = S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
      const v = g[j] < (sum / ((x1 - x0) * (y1 - y0))) * 0.88 ? 0 : 255;
      const i = j * 4; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255;
    }
    o.x.putImageData(o.d, 0, 0);
    return c;
  }

  // ---------- استخراج السطور ----------
  function readLines(data) {
    const out = [];
    const push = (ln) => {
      const words = (ln.words || []).map((w) => ({ text: (w.text || "").trim(), conf: Math.max(0, w.confidence || 0), bbox: w.bbox })).filter((w) => w.text);
      if (!words.length) return;
      out.push({ words, text: words.map((w) => w.text).join(" "), bbox: ln.bbox, conf: words.reduce((s, w) => s + w.conf, 0) / words.length });
    };
    (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((pg) => (pg.lines || []).forEach(push)));
    if (!out.length && data.lines) data.lines.forEach(push);
    out.sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
    return out.filter((l) => (l.text.replace(/[^A-Za-z0-9]/g, "").length >= 1) && (l.text.match(/</g) || []).length < 4);
  }
  function medianHeight(lines) {
    const a = lines.map((l) => l.bbox.y1 - l.bbox.y0).sort((x, y) => x - y);
    return a[Math.floor(a.length / 2)] || 20;
  }
  const minX = (a) => Math.min(...a.map((w) => w.bbox.x0));
  const maxX = (a) => Math.max(...a.map((w) => w.bbox.x1));
  const minY = (a) => Math.min(...a.map((w) => w.bbox.y0));
  const maxY = (a) => Math.max(...a.map((w) => w.bbox.y1));
  function wordsValue(words) {
    return { text: words.map((w) => w.text).join(" "), words, bbox: { x0: minX(words), y0: minY(words), x1: maxX(words), y1: maxY(words) }, conf: words.reduce((s, w) => s + w.conf, 0) / words.length };
  }
  // ---------- عناوين الخانات ----------
  const LABELS = [
    ["surname", [/\bsurname\b/gi, /\bfamily\s*name\b/gi, /\blast\s*name\b/gi]],
    ["given_names", [/\bgiven\s*names?\b/gi, /\bfirst\s*names?\b/gi, /\bforenames?\b/gi]],
    ["passport_no", [/\bpassport\s*(no|number|nr)\b/gi, /\bno\.?\s*(du\s*)?passeport\b/gi, /رقم\s*الجواز/g, /رقم\s*جواز\s*السفر/g]],
    ["dob", [/\bdate\s*of\s*birth\b/gi, /\bbirth\s*date\b/gi, /\bdate\s*de\s*naissance\b/gi, /تاريخ\s*الميلاد/g]],
    ["expiry", [/\bdate\s*of\s*expir(y|ation)\b/gi, /\bexpiry\s*date\b/gi, /\bvalid\s*until\b/gi, /\bdate\s*d.expiration\b/gi, /تاريخ\s*الانتهاء/g, /تاريخ\s*انتهاء\s*الصلاحية/g]],
    ["sex", [/\bsex\b/gi, /\bgender\b/gi, /\bالجنس\b/g, /\bالنوع\b/g]],
    ["nationality", [/\bnationality\b/gi, /\bnationalit/gi, /الجنسية/g]],
    ["issuer", [/\bissuing\s*(authority|country|state|government)\b/gi, /\bauthority\b/gi, /\bissued\s*by\b/gi, /جهة\s*الإصدار/g, /جهة\s*الاصدار/g]],
    ["personal_no", [/\bpersonal\s*(no|number|id)\b/gi, /\bnational\s*id\b/gi, /\bid\s*number\b/gi, /الرقم\s*الشخصي/g, /الرقم\s*القومي/g]],
    ["place_of_birth", [/\bplace\s*of\s*birth\b/gi, /\bbirth\s*place\b/gi, /\blieu\s*de\s*naissance\b/gi, /مكان\s*الميلاد/g, /محل\s*الميلاد/g]],
    ["country_of_birth", [/\bcountry\s*of\s*birth\b/gi, /بلد\s*الميلاد/g]],
    ["date_of_issue", [/\bdate\s*of\s*issue\b/gi, /\bissue\s*date\b/gi, /\bissued\s*on\b/gi, /\bdate\s*de\s*delivrance\b/gi, /تاريخ\s*الإصدار/g, /تاريخ\s*الاصدار/g]],
  ];
  function labelRanges(text) {
    const out = [];
    for (const [field, regs] of LABELS) for (const re of regs) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text))) {
        if (m[0]) out.push({ field, start: m.index, end: m.index + m[0].length });
        if (re.lastIndex === m.index) re.lastIndex++;
      }
    }
    return out;
  }
  const isLabelLine = (line) => labelRanges(line.text).length > 0;
  function wordRanges(words) {
    let off = 0;
    return words.map((w) => { const r = { start: off, end: off + w.text.length }; off = r.end + 1; return r; });
  }
  function chunkAfter(line, charEnd, h) {
    const wr = wordRanges(line.words), ranges = labelRanges(line.text);
    let start = wr.findIndex((r) => r.start >= charEnd);
    if (start < 0) return null;
    const out = [];
    for (let i = start; i < line.words.length; i++) {
      const r = wr[i];
      if (ranges.some((g) => g.start >= charEnd && g.start < r.end)) break;
      out.push(line.words[i]);
    }
    if (!out.length) return null;
    return wordsValue(clusters(out, h)[0] || out);
  }
  function overlapX(a, b) { return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)); }
  // السطر ممكن يكون فيه عمودين (قيمة شمال وقيمة يمين) — بنقسمه مجموعات وبعيدة عن بعض
  function clusters(words, h) {
    const out = []; let cur = [];
    for (const w of words) {
      if (cur.length && w.bbox.x0 - cur[cur.length - 1].bbox.x1 > h * 2.2) { out.push(cur); cur = []; }
      cur.push(w);
    }
    if (cur.length) out.push(cur);
    return out;
  }
  function columnValue(line, box, h) {
    let best = null;
    for (const c of clusters(line.words, h)) {
      const x0 = minX(c), x1 = maxX(c);
      const ov = Math.max(0, Math.min(x1, box.x1) - Math.max(x0, box.x0));
      const near = ov > 0 ? 0 : Math.min(Math.abs(x0 - box.x1), Math.abs(box.x0 - x1));
      const score = ov - near * 0.02;
      if (!best || score > best.score) best = { words: c, score, near };
    }
    return best ? { ...wordsValue(best.words), near: best.near } : null;
  }
  function gather(anchor, lines, h) {
    const out = [], ab = anchor.bbox || anchor.line.bbox;
    const same = chunkAfter(anchor.line, anchor.end, h);
    if (same) out.push({ ...same, bonus: 7, dir: "same" });
    for (const ln of lines) {
      if (ln === anchor.line) continue;
      const lb = ln.bbox;
      const below = lb.y0 >= ab.y1 - h * 0.4, above = lb.y1 <= ab.y0 + h * 0.4;
      let dy, bonus;
      if (below) { dy = lb.y0 - ab.y1; if (dy > h * 1.9) continue; bonus = 4 - dy / h; }
      else if (above) { dy = ab.y0 - lb.y1; if (dy > h * 1.9) continue; bonus = 2 - dy / h; }
      else continue;
      const v = columnValue(ln, ab, h);
      if (!v) continue;
      if (isLabelLine({ text: v.text })) continue;
      if (v.near > h * 3) continue;
      out.push({ ...v, bonus: bonus + (v.near === 0 ? 1.5 : 0), dir: below ? "below" : "above" });
    }
    return out;
  }

  // ---------- قراءة القيم ----------
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  function fixDigits(s) {
    return String(s || "").replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  }
  const MONTHS = { JAN: 1, JANUARY: 1, JANV: 1, FEB: 2, FEBRUARY: 2, FEVR: 2, FEV: 2, MAR: 3, MARCH: 3, MARS: 3, APR: 4, APRIL: 4, AVR: 4, MAY: 5, MAI: 5, JUN: 6, JUNE: 6, JUIN: 6, JUL: 7, JULY: 7, JUIL: 7, AUG: 8, AUGUST: 8, AOUT: 8, SEP: 9, SEPT: 9, SEPTEMBER: 9, OCT: 10, OCTOBER: 10, OCTOBRE: 10, NOV: 11, NOVEMBER: 11, DEC: 12, DECEMBER: 12, DECEMBRE: 12 };
  const p2 = (n) => String(n).padStart(2, "0");
  const isoOf = (y, m, d) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${p2(m)}-${p2(d)}` : null;
  };
  function year4(y) { return y < 100 ? (y >= 70 ? 1900 + y : 2000 + y) : y; }
  function addNumeric(out, a, b, y) {
    for (const yy of (y < 100 ? [1900 + y, 2000 + y] : [y])) for (const [d, m] of [[a, b], [b, a]]) {
      const iso = isoOf(yy, m, d); if (iso) out.add(iso);
    }
  }
  function parseDateSet(raw) {
    const out = new Set();
    const t = fixDigits(raw).toUpperCase().replace(/\s+/g, " ").trim();
    let m = t.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/);
    if (m) { const iso = isoOf(+m[1], +m[2], +m[3]); if (iso) out.add(iso); }
    else {
      m = t.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/);
      if (m) addNumeric(out, +m[1], +m[2], +m[3]);
    }
    m = t.match(/(\d{1,2})\s*[\s\-\/.]\s*([A-Z]{3,9})\.?\s*[\s\-\/.,]\s*(\d{2,4})/);
    if (m && MONTHS[m[2]]) {
      for (const yy of (m[3].length <= 2 ? [1900 + +m[3], 2000 + +m[3]] : [+m[3]])) {
        const iso = isoOf(yy, MONTHS[m[2]], +m[1]); if (iso) out.add(iso);
      }
    }
    return out;
  }
  function sexOf(s) {
    const t = String(s || "").toUpperCase(), raw = String(s || "");
    const hasF = /\bFEMALE\b|\bF\b/.test(t) || /أنثى|انثى/.test(raw);
    const hasM = /\bMALE\b|\bM\b/.test(t) || /ذكر/.test(raw);
    if (hasF && hasM) return null; // زي "M/F" — مش واضح
    return hasF ? "F" : hasM ? "M" : null;
  }
  const normPass = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const normLetters = (s) => String(s || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z\u0600-\u06FF ]/g, " ").replace(/\s+/g, " ").trim();
  function lev(a, b) {
    const A = [...a], B = [...b], d = Array.from({ length: A.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= B.length; j++) d[0][j] = j;
    for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    return d[A.length][B.length];
  }
  const sim = (a, b) => { const m = Math.max(a.length, b.length); return m ? 1 - lev(a, b) / m : 0; };
  function nameScore(mrz, printed) {
    const A = normLetters(mrz).split(" ").filter((x) => x.length > 1), B = normLetters(printed).split(" ").filter((x) => x.length > 1);
    if (!A.length || !B.length) return 0;
    let hit = 0;
    for (const a of A) if (B.some((b) => b === a || (a.length >= 4 && (b.startsWith(a) || a.startsWith(b))) || sim(a, b) >= 0.8)) hit++;
    return hit / A.length;
  }
  function plausible(field, s) {
    if (!s) return false;
    const t = String(s).trim();
    if (field === "passport_no") {
      const n = normPass(t);
      return n.length >= 5 && n.length <= 13 && /\d/.test(n) && parseDateSet(t).size === 0;
    }
    if (field === "dob" || field === "expiry" || field === "date_of_issue") return parseDateSet(t).size > 0;
    if (field === "sex") return sexOf(t) !== null;
    if (field === "surname" || field === "given_names" || field === "place_of_birth" || field === "country_of_birth" || field === "authority") { const L = normLetters(t); return L.length >= 2 && L.length <= 60; }
    if (field === "personal_no") { const n = normPass(t); return n.length >= 3 && n.length <= 20; }
    return normLetters(t).length >= 3;
  }
  function pickValue(field, anchors, lines, h) {
    let best = null;
    for (const a of anchors) for (const c of gather(a, lines, h)) {
      if (!plausible(field, c.text)) continue;
      const score = c.bonus + Math.min(100, c.conf) / 25;
      if (!best || score > best.score) best = { ...c, score };
    }
    return best;
  }
  function valueCandidates(field, anchors, lines, h) {
    const all = [];
    for (const a of anchors) for (const c of gather(a, lines, h)) {
      if (!plausible(field, c.text)) continue;
      all.push({ ...c, score: c.bonus + Math.min(100, c.conf) / 25, anchorKey: a.line.bbox.y0 + ":" + a.start });
    }
    all.sort((x, y) => y.score - x.score);
    const kept = [];
    for (const c of all) {
      if (c.score < 3) continue;
      if (kept.some((k) => sameValue(field, k.text, c.text))) continue;
      kept.push(c);
    }
    return kept;
  }
  function parsePage(lines) {
    const h = medianHeight(lines), anchors = [];
    for (const ln of lines) {
      const wr = wordRanges(ln.words);
      for (const g of labelRanges(ln.text)) {
        const ws = ln.words.filter((w, i) => wr[i].end > g.start && wr[i].start < g.end);
        const bbox = ws.length ? { x0: minX(ws), y0: minY(ws), x1: maxX(ws), y1: maxY(ws) } : ln.bbox;
        anchors.push({ field: g.field, line: ln, start: g.start, end: g.end, bbox });
      }
    }
    const out = {}, conflicts = [];
    for (const [field] of LABELS) {
      const own = anchors.filter((a) => a.field === field);
      if (!own.length) continue;
      const cands = valueCandidates(field, own, lines, h);
      if (!cands.length) continue;
      const best = cands[0];
      out[field] = { text: best.text, bbox: best.bbox, conf: best.conf };
      // قيمة تانية مختلفة لنفس الحقل: مؤشر تعديل فوق الطباعة، بشرط ثقة عالية وقرب في الترجيح
      const second = cands.find((c) => c.anchorKey !== best.anchorKey && c.conf >= 70 && c.score >= best.score - 2.2);
      if (second) conflicts.push({ field, values: [clean(best.text), clean(second.text)], conf: Math.round(second.conf) });
    }
    // النوع أحياناً بيبقى حرف واحد تحت العنوان بعيد ناحية تانية (صفحات بعمودين) — بندوّر عليه جنب العنوان
    if (!out.sex) {
      const sexAnchors = anchors.filter((a) => a.field === "sex");
      const cand = sexAnchors.length ? lines.filter((l) => {
        const t = l.text.trim();
        if (!/^(m|f|male|female|ذكر|أنثى|انثى)$/i.test(t)) return false;
        return sexAnchors.some((a) => Math.abs((l.bbox.y0 + l.bbox.y1) / 2 - (a.line.bbox.y0 + a.line.bbox.y1) / 2) <= h * 3.5);
      }).sort((a, b) => b.conf - a.conf)[0] : null;
      if (cand) out.sex = { text: cand.text.trim(), bbox: cand.bbox, conf: cand.conf };
    }
    return { fields: out, conflicts };
  }

  // ---------- مقارنة الحقول ----------
  const dnEn = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch (_) { return null; } })();
  const dnAr = (() => { try { return new Intl.DisplayNames(["ar"], { type: "region" }); } catch (_) { return null; } })();
  const ALIASES = {
    GBR: ["BRITISH", "UK"], USA: ["AMERICAN", "UNITED STATES"], ARE: ["EMIRATI", "UAE"],
    SAU: ["SAUDI"], EGY: ["EGYPTIAN"], D: ["GERMAN"], DEU: ["GERMAN"], FRA: ["FRENCH"],
    ITA: ["ITALIAN"], ESP: ["SPANISH"], TUR: ["TURKISH"], IND: ["INDIAN"], CHN: ["CHINESE"],
    JPN: ["JAPANESE"], KOR: ["KOREAN"], CAN: ["CANADIAN"], AUS: ["AUSTRALIAN"], BRA: ["BRAZILIAN"],
    RUS: ["RUSSIAN"], PAK: ["PAKISTANI"], NGA: ["NIGERIAN"], SDN: ["SUDANESE"], JOR: ["JORDANIAN"],
    KWT: ["KUWAITI"], QAT: ["QATARI"], BHR: ["BAHRAINI"], OMN: ["OMANI"], LBY: ["LIBYAN"],
    TUN: ["TUNISIAN"], DZA: ["ALGERIAN"], MAR: ["MOROCCAN"], IRQ: ["IRAQI"], SYR: ["SYRIAN"],
    LBN: ["LEBANESE"], PSE: ["PALESTINIAN"], YEM: ["YEMENI"], UTO: ["UTOPIAN"],
  };
  const normAll = (s) => String(s || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z\u0600-\u06FF0-9]/g, "").trim();
  function countryMatches(code0, text) {
    const code = String(code0 || "").replace(/</g, "").toUpperCase();
    if (!code) return false;
    const names = [code, ...(ALIASES[code] || [])];
    const key = code === "D" ? "DEU" : code;
    for (const dn of [dnEn, dnAr]) { try { const n = dn && dn.of(key); if (n) names.push(n); } catch (_) {} }
    const t = normAll(text), c = normAll(code);
    return names.some((n) => { const nn = normAll(n); return nn.length >= 3 && (t.includes(nn) || nn.includes(t)); }) || (c.length >= 3 && t.includes(c));
  }
  function evaluate(field, mrz, raw) {
    const text = String(raw || "").trim();
    if (!text) return "unsure";
    if (field === "passport_no" || field === "personal_no") return normPass(text) === normPass(mrz) ? "match" : "mismatch";
    if (field === "dob" || field === "expiry") { const set = parseDateSet(text); return !set.size ? "unsure" : set.has(mrz) ? "match" : "mismatch"; }
    if (field === "sex") { const s = sexOf(text); return !s ? "unsure" : s === mrz ? "match" : "mismatch"; }
    // لو القيمة اللي اتقرت عربي والـ MRZ لاتيني، مفيش مقارنة حرفية ممكنة — مانتهمش
    if (field === "surname" || field === "given_names") {
      if (/[\u0600-\u06FF]/.test(text) && /[A-Z]/.test(mrz)) return "unsure";
      const sc = nameScore(mrz, text); return sc >= 0.999 ? "match" : sc < 0.5 ? "mismatch" : "unsure";
    }
    return countryMatches(mrz, text) ? "match" : "unsure"; // الجنسية وجهة الإصدار: بنأكد المطابقة بس، مش بنتهم في اختلاف
  }
  function sameValue(field, a, b) {
    if (field === "passport_no" || field === "personal_no") return normPass(a) === normPass(b);
    if (field === "dob" || field === "expiry" || field === "date_of_issue") { const A = parseDateSet(a), B = parseDateSet(b); return A.size > 0 && [...A].some((x) => B.has(x)); }
    if (field === "sex") return sexOf(a) !== null && sexOf(a) === sexOf(b);
    if (field === "surname" || field === "given_names") return sim(normLetters(a), normLetters(b)) >= 0.75;
    return normAll(a) === normAll(b);
  }
  function mrzOf(report) {
    const f = report.fields || {}, l2 = (report.lines && report.lines[1]) || "";
    return {
      passport_no: f.passport_no || "", dob: f.dob || "", expiry: f.expiry || "",
      sex: l2[20] || "", surname: f.surname || "", given_names: f.given_names || "",
      nationality: f.nationality || "", issuer: f.issuer || "",
      personal_no: /^<+$/.test(f.personal_no || "") ? "" : (f.personal_no || ""),
    };
  }
  const DATE_RE = /\d{1,2}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*\d{2,4}|\d{4}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\.?\s+\d{2,4}/g;
  function globalFind(field, mrz, lines) {
    const all = lines.map((l) => l.text).join(" \n ");
    if (field === "passport_no") {
      const target = normPass(mrz);
      const hit = all.split(/[^A-Za-z0-9]+/).filter(Boolean).find((t) => normPass(t) === target);
      return hit ? { text: hit, bbox: null, conf: 70 } : null;
    }
    if (field === "dob" || field === "expiry") {
      const t = all.toUpperCase();
      let m;
      DATE_RE.lastIndex = 0;
      while ((m = DATE_RE.exec(t))) if (parseDateSet(m[0]).has(mrz)) return { text: m[0], bbox: null, conf: 70 };
      return null;
    }
    if (field === "surname") {
      const hit = all.split(/[^A-Za-z]+/).filter((t) => t.length > 1).find((t) => sim(t.toUpperCase(), mrz.toUpperCase()) >= 0.85 || t.toUpperCase().startsWith(mrz.toUpperCase()));
      return hit ? { text: hit, bbox: null, conf: 70 } : null;
    }
    return null;
  }
  function makeCrop(src, b, h) {
    const pad = Math.max(6, (b.y1 - b.y0) * 0.3);
    const x0 = Math.max(0, b.x0 - pad), y0 = Math.max(0, b.y0 - pad), x1 = Math.min(src.width, b.x1 + pad), y1 = Math.min(src.height, b.y1 + pad);
    const cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
    const sc = Math.max(1.6, Math.min(4, (h || 90) / ch));
    const c = document.createElement("canvas"); c.width = Math.round(cw * sc); c.height = Math.round(ch * sc);
    const x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(src, x0, y0, cw, ch, 0, 0, c.width, c.height);
    return stretch(c);
  }
  async function verify(w, src, cand, field, mrz, onStatus) {
    if (!cand.bbox) return null;
    onStatus && onStatus("بتأكد من الاختلاف بقراءة تانية…");
    await w.setParameters({ tessedit_pageseg_mode: "7" });
    let data;
    try { ({ data } = await w.recognize(makeCrop(src, cand.bbox, (cand.bbox.y1 - cand.bbox.y0) * 1.8), {}, { text: true })); }
    finally { await w.setParameters({ tessedit_pageseg_mode: "3" }); }
    const text = String(data.text || "").replace(/\s+/g, " ").trim();
    if (!text) return null;
    const words = (data.words || []).filter((x) => (x.text || "").trim());
    const conf = words.length ? words.reduce((s, x) => s + Math.max(0, x.confidence || 0), 0) / words.length : 0;
    return { text, conf, status: evaluate(field, mrz, text) };
  }
  function clean(t) { return String(t || "").replace(/\s+/g, " ").trim().slice(0, 80); }

  // ---------- القراءة الكاملة ----------
  const SPEC = [
    ["passport_no", "رقم الجواز"], ["dob", "تاريخ الميلاد"], ["expiry", "تاريخ الانتهاء"],
    ["sex", "النوع"], ["surname", "الاسم الأخير"], ["given_names", "الأسماء"],
    ["nationality", "الجنسية"], ["issuer", "الدولة المُصدِرة"], ["personal_no", "الرقم الشخصي"],
  ];
  const EXTRA_FIELDS = ["place_of_birth", "country_of_birth", "date_of_issue"];
  function extrasOf(parsed) {
    const out = [];
    for (const field of EXTRA_FIELDS) {
      const v = parsed[field];
      if (!v) continue;
      let status = "info";
      if (field === "date_of_issue") status = parseDateSet(v.text).size ? "valid" : "invalid";
      out.push({ field, text: clean(v.text), conf: Math.round(v.conf), status });
    }
    return out;
  }
  function issueFindings(parsed, mrz) {
    const out = [], v = parsed.date_of_issue;
    if (!v || v.conf < 55) return out;
    const dates = [...parseDateSet(v.text)];
    const val = clean(v.text);
    if (!dates.length) {
      out.push({ id: "VIZ_ISSUE_DATE", code: "issueInvalid", status: "warn", severity: "medium", field: "date_of_issue", value: val });
      return out;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (dates.every((d) => d > today)) {
      out.push({ id: "VIZ_ISSUE_DATE", code: "issueFuture", status: "fail", severity: "high", field: "date_of_issue", value: val });
      return out;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(mrz.expiry || "") && dates.every((d) => d > mrz.expiry)) {
      out.push({ id: "VIZ_ISSUE_DATE", code: "issueAfterExpiry", status: "fail", severity: "high", field: "date_of_issue", value: val });
    }
    return out;
  }
  async function read(img, report, { box = null, onStatus = () => {} } = {}) {
    statusCb = (p) => onStatus(`بقرا البيانات المطبوعة… ${Math.round(p * 100)}%`);
    const w = await getWorker();
    const W = Math.max(1600, Math.min(2400, img.naturalWidth || img.width || 1600));
    const ang = box && isFinite(box.ang) ? box.ang : 0;
    const raw = rawPage(img, ang, W);
    let lines = [], parsed = {}, conflicts = [];
    const preps = [stretch, adaptive];
    for (let i = 0; i < preps.length; i++) {
      onStatus(i ? "بجرب قراءة أوضح للصفحة…" : "بدوّر على عناوين الخانات في الصفحة…");
      const { data } = await w.recognize(preps[i](clone(raw)), {}, { blocks: true, text: true });
      lines = readLines(data);
      const pg = parsePage(lines);
      parsed = pg.fields;
      conflicts = pg.conflicts;
      if (Object.keys(parsed).length >= 3) break;
    }
    if (!lines.length) return null;
    const mrz = mrzOf(report);
    for (const [field] of SPEC) {
      if (parsed[field] || !mrz[field]) continue;
      if (field === "sex" || field === "nationality" || field === "issuer" || field === "given_names") continue;
      const hit = globalFind(field, mrz[field], lines);
      if (hit) parsed[field] = hit;
    }
    const comparisons = [], skipped = [];
    for (const [field, label] of SPEC) {
      const mv = mrz[field];
      if (!mv) { skipped.push(label); continue; }
      if ((field === "dob" || field === "expiry") && !/^\d{4}-\d{2}-\d{2}$/.test(mv)) { skipped.push(label); continue; }
      if (field === "sex" && mv !== "M" && mv !== "F") { skipped.push(label); continue; }
      const val = parsed[field], row = { field, label, mrz: mv, printed: val ? clean(val.text) : "", status: "notfound", confidence: val ? Math.round(val.conf) : 0, verified: false };
      if (!val) { comparisons.push(row); continue; }
      let status = evaluate(field, mv, val.text);
      if (status === "mismatch") {
        const v = await verify(w, raw, val, field, mv, onStatus).catch(() => null);
        row.verified = !!v;
        if (v && v.status === "match") { status = "match"; row.note = "أول قراءة كانت غلط والتأكيد طابق الـ MRZ"; row.printed = clean(v.text); }
        else if (v && v.status === "mismatch" && sameValue(field, val.text, v.text)) { status = "mismatch"; row.printed = clean(val.text); }
        else status = "unsure";
      }
      // أمان ضد ربط القيمة بالخانة الغلط: لو القيمة الصحيحة موجودة في مكان تاني في الصفحة، مانتهمش
      if (status === "mismatch" && field !== "sex") {
        const elsewhere = globalFind(field, mv, lines);
        if (elsewhere && (field === "dob" || field === "expiry" || field === "passport_no" || field === "surname")) {
          status = "match"; row.note = "القيمة الصحيحة ظهرت في مكان تاني في الصفحة"; row.printed = clean(elsewhere.text);
        }
      }
      row.status = status;
      comparisons.push(row);
    }
    onStatus("✓ خلصت قراءة البيانات المطبوعة.");
    return {
      lines: lines.map((l) => l.text).slice(0, 120), fields: parsed, comparisons, skipped,
      extras: extrasOf(parsed), conflicts: (conflicts || []).filter((c) => !["sex", "nationality", "issuer"].includes(c.field)),
      findings: issueFindings(parsed, mrz), angle: ang,
    };
  }

  G.VIZOCR = { read, _parsePage: parsePage, _parseDateSet: parseDateSet, _evaluate: evaluate };
})(window);
