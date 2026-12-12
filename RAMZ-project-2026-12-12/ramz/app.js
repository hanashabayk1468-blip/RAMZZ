"use strict";
/* RAMZ application shell. The detection/validation engine, OCR pipeline and
   printed-field comparison stay in engine.js, ocr.js and viz.js untouched. */
const $ = (s) => document.querySelector(s);
const I = window.RAMZ_I18N;
const T = (k, v) => I.t(k, v);

let lowConf = null;
let source = "text";
let lastReport = null;
let vizReadings = null;
let vizUncertain = false;
let vizForensics = null;
let imageJob = 0;
let pendingFile = null;
let readingImage = false;
let editorOpen = true;
let lastMode = "report";
let lastNoticeCount = 0;
let statusState = null;
let samplesData = [];
let statsData = null;
let statsLoading = false;
let prewarmed = false;

const LEVEL_ICON = { clean: "✓", notice: "!", suspicious: "!", high: "✕" };
const CHECK_ICON = { pass: "✓", fail: "✕", warn: "!", read_error: "?" };
const STATUS_CLASS = { pass: "pass", fail: "fail", warn: "warn", read_error: "read_error" };
const BASIC_CHECKS = ["FMT_DOCTYPE", "LG_ISSUER", "LG_NATIONALITY", "LG_DOB_VALID", "LG_EXP_VALID", "LG_SEX"];

const COUNTRY_EN = {
  EGY: "Egypt", SAU: "Saudi Arabia", ARE: "United Arab Emirates", JOR: "Jordan", KWT: "Kuwait",
  QAT: "Qatar", BHR: "Bahrain", OMN: "Oman", SDN: "Sudan", LBY: "Libya", TUN: "Tunisia",
  DZA: "Algeria", MAR: "Morocco", IRQ: "Iraq", SYR: "Syria", LBN: "Lebanon", PSE: "Palestine",
  YEM: "Yemen", TUR: "Türkiye", FRA: "France", GBR: "United Kingdom", USA: "United States",
  D: "Germany", DEU: "Germany", ITA: "Italy", ESP: "Spain", CAN: "Canada", CHN: "China",
  IND: "India", UTO: "Utopia (ICAO sample)", NLD: "Netherlands", BEL: "Belgium", CHE: "Switzerland",
  SWE: "Sweden", NOR: "Norway", DNK: "Denmark", POL: "Poland", RUS: "Russia", UKR: "Ukraine",
  PAK: "Pakistan", BGD: "Bangladesh", IDN: "Indonesia", MYS: "Malaysia", SGP: "Singapore",
  AUS: "Australia", NZL: "New Zealand", BRA: "Brazil", ARG: "Argentina", MEX: "Mexico",
  ZAF: "South Africa", NGA: "Nigeria", KEN: "Kenya", ETH: "Ethiopia", JPN: "Japan", KOR: "South Korea"
};
const COUNTRY_AR = {
  EGY: "مصر", SAU: "السعودية", ARE: "الإمارات", JOR: "الأردن", KWT: "الكويت", QAT: "قطر",
  BHR: "البحرين", OMN: "عُمان", SDN: "السودان", LBY: "ليبيا", TUN: "تونس", DZA: "الجزائر",
  MAR: "المغرب", IRQ: "العراق", SYR: "سوريا", LBN: "لبنان", PSE: "فلسطين", YEM: "اليمن",
  TUR: "تركيا", FRA: "فرنسا", GBR: "بريطانيا", USA: "أمريكا", D: "ألمانيا", DEU: "ألمانيا",
  ITA: "إيطاليا", ESP: "إسبانيا", CAN: "كندا", CHN: "الصين", IND: "الهند",
  UTO: "دولة عينة ICAO (Utopia)"
};

// Reverse maps so printed nationality / issuing-country names (not only the
// 3-letter code) are recognised on the data page.
window.KASHEF_COUNTRY_LOOKUP = (() => {
  const en = {}, ar = {};
  const flat = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/\s+/g, " ").trim();
  for (const [code, name] of Object.entries(COUNTRY_EN)) en[flat(name)] = code;
  for (const [code, name] of Object.entries(COUNTRY_AR)) ar[flat(name)] = code;
  return { en, ar };
})();

