"use strict";
/* RAMZ — واجهة الفحص: تنقل بين الصفحات، قراءة الصورة، مقارنة المطبوع، التقرير، والأرشيف. */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const T = (k, p) => I18N.t(k, p);
const TT = (m) => I18N.tt(m);
const fmtNum = (n) => I18N.fmtNum(n);
const fmtScore = (n) => I18N.fmtScore(n);
const fmtDate = (ts) => I18N.fmtDate(ts);

let lowConf = null;          // [[line,pos]] من قراءة الصورة
let source = "text";
let lastReport = null;
let currentImg = null;       // آخر صورة اتقرت (للمقارنة مع البيانات المطبوعة)
let currentRead = null;      // نتيجة قراءة الـ MRZ من الصورة (فيها زاوية الميل)
let vizCache = null;         // cache لقراءة البيانات المطبوعة
let busy = false;

// ---------- أيقونات SVG ----------
const ICONS = {
  check: '<path d="m4 12 5 5L20 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  alert: '<path d="M12 3 2 21h20z"/><path d="M12 9v5M12 18h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1.2-1.5 2.5"/><path d="M12 17h.01"/>',
  shield: '<path d="m12 3 8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M7 3v6h10V3"/><path d="M7 21v-7h10v7"/>',
  printer: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="1"/><path d="M7 17h10v4H7z"/>',
  download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/>',
  dash: '<path d="M5 12h14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
};
function ic(name, cls) {
  return `<svg class="ico${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}
const LEVEL_ICON = { clean: ic("shield"), notice: ic("alert"), suspicious: ic("alert"), high: ic("alert") };
const LEVEL_ICON_NAME = { clean: "shield", notice: "alert", suspicious: "alert", high: "alert" };
const ICON = { pass: ic("check"), fail: ic("x"), warn: ic("alert"), read_error: ic("help") };

// ---------- التنقل بين الصفحات ----------
const PAGES = ["home", "scan", "result", "archive"];
function updateResultNav() { $("#navResult").classList.toggle("hidden", !lastReport); }
function showPage(name, { scroll = true } = {}) {
  if (!PAGES.includes(name)) name = "home";
  $$(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + name));
  $$(".navbtn").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  if (name === "result") updateResultNav();
  if (name === "archive") renderArchive();
  if (name === "home") loadStats();
  if (location.hash !== "#" + name) { try { history.replaceState(null, "", "#" + name); } catch (_) { location.hash = name; } }
  if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
}
document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-page]");
  if (!nav) return;
  e.preventDefault();
  showPage(nav.dataset.page);
});

// ---------- التابات ----------
$$(".tab").forEach((t) => t.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.toggle("active", x === t));
  $$(".panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + t.dataset.tab));
  if (t.dataset.tab === "image") MRZOCR.getWorker("mrz").catch(() => {});
}));

// ---------- خانات الكتابة ----------
function updateCount() {
  [["#l1", "#c1"], ["#l2", "#c2"]].forEach(([i, c]) => {
    const n = $(i).value.replace(/\s/g, "").length;
    $(c).textContent = n + "/44";
    $(c).className = "count " + (n === 44 ? "ok" : n ? "bad" : "");
  });
}
["#l1", "#l2"].forEach((id) => $(id).addEventListener("input", (e) => {
  const el = e.target, pos = el.selectionStart;
  el.value = el.value.toUpperCase();
  try { el.setSelectionRange(pos, pos); } catch (_) {}
  // لو المستخدم عدّل السطرين بإيده، منقارنش بصورة قديمة (علشان مانطلعش اختلاف غلط)
  source = "text"; lowConf = null; currentImg = null; currentRead = null; vizCache = null;
  $("#confhint").textContent = "";
  updateCount();
}));
updateCount();

// ---------- العينات ----------
const SAMPLE_KEYS = { "عينة ICAO الرسمية (Doc 9303)": "sample.icao", "جواز وهمي سليم": "sample.clean" };
const TAMPER_KEYS = {
  "تغيير رقم في تاريخ الميلاد": "tamper.dob_digit",
  "تغيير رقم في تاريخ الانتهاء (تمديد الصلاحية)": "tamper.expiry_digit",
  "تغيير رقم في رقم الجواز": "tamper.passport_digit",
  "تزوير محترف: تغيير الميلاد وإعادة حساب أرقام التحقق": "tamper.recompute",
  "تغيير حرف في الاسم": "stat.name_char",
  "تغيير الجنسية": "stat.nationality",
  "تغيير رقم تحقق بس": "stat.check_digit",
  "تغيير تاريخ الميلاد مع إعادة حساب كل أرقام التحقق (تزوير محترف)": "stat.recompute",
};
function sampleLabel(label) {
  if (SAMPLE_KEYS[label]) return T(SAMPLE_KEYS[label]);
  const p = "متلاعب فيه: ";
  if (label.startsWith(p)) {
    const kind = label.slice(p.length);
    return T("sample.tampered", { kind: T(TAMPER_KEYS[kind] || kind) });
  }
  return label;
}
function tamperLabel(label) {
  for (const [ar, key] of Object.entries(TAMPER_KEYS)) if (label.includes(ar)) return T(key);
  return label;
}
async function loadSamples() {
  try {
    const list = MRZEngine.samples();
    const box = $("#samples");
    box.innerHTML = "";
    list.forEach((s) => {
      const b = document.createElement("button");
      b.textContent = sampleLabel(s.label);
      b.onclick = () => {
        $("#l1").value = s.line1; $("#l2").value = s.line2;
        source = "text"; lowConf = null; currentImg = null; currentRead = null; vizCache = null;
        $("#confhint").textContent = ""; updateCount(); runCheck();
      };
      box.appendChild(b);
    });
    const more = document.createElement("button");
    more.textContent = T("sample.more");
    more.onclick = loadSamples;
    box.appendChild(more);
  } catch (e) { $("#samples").textContent = T("alert.samples"); }
}
loadSamples();

// ---------- الفحص ----------
$("#go").addEventListener("click", runCheck);
async function runCheck() {
  if (busy) return;
  const line1 = $("#l1").value, line2 = $("#l2").value;
  if (!line1.trim() && !line2.trim()) { alert(T("alert.empty")); return; }
  const btn = $("#go"); busy = true; btn.disabled = true; btn.textContent = T("scan.busy");
  try {
    const report = MRZEngine.check(line1, line2, source, lowConf);
    report.source = source;
    if (source === "image" && currentImg) {
      report._img = currentImg;
      report._box = currentRead && currentRead.box;
    }
    if (source === "image") { $("#l1").value = report.lines[0]; $("#l2").value = report.lines[1]; updateCount(); }
    const BASIC = ["FMT_DOCTYPE", "LG_ISSUER", "LG_NATIONALITY", "LG_DOB_VALID", "LG_EXP_VALID", "LG_SEX"];
    const broken = report.checks.filter((c) => BASIC.includes(c.id) && c.status === "fail").length;
    if (source === "image" && broken >= 2) {
      renderUnclear(broken);
      source = "text"; lowConf = [];
      return;
    }
    if (source === "image" && currentImg && !(currentRead && currentRead.unclear)) {
      try {
        const key = report.lines.join("|");
        if (!vizCache || vizCache.key !== key) {
          setStatus(T("status.viz"));
          const viz = await VIZOCR.read(currentImg, report, { box: currentRead && currentRead.box, onStatus: setStatus })
            .catch((e) => { console.warn("VIZ:", e); return null; });
          vizCache = { key, viz };
        }
        if (vizCache.viz) {
          attachViz(report, vizCache.viz);
          setStatus(T("status.done"));
        } else {
          setStatus(T("status.vizFail"), true);
        }
      } catch (e) { console.warn("VIZ:", e); }
    }
    render(report);
  } catch (e) {
    console.error(e);
    alert(T("alert.scanError", { msg: e.message || e }));
  } finally { busy = false; btn.disabled = false; btn.textContent = T("scan.go"); }
}

// ---------- مقارنة البيانات المطبوعة ----------
function mrzHtml(lines, checks) {
  const mark = [Array(44).fill(""), Array(44).fill("")];
  const rank = { "": 0, warn: 1, read: 2, fail: 3 };
  checks.forEach((c) => {
    const cls = c.status === "fail" ? "fail" : c.status === "read_error" ? "read" : c.status === "warn" ? "warn" : "";
    if (!cls) return;
    const pos = c.id === "CD_COMPOSITE" ? [[2, 43, 44]] : (c.positions || []);
    pos.forEach(([ln, a, b]) => { for (let i = a; i < b && i < 44; i++) if (rank[cls] > rank[mark[ln - 1][i]]) mark[ln - 1][i] = cls; });
  });
  return lines.map((l, k) => [...l].map((ch, i) => mark[k][i] ? `<span class="${mark[k][i]}">${esc(ch)}</span>` : esc(ch)).join("")).join("\n");
}
const VIZ_FIELDS = {
  passport_no: { labelKey: "field.passport_no", sev: "critical", pos: [[2, 0, 9]], cd: "CD_PASSPORT" },
  dob: { labelKey: "field.dob", sev: "critical", pos: [[2, 13, 19]], cd: "CD_DOB" },
  expiry: { labelKey: "field.expiry", sev: "critical", pos: [[2, 21, 27]], cd: "CD_EXPIRY" },
  sex: { labelKey: "field.sex", sev: "high", pos: [[2, 20, 21]] },
  surname: { labelKey: "field.surname", sev: "medium", pos: [[1, 5, 44]] },
  given_names: { labelKey: "field.given_names", sev: "medium", pos: [[1, 5, 44]] },
  nationality: { labelKey: "field.nationality", sev: "medium", pos: [[2, 10, 13]] },
  issuer: { labelKey: "field.issuer", sev: "medium", pos: [[1, 2, 5]] },
  personal_no: { labelKey: "field.personal_no", sev: "high", pos: [[2, 28, 42]] },
};
const FIELD_BY_LABEL = {
  "رقم الجواز": "passport_no", "تاريخ الميلاد": "dob", "تاريخ الانتهاء": "expiry", "النوع": "sex",
  "الاسم الأخير": "surname", "الأسماء": "given_names", "الجنسية": "nationality",
  "الدولة المُصدِرة": "issuer", "الرقم الشخصي": "personal_no",
};
function fieldName(field, fallback) {
  return VIZ_FIELDS[field] ? T(VIZ_FIELDS[field].labelKey) : (fallback || field);
}
function attachViz(r, viz) {
  r.viz = viz;
  const weak = new Set((r.low_conf || []).map(([l, p]) => l + ":" + p));
  const weakHit = (pos) => pos.some(([ln, a, b]) => { for (let i = a; i < b; i++) if (weak.has(ln + ":" + i)) return true; return false; });
  const cd = Object.fromEntries((r.checks || []).filter((c) => c.id.startsWith("CD_")).map((c) => [c.id, c.status]));
  const checks = [];
  for (const row of viz.comparisons || []) {
    const spec = VIZ_FIELDS[row.field];
    if (!spec) continue;
    let status = row.status;
    if (status === "mismatch" && weakHit(spec.pos)) status = "read_error";
    if (status === "mismatch" && spec.cd && cd[spec.cd] !== "pass") {
      status = "read_error";
      row.noteKey = "viz.noteCdFail";
    }
    row.effective_status = status;
    const id = "VIZ_" + row.field.toUpperCase();
    if (status === "mismatch") checks.push({
      id, status: "fail", severity: spec.sev, field: row.field,
      message: `البيانات المطبوعة مختلفة عن الـ MRZ — ${T(spec.labelKey)}`,
      msgKey: "viz.checkMismatch", msgParams: { field: T(spec.labelKey) },
      expected: row.mrz, found: row.printed, positions: spec.pos,
      suggKey: "viz.suggest",
    });
    else if (status === "read_error") checks.push({
      id, status: "read_error", severity: spec.sev, field: row.field,
      message: `اختلاف بين المطبوع والـ MRZ في ${T(spec.labelKey)} — ممكن يكون خطأ في قراءة الـ MRZ؛ راجع الحرف`,
      msgKey: "viz.checkRead", msgParams: { field: T(spec.labelKey) },
      expected: row.mrz, found: row.printed, positions: spec.pos,
    });
  }
  // نفس الحقل بقيمتين مختلفتين في الصفحة — مؤشر تعديل فوق الطباعة
  for (const c of viz.conflicts || []) {
    const spec = VIZ_FIELDS[c.field];
    if (!spec) continue;
    const name = T(spec.labelKey);
    checks.push({
      id: "VIZ_CONFLICT_" + c.field.toUpperCase(), status: "fail", severity: "high", field: c.field,
      message: `قيمتان مختلفتان للحقل نفسه في الصفحة — ${name}`,
      msgKey: "viz.conflictMsg", msgParams: { field: name },
      expected: c.values[0], found: c.values.slice(1).join(" / "), positions: spec.pos,
      suggKey: "viz.conflictSugg",
    });
  }
  // فحوصات البيانات المطبوعة الإضافية (تاريخ الإصدار)
  for (const f of viz.findings || []) {
    checks.push({
      id: f.id, status: f.status, severity: f.severity, field: f.field,
      message: `ملاحظة على البيانات المطبوعة — ${f.value}`,
      msgKey: "viz." + f.code, msgParams: { value: f.value },
      expected: null, found: f.value, positions: [[2, 21, 27]],
      suggKey: "viz.issueCheckSugg",
    });
  }
  if (checks.length) MRZEngine.addChecks(r, checks);
}
const VIZ_ST = {
  match: ["check", "viz.match", "pass"],
  mismatch: ["x", "viz.mismatch", "fail"],
  read_error: ["help", "viz.read_error", "warn"],
  unsure: ["help", "viz.unsure", "muted"],
  notfound: ["dash", "viz.notfound", "muted"],
};
function vizNote(c) {
  if (c.noteKey) return T(c.noteKey);
  return c.note ? TT(c.note) : "";
}
function vizHtml(r) {
  const v = r.viz;
  if (!v) return "";
  const rows = (v.comparisons || []).filter((c) => VIZ_FIELDS[c.field]);
  const extras = v.extras || [], conflicts = v.conflicts || [], findings = v.findings || [];
  if (!rows.length && !extras.length && !(v.lines || []).length) return "";
  const bad = rows.filter((c) => c.effective_status === "mismatch").length + conflicts.length;
  const read = rows.filter((c) => c.effective_status === "read_error").length;
  const badFindings = findings.filter((f) => f.status === "fail").length;
  const head = bad
    ? `<div class="viz-summary bad">${ic("x")} ${T("viz.bad", { n: fmtNum(bad) })}</div>`
    : read
      ? `<div class="viz-summary warn">${ic("alert")} ${T("viz.warn", { n: fmtNum(read) })}</div>`
      : `<div class="viz-summary ok">${ic("check")} ${T("viz.ok")}</div>`;
  const overall = (r.level === "high" || r.level === "suspicious") && !bad
    ? `<p class="vizhelp warnish">${T("viz.overall")}</p>` : "";
  const extraWarn = badFindings ? `<p class="vizhelp warnish">${T("viz.issueWarn")}</p>` : "";
  const skipped = (v.skipped || []).length
    ? `<p class="vizhelp">${T("viz.skipped", { list: v.skipped.map((x) => (FIELD_BY_LABEL[x] ? T("field." + FIELD_BY_LABEL[x]) : esc(x))).join(T("summary.listSep")) })}</p>` : "";
  const table = rows.length ? `<div class="tablewrap"><table class="viztable"><thead><tr><th>${T("viz.colField")}</th><th>${T("viz.colMrz")}</th><th>${T("viz.colPrinted")}</th><th>${T("viz.colResult")}</th></tr></thead><tbody>
    ${rows.map((c) => {
      const st = VIZ_ST[c.effective_status] || VIZ_ST.unsure;
      return `<tr class="${c.effective_status === "mismatch" ? "row-bad" : ""}"><td>${esc(fieldName(c.field, c.label))}</td><td class="v">${esc(c.mrz)}</td><td class="v">${esc(c.printed || "—")}</td><td><span class="badge ${st[2]}">${ic(st[0])} ${T(st[1])}</span>${vizNote(c) ? `<small class="viznote">${esc(vizNote(c))}</small>` : ""}${c.confidence ? `<small class="vizconf">${T("viz.conf", { n: fmtNum(c.confidence) })}</small>` : ""}</td></tr>`;
    }).join("")}
    </tbody></table></div>` : "";
  const extraRows = extras.length ? `<div class="tablewrap"><table class="viztable extratable"><thead><tr><th>${T("viz.colField")}</th><th>${T("viz.colPrinted")}</th><th>${T("viz.colResult")}</th></tr></thead><tbody>
    ${extras.map((x) => {
      const cls = x.status === "invalid" ? "fail" : x.status === "valid" ? "pass" : "muted";
      const name = x.status === "invalid" ? "viz.statusInvalid" : x.status === "valid" ? "viz.statusValid" : "viz.statusInfo";
      return `<tr><td>${esc(fieldName(x.field))}</td><td class="v">${esc(x.text)}</td><td><span class="badge ${cls}">${T(name)}</span><small class="vizconf">${T("viz.conf", { n: fmtNum(x.conf) })}</small></td></tr>`;
    }).join("")}
    </tbody></table></div>` : "";
  return `<div class="card vizcard"><h2>${T("viz.title")}</h2>${head}${overall}${extraWarn}${skipped}
    ${table}
    ${extras.length ? `<h3 class="vizsub">${T("viz.extraTitle")}</h3>${extraRows}<p class="vizhelp">${T("viz.extraHelp")}</p>` : ""}
    <p class="vizhelp">${T("viz.help")}</p>
    ${(v.lines || []).length ? `<details class="vizraw"><summary>${T("viz.raw", { n: fmtNum(v.lines.length) })}</summary><pre dir="ltr">${esc(v.lines.slice(0, 80).join("\n"))}</pre></details>` : ""}
  </div>`;
}
// ---------- عرض التقرير ----------
function vizBoxToPct(img, bbox, ang) {
  if (!bbox) return null;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return null;
  const W = Math.max(1600, Math.min(2400, iw));
  const k = Math.min(1.8, W / iw), w = Math.round(iw * k), h = Math.round(ih * k);
  const a = ang || 0;
  const pad = Math.ceil(Math.max(w, h) * Math.abs(Math.sin(a))) + 4;
  const cw = w + pad * 2, ch = h + pad * 2;
  const cos = Math.cos(a), sin = Math.sin(a);
  const pts = [[bbox.x0, bbox.y0], [bbox.x1, bbox.y0], [bbox.x0, bbox.y1], [bbox.x1, bbox.y1]].map(([x, y]) => {
    const dx = x - cw / 2, dy = y - ch / 2;
    const rx = dx * cos + dy * sin, ry = -dx * sin + dy * cos;
    return { x: (rx + w / 2) / k, y: (ry + h / 2) / k };
  });
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = Math.max(2, (x1 - x0) * 0.04), py = Math.max(2, (y1 - y0) * 0.12);
  x0 = Math.max(0, x0 - px); y0 = Math.max(0, y0 - py);
  x1 = Math.min(iw, x1 + px); y1 = Math.min(ih, y1 + py);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0 / iw * 100, y: y0 / ih * 100, w: (x1 - x0) / iw * 100, h: (y1 - y0) / ih * 100 };
}
function imageOverlays(r) {
  const img = r._img;
  if (!img) return [];
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const v = r.viz, out = [];
  if (v) {
    const seen = new Set();
    const add = (field, kind) => {
      if (!field || seen.has(field + ":" + kind)) return;
      const f = (v.fields || {})[field];
      if (!f || !f.bbox) return;
      const p = vizBoxToPct(img, f.bbox, v.angle || 0);
      if (!p) return;
      seen.add(field + ":" + kind);
      out.push({ ...p, kind, label: T("field." + field) });
    };
    for (const c of v.comparisons || []) {
      if (c.effective_status === "mismatch") add(c.field, "diff");
      else if (c.effective_status === "read_error") add(c.field, "read");
    }
    for (const c of v.conflicts || []) add(c.field, "diff");
    for (const f of v.findings || []) if (f.status === "fail") add(f.field, "diff");
  }
  const box = r._box;
  const integrity = (r.checks || []).some((c) => c.status === "fail" && (/^CD_/.test(c.id) || /^FMT_/.test(c.id) || /^LG_(ISSUER|NATIONALITY|DOB_VALID|SEX|NAME)$/.test(c.id)));
  if (box && integrity) {
    const x0 = Math.max(1, box.x / iw * 100);
    const x1 = Math.min(99, (box.x + box.w) / iw * 100);
    const y0 = Math.max(0, box.y / ih * 100);
    const y1 = Math.min(100, (box.y + box.h) / ih * 100);
    out.push({
      x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0),
      kind: "diff mrz", label: T("report.imageMrz"),
    });
  }
  return out;
}
function scanImageHtml(r) {
  const img = r._img;
  if (r.source !== "image" || !img) return "";
  const boxes = imageOverlays(r);
  const diff = boxes.filter((b) => b.kind === "diff").length;
  const read = boxes.filter((b) => b.kind === "read").length;
  const help = diff ? T("report.imageHelpDiff") : read ? T("report.imageHelpRead") : T("report.imageHelpOk");
  const legend = boxes.length
    ? `<div class="imglegend">${diff ? `<span><i></i>${T("report.imageDiff")}</span>` : ""}${read ? `<span><i class="read"></i>${T("report.imageRead")}</span>` : ""}</div>` : "";
  return `<div class="card scancard"><h2>${T("report.imageTitle")}</h2>
    <div class="scanfig">
      <img src="${esc(img.src)}" alt="${esc(T("report.imageAlt"))}">
      ${boxes.map((b) => `<span class="ovl ${b.kind}" style="left:${b.x.toFixed(2)}%;top:${b.y.toFixed(2)}%;width:${b.w.toFixed(2)}%;height:${b.h.toFixed(2)}%"><b>${esc(b.label)}</b></span>`).join("")}
    </div>
    ${legend}
    <p class="vizhelp">${help}</p>
  </div>`;
}
function checkMsg(c) { return c.msgKey ? T(c.msgKey, c.msgParams || {}) : TT(c.message); }
function checkSuggs(c) {
  if (c.suggKey) return [T(c.suggKey, c.suggParams || {})];
  return (c.suggestions || []).map(TT);
}
function summaryOf(r) {
  const checks = r.checks || [];
  const fails = checks.filter((c) => c.status === "fail");
  const reads = checks.filter((c) => c.status === "read_error");
  const warns = checks.filter((c) => c.status === "warn");
  if (!fails.length && !reads.length) return T("summary.allPass") + (warns.length ? " " + T("summary.warns", { n: fmtNum(warns.length) }) : "");
  const parts = [];
  if (fails.length) parts.push(T("summary.fails", { n: fmtNum(fails.length) }));
  if (reads.length) parts.push(T("summary.reads", { n: fmtNum(reads.length) }));
  const list = [...fails, ...reads].slice(0, 3).map((c) => checkMsg(c).split(" — ")[0]).join(T("summary.listSep"));
  return T("summary.has", { parts: parts.join(T("summary.join")) }) + ": " + list;
}
function renderUnclear(broken) {
  lastReport = null; updateResultNav();
  $("#resultEmpty").classList.add("hidden");
  $("#result").classList.remove("hidden");
  $("#result").innerHTML = `<div class="verdict lv-notice">
    <div class="gauge" style="--score:0"><span>!</span></div>
    <div class="vtxt"><h2>${ic("alert")} ${T("report.unclearTitle")}</h2>
      <p>${T("report.unclearText", { n: fmtNum(broken) })}</p>
      <p>${T("report.unclearTip")}</p>
      <div class="actions" style="margin-top:14px"><button class="btn primary" data-page="scan">${T("report.retry")}</button></div>
    </div></div>`;
  showPage("result");
}

function saveReport() {
  if (!lastReport || lastReport._archiveId) return;
  const btn = $("#saveArchive");
  try {
    const rec = Archive.add(lastReport, { source: lastReport.source || source });
    lastReport._archiveId = rec.id;
    if (btn) { btn.disabled = true; btn.innerHTML = ic("check") + " <span>" + T("report.saved") + "</span>"; }
    updateArchiveCounts();
    toast(T("report.savedToast"));
  } catch (e) {
    console.warn(e);
    alert(T("alert.saveError"));
  }
}

function render(r, opts = {}) {
  const order = { fail: 0, read_error: 1, warn: 2, pass: 3 };
  const checks = [...r.checks].sort((a, b) => order[a.status] - order[b.status]);
  const f = r.fields || {};
  const nat = f.nationality + (I18N.lang === "ar" && f.nationality_ar ? " — " + f.nationality_ar : "");
  const rows = [
    ["field.surname", f.surname], ["field.given_names", f.given_names], ["field.passport_no", f.passport_no],
    ["field.nationality", nat], ["field.issuer", f.issuer],
    ["field.dob", f.dob], ["field.sex", I18N.sexText(f.sex)], ["field.expiry", f.expiry],
    ["field.personal_no", f.personal_no || "—"],
  ];
  const fixes = (r.ocr_fixes || []).length
    ? `<p class="sugg">${T("report.fixes", { n: fmtNum(r.ocr_fixes.length), list: r.ocr_fixes.slice(0, 6).map((x) => `<span dir="ltr">${esc(x.from)}→${esc(x.to)}</span>`).join(T("summary.listSep")) })}</p>` : "";
  const saved = !!r._archiveId;
  const archived = saved && r._archiveAt
    ? `<div class="archived-note">${ic("folder")} ${T("report.archived", { date: esc(fmtDate(r._archiveAt)) })}</div>` : "";

  lastReport = r;
  $("#resultEmpty").classList.add("hidden");
  const el = $("#result");
  el.classList.remove("hidden");
  el.innerHTML = `
  ${archived}
  <div class="verdict lv-${r.level}">
    <div class="gauge" style="--score:${r.risk_score}"><span>${fmtScore(r.risk_score)}</span></div>
    <div class="vtxt"><h2>${LEVEL_ICON[r.level] || ""} ${esc(T("level." + r.level))}</h2><p>${esc(summaryOf(r))}</p>
    <small>${T("report.score", { score: fmtScore(r.risk_score), pass: fmtNum(r.counts.pass), total: fmtNum(r.counts.total) })}</small></div>
  </div>
  ${scanImageHtml(r)}
  <div class="card"><h2>${T("report.mrz")}</h2>
    <div class="mrzview">${mrzHtml(r.lines, r.checks)}</div>
    <div class="legend"><span><i style="background:var(--bad)"></i>${T("report.fail")}</span><span><i style="background:var(--read)"></i>${T("report.read")}</span><span><i style="background:#c9a24a"></i>${T("report.warn")}</span></div>
    ${fixes}
  </div>
  <div class="card"><h2>${T("report.fields")}</h2><table class="kv">${rows.map(([k, v]) => `<tr><th>${T(k)}</th><td class="v">${esc(v)}</td></tr>`).join("")}</table></div>
  ${vizHtml(r)}
  <div class="card"><h2>${T("report.checks", { n: fmtNum(r.counts.total) })}</h2><ul class="checks">
    ${checks.map((c) => {
      const suggs = checkSuggs(c);
      return `<li><span class="ic ${c.status}">${ICON[c.status] || "?"}</span><div>${esc(checkMsg(c))}
      ${c.expected != null && c.status !== "pass" ? `<small>${T("report.expected")}: <b dir="ltr">${esc(c.expected)}</b> · ${T("report.found")}: <b dir="ltr">${esc(c.found)}</b></small>` : ""}
      ${suggs.length ? `<div class="sugg">${suggs.map(esc).join(" · ")}</div>` : ""}
      <small dir="ltr">${esc(c.id)}</small></div></li>`;
    }).join("")}
  </ul></div>
  <div class="actions">
    <button class="btn primary" id="saveArchive" ${saved ? "disabled" : ""}>${saved ? ic("check") + " <span>" + T("report.saved") + "</span>" : ic("save") + " <span>" + T("report.save") + "</span>"}</button>
    <button class="btn ghost" onclick="window.print()">${ic("printer")} <span>${T("report.pdf")}</span></button>
    <button class="btn ghost" id="dl">${ic("download")} <span>${T("report.json")}</span></button>
    <button class="btn ghost" data-page="scan">${ic("plus")} <span>${T("report.new")}</span></button>
  </div>
  <p class="disc">${T("report.disclaimer")}</p>`;
  $("#dl").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
    a.download = "ramz-report.json"; a.click();
  };
  const saveBtn = $("#saveArchive");
  if (saveBtn && !saved) saveBtn.onclick = saveReport;
  if (!opts.quiet) showPage("result");
}

// ---------- قراءة الصورة (ocr.js) ----------
function setStatus(msg, err) {
  const s = $("#ocrstatus");
  if (!s) return;
  s.classList.remove("hidden");
  s.classList.toggle("err", !!err);
  s.textContent = typeof msg === "number" ? T("status.progress", { p: fmtNum(Math.round(msg * 100)) }) : I18N.status(msg);
}
function loadImage(file) {
  return new Promise((ok, no) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => no(new Error(T("alert.badImage"))); img.src = URL.createObjectURL(file); });
}
async function handleFile(file) {
  if (!file || !/^image\//.test(file.type) || busy) return;
  try {
    const img = await loadImage(file);
    $("#preview").src = img.src;
    $("#imgbox").classList.remove("hidden");
    if (!document.getElementById("page-scan").classList.contains("active")) showPage("scan");
    setStatus(T("status.preparing"));
    const r = await MRZOCR.read(img, { onStatus: setStatus });
    if (!r) { setStatus(T("status.noMrz"), true); return; }
    $("#l1").value = r.line1; $("#l2").value = r.line2;
    lowConf = r.lowConf; source = "image"; currentImg = img; currentRead = r; vizCache = null;
    updateCount();
    $("#confhint").textContent = r.unclear ? T("status.unclearHint")
      : r.fallback ? T("status.fallbackHint")
      : lowConf.length ? T("status.lowHint", { n: fmtNum(lowConf.length) }) : "";
    setStatus(T("status.read"));
    await runCheck();
  } catch (err) { setStatus(err.message || T("alert.scanError", { msg: "" }), true); }
}
for (const id of ["#file", "#cam"]) $(id).addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; handleFile(f); });
const dz = $("#drop");
["dragenter", "dragover"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add("over"); }));
["dragleave", "drop"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove("over"); }));
dz.addEventListener("drop", (e) => handleFile(e.dataTransfer.files[0]));

// ---------- الأرشيف ----------
function updateArchiveCounts(list) {
  const n = (list || Archive.load()).length;
  $("#archCount").textContent = fmtNum(n);
  const t = $("#archiveCountText");
  if (t) t.textContent = n ? T("archive.count", { n: fmtNum(n) }) : "";
}
function archiveCard(r) {
  const f = r.fields || {};
  const name = [f.given_names, f.surname].filter(Boolean).join(" ") || T("archive.noname");
  const date = fmtDate(r.at);
  const bad = r.viz_bad || 0;
  return `<article class="acard">
    <div class="acard-top"><span class="pill lv-${r.level}">${ic(LEVEL_ICON_NAME[r.level] || "alert")} ${esc(T("level." + r.level))}</span><time>${esc(date)}</time></div>
    <h3>${esc(name)}</h3>
    <div class="acard-meta">
      <span>${T("archive.passport")} <b dir="ltr">${esc(f.passport_no || "—")}</b></span>
      <span>${T("archive.risk")} <b>${fmtScore(r.risk_score)}٪</b></span>
    </div>
    ${bad ? `<div class="acard-alert">${ic("x")} ${T("archive.vizAlert", { n: fmtNum(bad) })}</div>` : ""}
    <div class="acard-actions">
      <button class="btn small primary" data-open="${r.id}">${T("archive.open")}</button>
      <button class="btn small danger-ghost" data-del="${r.id}">${ic("trash")} <span>${T("archive.delete")}</span></button>
    </div>
  </article>`;
}
function renderArchive() {
  if (!window.Archive) return;
  const list = Archive.load();
  updateArchiveCounts(list);
  const q = ($("#archiveSearch").value || "").trim().toLowerCase();
  const filtered = !q ? list : list.filter((r) => {
    const f = r.fields || {};
    return [f.given_names, f.surname, f.passport_no, r.level_ar, T("level." + r.level)].filter(Boolean).join(" ").toLowerCase().includes(q);
  });
  const empty = $("#archiveEmpty"), box = $("#archiveList");
  if (!filtered.length) {
    empty.classList.remove("hidden");
    empty.querySelector("h2").textContent = list.length ? T("archive.noResultsTitle") : T("archive.emptyTitle");
    empty.querySelector("p").textContent = list.length ? T("archive.noResultsText") : T("archive.emptyText");
    box.innerHTML = "";
    return;
  }
  empty.classList.add("hidden");
  box.innerHTML = filtered.map(archiveCard).join("");
}
function openArchive(id) {
  const rec = Archive.get(id);
  if (!rec) return;
  render({
    level: rec.level, level_ar: rec.level_ar, risk_score: rec.risk_score,
    summary: rec.summary, counts: rec.counts, fields: rec.fields,
    lines: rec.lines, checks: rec.checks, viz: rec.viz,
    disclaimer: rec.disclaimer, ocr_fixes: [],
    source: rec.source || "text", _archiveId: rec.id, _archiveAt: rec.at,
  });
}
$("#archiveList").addEventListener("click", (e) => {
  const open = e.target.closest("[data-open]");
  if (open) { openArchive(open.dataset.open); return; }
  const del = e.target.closest("[data-del]");
  if (del) {
    if (!confirm(T("archive.confirmDelete"))) return;
    Archive.remove(del.dataset.del);
    renderArchive();
    toast(T("report.deletedToast"));
  }
});
$("#archiveSearch").addEventListener("input", renderArchive);
$("#clearArchive").addEventListener("click", () => {
  if (!Archive.count()) return;
  if (!confirm(T("archive.confirmClear"))) return;
  Archive.clear(); renderArchive(); toast(T("report.clearedToast"));
});
Archive.onChange((list) => updateArchiveCounts(list));

// ---------- توست صغير ----------
function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- أرقام الصفحة الرئيسية ----------
let statsLoaded = false;
async function loadStats() {
  if (statsLoaded) return;
  const box = $("#stats");
  if (!box) return;
  try {
    const s = await (await fetch("eval_results.json")).json();
    if (!s.by_type) { box.textContent = T("stats.empty"); return; }
    box.innerHTML = `
      <div class="statrow">
        <div class="stat"><b>${fmtNum(s.clean_samples)}</b><span>${T("stats.clean")}</span></div>
        <div class="stat"><b>${s.false_positive_rate}%</b><span>${T("stats.fp")}</span></div>
        <div class="stat"><b>${fmtNum(s.tamper_samples_per_type)}</b><span>${T("stats.samples")}</span></div>
      </div>
      <table class="clean">${s.by_type.map((x) => `<tr><th>${esc(tamperLabel(x.label))}<div class="bar"><i style="width:${Math.max(0, Math.min(100, x.flagged))}%"></i></div></th><td><b>${x.flagged}%</b></td></tr>`).join("")}</table>`;
    statsLoaded = true;
  } catch (e) { box.textContent = T("stats.error"); }
}

// ---------- تغيير اللغة ----------
document.addEventListener("ramz:lang", () => {
  I18N.apply();
  loadSamples();
  updateCount();
  if (lastReport) render(lastReport, { quiet: true });
  if ($("#page-archive").classList.contains("active")) renderArchive(); else updateArchiveCounts();
  statsLoaded = false;
  if ($("#page-home").classList.contains("active")) loadStats();
});

// ---------- البداية ----------
I18N.apply();
updateResultNav();
updateArchiveCounts();
const initial = location.hash.replace("#", "");
showPage(PAGES.includes(initial) && initial !== "result" ? initial : "home", { scroll: false });