// ---------- language ----------
function setLanguage(lang, opts = {}) {
  I.setLang(lang);
  I.apply(document);
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  updateEditorToggle();
  renderSamples();
  if (statsData) renderStats(statsData);
  if (lastReport && !$("#result").classList.contains("hidden")) render(lastReport, { scroll: false });
  else if (lastMode === "notice" && !$("#result").classList.contains("hidden")) showImageBroken(lastNoticeCount, { scroll: false });
  if (statusState && statusState.key) renderStatus();
  if (window.RAMZ_PWA) window.RAMZ_PWA.refresh();
  if (!opts.initial) {
    const y = window.scrollY;
    requestAnimationFrame(() => window.scrollTo(0, y));
  }
}

// ---------- tabs ----------
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => activateTab(t.dataset.tab)));

function activateTab(name) {
  document.querySelectorAll(".tab").forEach((x) => {
    const on = x.dataset.tab === name;
    x.classList.toggle("active", on);
    x.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + name));
  const about = name === "about";
  $("#editor").classList.toggle("hidden", about);
  $("#editor").classList.toggle("on-manual", name === "text");
  $("#result").classList.toggle("hidden", about || (!lastReport && lastMode !== "notice"));
  if (name === "text") openEditor();
  if (name === "about") loadStats();
  if (name === "image" && !prewarmed) {
    prewarmed = true;
    if (window.MRZOCR) MRZOCR.getWorker("mrz").catch(() => {});
  }
}

// ---------- editor visibility ----------
function updateEditorToggle() {
  const btn = $("#editor-toggle");
  if (btn) btn.textContent = T(editorOpen ? "editor.collapse" : "editor.expand");
}
function setEditor(open) {
  editorOpen = open;
  $("#editor").classList.toggle("collapsed", !open);
  updateEditorToggle();
}
function openEditor() { setEditor(true); }
$("#editor-toggle").addEventListener("click", () => setEditor(!editorOpen));

// ---------- inputs ----------
function updateCount() {
  [["#l1", "#c1"], ["#l2", "#c2"]].forEach(([i, c]) => {
    const n = $(i).value.replace(/\s/g, "").length;
    $(c).textContent = n + "/44";
    $(c).className = "count " + (n === 44 ? "ok" : n ? "bad" : "");
  });
}

["#l1", "#l2"].forEach((id) => $(id).addEventListener("input", (e) => {
  const el = e.target;
  const pos = el.selectionStart;
  el.value = el.value.toUpperCase();
  try { el.setSelectionRange(pos, pos); } catch (_) {}
  imageJob++;
  pendingFile = null;
  vizReadings = null;
  source = "text";
  lowConf = null;
  lastReport = null;
  lastMode = "report";
  $("#confhint").textContent = "";
  $("#result").classList.add("hidden");
  $("#result").replaceChildren();
  updateCount();
}));

updateCount();

// ---------- samples ----------
const SAMPLE_LABELS = {
  "عينة ICAO الرسمية (Doc 9303)": "sample.icao",
  "جواز وهمي سليم": "sample.valid",
  "تغيير حرف في الاسم": "tamper.name_char",
  "تغيير رقم في تاريخ الميلاد": "tamper.dob_digit",
  "تغيير رقم في تاريخ الانتهاء (تمديد الصلاحية)": "tamper.expiry_digit",
  "تغيير رقم في رقم الجواز": "tamper.passport_digit",
  "تغيير الجنسية": "tamper.nationality",
  "تغيير رقم تحقق فقط": "tamper.check_digit_only",
  "تغيير تاريخ الميلاد مع إعادة حساب أرقام التحقق (تزوير محترف)": "tamper.recompute"
};

function sampleLabel(s, index) {
  if (index === 0) return T("sample.icao");
  if (index === 1) return T("sample.valid");
  let raw = String(s.label || "");
  let key = SAMPLE_LABELS[raw];
  if (!key && raw.startsWith("متلاعب فيه: ")) {
    key = SAMPLE_LABELS[raw.slice("متلاعب فيه: ".length)];
    if (key) return T("sample.tampered", { type: T(key) });
  }
  if (key) return T(key);
  return raw;
}

function sampleKind(index, label) {
  if (index === 0) return "icao";
  if (index === 1) return "valid";
  return "tamper";
}

function renderSamples() {
  const box = $("#samples");
  if (!box || !samplesData.length) return;
  box.innerHTML = "";
  samplesData.forEach((s, index) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.kind = sampleKind(index, s.label);
    b.textContent = sampleLabel(s, index);
    b.onclick = () => {
      $("#l1").value = s.line1;
      $("#l2").value = s.line2;
      imageJob++;
      pendingFile = null;
      vizReadings = null;
      source = "text";
      lowConf = null;
      $("#confhint").textContent = "";
      updateCount();
      openEditor();
      runCheck();
    };
    box.appendChild(b);
  });
  const more = document.createElement("button");
  more.type = "button";
  more.className = "new-samples";
  more.textContent = T("manual.newSamples");
  more.onclick = loadSamples;
  box.appendChild(more);
}

function loadSamples() {
  try {
    samplesData = MRZEngine.samples();
    renderSamples();
  } catch (_) {
    $("#samples").textContent = T("manual.loadError");
  }
}
loadSamples();

// ---------- status ----------
function renderStatus() {
  const s = $("#ocrstatus");
  if (!statusState) return;
  s.classList.remove("hidden", "err", "ok");
  if (statusState.kind) s.classList.add(statusState.kind);
  s.textContent = statusState.text != null ? statusState.text : T(statusState.key, statusState.vars);
}
function setStatusKey(key, vars, kind) {
  statusState = { key, vars: vars || {}, kind: kind || "" };
  renderStatus();
}
function setStatusRaw(text, kind) {
  statusState = { text, kind: kind || "" };
  renderStatus();
}
function handleOcrStatus(msg) {
  if (I.getLang() === "ar") return setStatusRaw(msg);
  if (/بدوّر على مكان/.test(msg)) return setStatusKey("status.locating");
  if (/بجرب طريقة/.test(msg)) return setStatusKey("status.alt");
  const n = msg.match(/قراية\s+(\d+)/);
  if (n) return setStatusKey("status.readingN", { n: n[1] });
  if (/بقرا الحروف/.test(msg)) return setStatusKey("status.reading");
  if (/تحميل مكتبة القراءة/.test(msg)) return setStatusKey("status.modelError", {}, "err");
  return setStatusKey("status.reading");
}

// ---------- run inspection ----------
$("#go").addEventListener("click", runCheck);

async function runCheck() {
  const line1 = $("#l1").value;
  const line2 = $("#l2").value;
  if (!line1.trim() && !line2.trim()) {
    alert(T("editor.emptyAlert"));
    return;
  }
  const btn = $("#go");
  btn.disabled = true;
  btn.textContent = T("editor.checking");
  try {
    const report = MRZEngine.check(line1, line2, source, lowConf);
    if (source === "image" && vizReadings !== null) {
      const page = RAMZPage.analyze(vizReadings, report.fields, {
        uncertain: vizUncertain || !!lowConf?.length || !!report.ocr_fixes.length ||
          report.checks.some((c) => c.id.startsWith("CD_") && c.status !== "pass"),
        forensics: vizForensics
      });
      report.viz_page = page;
      report.viz_comparison = page.rows;
      report.viz_forensics = page.forensics;
    }
    if (source === "image") {
      $("#l1").value = report.lines[0];
      $("#l2").value = report.lines[1];
      updateCount();
    }
    const broken = report.checks.filter((c) => BASIC_CHECKS.includes(c.id) && c.status === "fail").length;
    if (source === "image" && broken >= 2) {
      lastReport = null;
      lastMode = "notice";
      lastNoticeCount = broken;
      lowConf = [];
      source = "text";
      showImageBroken(broken);
      return;
    }
    lastReport = report;
    lastMode = "report";
    render(report);
  } catch (e) {
    lastReport = null;
    $("#result").classList.remove("hidden");
    $("#result").innerHTML = `<div class="result-error">${esc(T("result.error", { msg: e && e.message ? e.message : "Error" }))}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = T("editor.check");
  }
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- report rendering ----------
function mrzHtml(lines, checks) {
  const mark = [Array(44).fill(""), Array(44).fill("")];
  const rank = { "": 0, warn: 1, read: 2, fail: 3 };
  checks.forEach((c) => {
    const cls = c.status === "fail" ? "fail" : c.status === "read_error" ? "read" : c.status === "warn" ? "warn" : "";
    if (!cls) return;
    const pos = c.id === "CD_COMPOSITE" ? [[2, 43, 44]] : c.positions;
    (pos || []).forEach(([ln, a, b]) => {
      for (let i = a; i < b && i < 44; i++) if (rank[cls] > rank[mark[ln - 1][i]]) mark[ln - 1][i] = cls;
    });
  });
  return lines.map((l, k) => [...l].map((ch, i) => mark[k][i] ? `<span class="${mark[k][i]}">${esc(ch)}</span>` : esc(ch)).join("")).join("\n");
}

function countryName(code) {
  if (I.getLang() === "ar") return COUNTRY_AR[code] || code;
  return COUNTRY_EN[code] || code;
}

function sexKey(r) {
  const ch = (r.lines && r.lines[1] || "")[20];
  return ch === "M" ? "fields.sexM" : ch === "F" ? "fields.sexF" : "fields.sexX";
}

function fieldLabel(key) {
  const map = {
    passport_no: "fields.passportNo",
    surname: "fields.surname",
    given_names: "fields.givenNames",
    full_name: "fields.fullName",
    nationality: "fields.nationality",
    issuer: "fields.issuer",
    sex: "fields.sex",
    personal_no: "fields.personalNo",
    dob: "fields.dob",
    expiry: "fields.expiry"
  };
  return T(map[key] || key);
}

function renderPage(r) {
  const page = r.viz_page;
  if (!page || !page.available) return "";
  const rows = page.rows || [];
  const statusKey = { match: "viz.match", different: "viz.different", review: "viz.review", unread: "viz.unread" };
  const diff = page.differences || 0;
  const rev = page.reviews || 0;
  const summary = diff
    ? T("page.diffSummary", { n: diff })
    : rev
      ? T("page.reviewSummary", { n: rev })
      : rows.length
        ? T("page.matchSummary")
        : T("page.noFields");
  const rowsHtml = rows.length
    ? `<div class="table-wrap" style="margin-top:12px"><table>
        <thead><tr><th>${esc(T("result.field"))}</th><th>${esc(T("result.printed"))}</th><th>${esc(T("result.mrz"))}</th><th>${esc(T("result.comparison"))}</th></tr></thead>
        <tbody>${rows.map((x) => `<tr class="row-${x.status}">
          <th>${esc(fieldLabel(x.key))}${x.derivedFromFullName ? `<span class="from-full">${esc(T("viz.fromFullName"))}</span>` : ""}</th>
          <td>${esc(x.viz || "—")}</td>
          <td class="mono">${esc(x.mrz || "—")}</td>
          <td><span class="viz-status viz-${x.status}">${esc(T(statusKey[x.status] || "viz.unread"))}</span></td>
        </tr>`).join("")}</tbody>
      </table></div>`
    : "";
  const checksHtml = page.checks.length
    ? `<ul class="page-checks">${page.checks.map((c) => {
        const vars = { value: c.value ?? "" };
        const specific = "page.check." + c.id + "." + c.status;
        const msg = T(specific, vars);
        return `<li class="pc pc-${c.status}">
        <span class="pc-ic">${CHECK_ICON[c.status] || "·"}</span>
        <span>${esc(msg === specific ? T("page.check." + c.id, vars) : msg)}</span>
      </li>`;
      }).join("")}</ul>`
    : "";
  const fore = page.forensics;
  let foreHtml = "";
  if (fore) {
    if (fore.suspicious) {
      foreHtml = `<div class="fore fore-warn">
        <h3>${esc(T("page.foreTitle"))}</h3>
        <p>${esc(T("page.foreWarn", { n: fore.flagged, pct: fore.fraction }))}</p>
        ${fore.thumb ? `<img class="fore-thumb" src="${fore.thumb}" alt="${esc(T("page.foreAlt"))}">` : ""}
        <p class="fore-note">${esc(T("page.foreNote"))}</p>
      </div>`;
    } else {
      foreHtml = `<div class="fore fore-clean">
        <h3>${esc(T("page.foreTitle"))}</h3>
        <p>${esc(T("page.foreClean"))}</p>
        <p class="fore-note">${esc(T("page.foreNote"))}</p>
      </div>`;
    }
  }
  return `<div class="result-card page-card">
    <div class="page-head">
      <div class="page-head-copy">
        <h2>${esc(T("result.pageTitle"))}</h2>
        <p class="section-sub">${esc(T("result.pageNote"))}</p>
      </div>
      <div class="page-verdict lv-${page.level}">
        <b>${esc(T("level." + page.level))}</b>
        <span>${page.score}/100</span>
      </div>
    </div>
    <p class="page-summary ps-${page.level}">${esc(summary)}</p>
    ${rowsHtml}
    ${checksHtml}
    ${foreHtml}
  </div>`;
}

function fieldsHtml(r) {
  const f = r.fields;
  const nat = `${f.nationality}${countryName(f.nationality) && countryName(f.nationality) !== f.nationality ? " — " + countryName(f.nationality) : ""}`;
  const iss = `${f.issuer}${countryName(f.issuer) && countryName(f.issuer) !== f.issuer ? " — " + countryName(f.issuer) : ""}`;
  const items = [
    ["fields.surname", f.surname, ""],
    ["fields.givenNames", f.given_names || T("fields.none"), ""],
    ["fields.passportNo", f.passport_no, "mono"],
    ["fields.nationality", nat, ""],
    ["fields.issuer", iss, ""],
    ["fields.dob", f.dob, "mono"],
    ["fields.sex", T(sexKey(r)), ""],
    ["fields.expiry", f.expiry, "mono"],
    ["fields.personalNo", f.personal_no || T("fields.none"), "mono"]
  ];
  return `<dl class="fields-grid">${items.map(([k, v, cls]) => `<div class="field"><dt>${esc(T(k))}</dt><dd class="${cls}">${esc(v)}</dd></div>`).join("")}</dl>`;
}

function cdLabel(id) {
  const map = { CD_PASSPORT: "check.passportLabel", CD_DOB: "check.dobLabel", CD_EXPIRY: "check.expiryLabel", CD_PERSONAL: "check.personalLabel" };
  return T(map[id] || "check.passportLabel");
}

function enCheckMessage(c, r) {
  const id = c.id;
  if (id === "FMT_LEN_1" || id === "FMT_LEN_2") {
    const line = id.slice(-1);
    return c.status === "pass" ? T("check.fmtLenPass", { line }) : T("check.fmtLenFail", { line });
  }
  if (id === "FMT_CHARS_1" || id === "FMT_CHARS_2") {
    const line = id.slice(-1);
    return c.status === "pass" ? T("check.fmtCharsPass", { line }) : T("check.fmtCharsFail", { line });
  }
  if (id === "FMT_DOCTYPE") return T(c.status === "pass" ? "check.docTypePass" : "check.docTypeFail");
  if (id === "CD_COMPOSITE") return T(c.status === "pass" ? "check.compositePass" : "check.compositeFail");
  if (id.startsWith("CD_")) return T(c.status === "pass" ? "check.cdPass" : "check.cdFail", { label: cdLabel(id) });
  if (id === "LG_DOB_FUTURE") return T("check.dobFuture");
  if (id === "LG_DOB_VALID") return T(c.status === "pass" ? "check.dobValidPass" : "check.dobValidFail");
  if (id === "LG_EXP_VALID") return T(c.status === "pass" ? "check.expValidPass" : "check.expValidFail");
  if (id === "LG_EXP_AFTER_DOB") return T(c.status === "pass" ? "check.expAfterDobPass" : "check.expAfterDobFail");
  if (id === "LG_EXPIRED") return T(c.status === "pass" ? "check.notExpired" : "check.expired");
  if (id === "LG_EXP_TOO_FAR") return T("check.expTooFar");
  if (id === "LG_AGE") {
    let age = c.found;
    if (age == null && r && r.fields && /^\d{4}-\d{2}-\d{2}$/.test(r.fields.dob || "")) {
      const days = Math.round((Date.now() - Date.parse(r.fields.dob + "T00:00:00Z")) / 86400000);
      age = Math.floor(Math.round(days) / 365);
    }
    return T(c.status === "pass" ? "check.agePass" : "check.ageFail", { age: age ?? "" });
  }
  if (id === "LG_SEX") return T(c.status === "pass" ? "check.sexPass" : "check.sexFail");
  if (id === "LG_ISSUER") return T(c.status === "pass" ? "check.issuerPass" : "check.issuerFail", { code: c.found ?? "" });
  if (id === "LG_NATIONALITY") return T(c.status === "pass" ? "check.nationalityPass" : "check.nationalityFail", { code: c.found ?? "" });
  if (id === "LG_ISSUER_NAT") return T("check.issuerNat");
  if (id === "LG_NAME") {
    if (c.status === "pass") return T("check.namePass");
    if (c.found === "—" || /فاضي/.test(c.message)) return T("check.nameEmpty");
    if (/فراغ/.test(c.message)) return T("check.nameGap");
    return T("check.nameChars");
  }
  if (id === "CT_PASSPORT_FMT") {
    const country = r && r.fields ? r.fields.issuer : "";
    const note = country === "EGY" ? T("rule.EGY") : "";
    return T(c.status === "pass" ? "check.passportFmtPass" : "check.passportFmtFail", { country: country || "—", note });
  }
  return T("check.unknown");
}

function checkPresentation(c, r) {
  let message, note = "", suggestions = [];
  if (I.getLang() === "ar") {
    message = String(c.message || "").replace(/\s*—\s*غالباً خطأ في قراءة الصورة.*$/u, "");
    note = c.status === "read_error" ? T("check.readNote") : "";
    suggestions = (c.suggestions || []).slice(0, 3);
  } else {
    message = enCheckMessage(c, r);
    note = c.status === "read_error" ? T("check.readNote") : "";
    suggestions = (c.repair || []).slice(0, 3).map(([ln, pos, alt]) => T("check.suggestChar", { line: ln, pos: pos + 1, alt }));
  }
  return { message, note, suggestions };
}

function summaryText(r) {
  if (I.getLang() === "ar") return r.summary;
  const fails = r.checks.filter((c) => c.status === "fail");
  const reads = r.checks.filter((c) => c.status === "read_error");
  const warns = r.checks.filter((c) => c.status === "warn");
  if (!fails.length && !reads.length) {
    const warnText = !warns.length ? "" : warns.length === 1 ? T("summary.warnOne") : T("summary.warns", { n: warns.length });
    return T("summary.allPass") + warnText;
  }
  const parts = [];
  if (fails.length) parts.push(fails.length === 1 ? T("summary.failedOne") : T("summary.failed", { n: fails.length }));
  if (reads.length) parts.push(reads.length === 1 ? T("summary.readOne") : T("summary.reads", { n: reads.length }));
  const top = [...fails, ...reads].slice(0, 3).map((c) => checkPresentation(c, r).message.replace(/\.$/, ""));
  return parts.join(T("summary.and")) + T("summary.colon") + top.join(", ");
}

function render(r, opts = {}) {
  lastMode = "report";
  const order = { fail: 0, read_error: 1, warn: 2, pass: 3 };
  const checks = [...r.checks].sort((a, b) => order[a.status] - order[b.status]);
  const fixes = r.ocr_fixes && r.ocr_fixes.length
    ? `<p class="fixes">${esc(T("result.fixes", { n: r.ocr_fixes.length, list: "" }))} ${r.ocr_fixes.slice(0, 8).map((x) => `<span dir="ltr">${esc(x.from)}→${esc(x.to)}</span>`).join(I.getLang() === "ar" ? "، " : ", ")}</p>`
    : "";
  const page = r.viz_page;
  const pageMeta = !page ? "" : page.differences
    ? T("page.metaDiff", { n: page.differences })
    : page.rows && page.rows.length
      ? T("page.metaMatch")
      : T("page.metaUnread");
  const pageBanner = page && (page.level === "suspicious" || page.level === "high")
    ? (() => {
        const bits = [];
        if (page.differences) bits.push(T("page.bannerDiff", { n: page.differences }));
        if (page.forensics && page.forensics.suspicious) bits.push(T("page.bannerFore"));
        return `<div class="page-banner b-${page.level}">
          <span class="pb-ic" aria-hidden="true">⚠</span>
          <div><b>${esc(T("page.bannerTitle"))}</b><p>${esc(bits.join(" "))}</p></div>
        </div>`;
      })()
    : "";
  const el = $("#result");
  el.classList.remove("hidden");
  el.innerHTML = `
    <div class="verdict lv-${r.level}">
      <div class="gauge" style="--score:${r.risk_score}" aria-label="${esc(String(r.risk_score))} / 100">
        <div class="gauge-inner"><span>${r.risk_score}</span><small>${esc(T("result.score"))}</small></div>
      </div>
      <div class="verdict-copy">
        <h2>${LEVEL_ICON[r.level] || ""} ${esc(T("level." + r.level))}</h2>
        <p>${esc(summaryText(r))}</p>
        <span class="verdict-meta">${esc(T("result.passed", { pass: r.counts.pass, total: r.counts.total }))}</span>
        ${pageMeta ? `<span class="verdict-meta page-meta ps-${page.level}">${esc(pageMeta)}</span>` : ""}
      </div>
    </div>

    ${pageBanner}

    <div class="result-card">
      <h2>${esc(T("result.mrzTitle"))}</h2>
      <div class="mrzview">${mrzHtml(r.lines, r.checks)}</div>
      <div class="legend">
        <span><i class="l-fail"></i>${esc(T("result.legendFail"))}</span>
        <span><i class="l-read"></i>${esc(T("result.legendRead"))}</span>
        <span><i class="l-warn"></i>${esc(T("result.legendWarn"))}</span>
      </div>
      ${fixes}
    </div>

    <div class="result-card">
      <h2>${esc(T("result.fieldsTitle"))}</h2>
      ${fieldsHtml(r)}
    </div>

    ${renderPage(r)}

    <div class="result-card">
      <h2>${esc(T("result.checksTitle", { n: r.counts.total }))}</h2>
      <ul class="checks">
        ${checks.map((c) => {
          const p = checkPresentation(c, r);
          const show = c.expected != null && c.status !== "pass";
          return `<li class="check-item">
            <span class="check-ic ic-${STATUS_CLASS[c.status] || "pass"}">${CHECK_ICON[c.status] || ""}</span>
            <div class="check-body">
              <div class="check-msg">${esc(p.message)}</div>
              ${show ? `<div class="check-meta"><span>${esc(T("result.expected"))}: <b>${esc(c.expected)}</b></span><span>${esc(T("result.found"))}: <b>${esc(c.found ?? "—")}</b></span></div>` : ""}
              ${p.note ? `<div class="check-note">${esc(p.note)}</div>` : ""}
              ${p.suggestions.length ? `<div class="sugg">${esc(T("result.suggestion"))}: ${p.suggestions.map(esc).join(" · ")}</div>` : ""}
              <span class="check-id">${esc(c.id)}</span>
            </div>
          </li>`;
        }).join("")}
      </ul>
    </div>

    <div class="actions">
      <button class="btn btn-soft" type="button" id="print-report">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><rect x="7" y="14" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
        <span>${esc(T("result.print"))}</span>
      </button>
      <button class="btn btn-quiet" type="button" id="dl-report">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M4 17v2a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>${esc(T("result.json"))}</span>
      </button>
    </div>
    <p class="disc">${esc(T("result.disclaimer"))}</p>`;
  $("#print-report").addEventListener("click", () => window.print());
  $("#dl-report").addEventListener("click", () => downloadReport(r));
  if (opts.scroll !== false) {
    requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
}

function showImageBroken(n, opts = {}) {
  lastMode = "notice";
  lastNoticeCount = n;
  const el = $("#result");
  el.classList.remove("hidden");
  el.innerHTML = `<div class="notice-panel">
    <h2>${esc(T("result.imageBrokenTitle"))}</h2>
    <p>${esc(T("result.imageBrokenBody", { n }))}</p>
    <p>${esc(T("result.imageBrokenTip"))}</p>
  </div>`;
  if (opts.scroll !== false) requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
}

function localizedExport(r) {
  const checks = [...r.checks].sort((a, b) => a.id.localeCompare(b.id)).map((c) => {
    const p = checkPresentation(c, r);
    return { id: c.id, status: c.status, severity: c.severity, message: p.message, expected: c.expected, found: c.found };
  });
  return {
    app: "RAMZ",
    version: "1.0.0",
    generated_at: new Date().toISOString(),
    language: I.getLang(),
    level: r.level,
    level_label: T("level." + r.level),
    risk_score: r.risk_score,
    summary: summaryText(r),
    mrz: { line1: r.lines[0], line2: r.lines[1] },
    fields: r.fields,
    checks,
    viz_comparison: r.viz_comparison || null,
    data_page: r.viz_page ? {
      level: r.viz_page.level,
      level_label: T("level." + r.viz_page.level),
      risk_score: r.viz_page.score,
      differences: r.viz_page.differences,
      reviews: r.viz_page.reviews,
      rows: r.viz_page.rows,
      checks: r.viz_page.checks.map((c) => {
        const vars = { value: c.value ?? "" };
        const specific = "page.check." + c.id + "." + c.status;
        const msg = T(specific, vars);
        return { id: c.id, status: c.status, message: msg === specific ? T("page.check." + c.id, vars) : msg };
      }),
      forensics: r.viz_page.forensics ? {
        suspicious: r.viz_page.forensics.suspicious,
        strength: r.viz_page.forensics.strength,
        flagged_blocks: r.viz_page.forensics.flagged,
        flagged_percent: r.viz_page.forensics.fraction
      } : null
    } : null,
    counts: r.counts,
    disclaimer: T("result.disclaimer")
  };
}

function downloadReport(r) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(localizedExport(r), null, 2)], { type: "application/json" }));
  a.download = "ramz-report.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- image reading ----------
function loadImage(file) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error("RAMZ_IMAGE_LOAD"));
    img.src = URL.createObjectURL(file);
  });
}

async function handleFile(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) {
    setStatusKey("status.notImage", {}, "err");
    return;
  }
  const job = ++imageJob;
  vizReadings = null;
  vizForensics = null;
  lastReport = null;
  lastMode = "report";
  $("#result").classList.add("hidden");
  $("#result").replaceChildren();
  if (readingImage) { pendingFile = file; return; }
  readingImage = true;
  try {
    const img = await loadImage(file);
    if (job !== imageJob) { URL.revokeObjectURL(img.src); return; }
    const old = $("#preview").getAttribute("src");
    if (old && old.startsWith("blob:")) URL.revokeObjectURL(old);
    $("#preview").src = img.src;
    $("#imgbox").classList.remove("hidden");
    setStatusKey("status.preparing");
    const r = await MRZOCR.read(img, { onStatus: handleOcrStatus });
    if (job !== imageJob) return;
    if (!r) {
      setStatusKey("status.noMrz", {}, "err");
      return;
    }
    setStatusKey("status.viz");
    const readings = await MRZOCR.readVIZ(img, r.vizBand, $("#viz-language").value).catch(() => ({}));
    if (job !== imageJob) return;
    vizReadings = readings;
    vizUncertain = r.unclear || r.fallback;
    vizForensics = await RAMZPage.forensics(img, r.vizBand).catch(() => null);
    if (job !== imageJob) return;
    $("#l1").value = r.line1;
    $("#l2").value = r.line2;
    lowConf = r.lowConf;
    source = "image";
    updateCount();
    openEditor();
    $("#confhint").textContent = r.unclear
      ? T("status.reviewHint")
      : r.fallback
        ? T("status.fallbackHint")
        : lowConf.length
          ? T("status.lowConfHint", { n: lowConf.length })
          : "";
    setStatusKey("status.done", {}, "ok");
    runCheck();
  } catch (err) {
    if (job !== imageJob) return;
    const msg = String(err && err.message || "");
    if (msg === "RAMZ_IMAGE_LOAD") setStatusKey("status.loadError", {}, "err");
    else if (/تحميل مكتبة القراءة|Failed to fetch|worker|WASM|NetworkError/i.test(msg)) setStatusKey("status.modelError", {}, "err");
    else setStatusKey("status.imageError", {}, "err");
  } finally {
    readingImage = false;
    const next = pendingFile;
    pendingFile = null;
    if (next) handleFile(next);
  }
}

for (const id of ["#file", "#cam"]) {
  $(id).addEventListener("change", (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    handleFile(f);
  });
}

const dz = $("#drop");
["dragenter", "dragover"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add("over"); }));
["dragleave", "drop"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove("over"); }));
dz.addEventListener("drop", (e) => handleFile(e.dataTransfer.files[0]));

// ---------- accuracy stats ----------
async function loadStats() {
  if (statsData) { renderStats(statsData); return; }
  if (statsLoading) return;
  statsLoading = true;
  $("#stats").textContent = T("about.loading");
  try {
    const res = await fetch("eval_results.json");
    const s = await res.json();
    if (!s.by_type) throw new Error("bad data");
    statsData = s;
    renderStats(s);
  } catch (_) {
    $("#stats").textContent = T("about.statsError");
  } finally {
    statsLoading = false;
  }
}

function pct(n) {
  const v = Number(n);
  return (Number.isFinite(v) ? String(Math.round(v * 10) / 10) : "0") + "%";
}

function renderStats(s) {
  const box = $("#stats");
  if (!box) return;
  const sampleCount = Number(s.tamper_samples_per_type || 0).toLocaleString("en-US");
  box.innerHTML = `
    <div class="stats-head"><span>${esc(T("about.falsePositive"))}</span><b>${esc(pct(s.false_positive_rate))}</b></div>
    <table class="stat-table">
      <thead><tr><th>${esc(T("about.tamperType"))}</th><th>${esc(T("about.detected"))}</th></tr></thead>
      <tbody>
        ${(s.by_type || []).map((t) => {
          const key = "tamper." + t.type;
          const label = I.DICT[I.getLang()] && I.DICT[I.getLang()][key] ? T(key) : t.label;
          const flagged = Number(t.flagged) || 0;
          return `<tr class="${flagged ? "" : "is-zero"}">
            <td>${esc(label)}<div class="bar"><i style="width:${Math.max(0, Math.min(100, flagged))}%"></i></div></td>
            <td><span class="stat-pct">${esc(pct(flagged))}</span></td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
    <p class="stat-note">${esc(T("about.sampleCount", { n: sampleCount }))}</p>`;
}

// ---------- language switching ----------
document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => setLanguage(b.dataset.lang)));

// ---------- boot ----------
setLanguage(I.getLang(), { initial: true });
