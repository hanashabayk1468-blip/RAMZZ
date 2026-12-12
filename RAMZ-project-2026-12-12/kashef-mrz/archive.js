"use strict";
/* أرشيف الفحوصات — محفوظ على جهازك بس (localStorage)، من غير أي صور.
   بنخزّن ملخص التقرير والفحوصات والبيانات المطبوعة، علشان تقدر تفتح أي فحص قديم. */
(function (G) {
  const KEY = "ramz.archive.v1";
  const MAX = 60;
  const listeners = new Set();

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (_) { return []; }
  }
  function notify() {
    const list = read();
    listeners.forEach((fn) => { try { fn(list); } catch (_) {} });
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); }
    catch (e) {
      // لو مساحة المتصفح اتملّت، نشيل النص الأقدم ونحاول تاني
      const half = list.slice(0, Math.max(5, Math.ceil(list.length / 2)));
      try { localStorage.setItem(KEY, JSON.stringify(half)); } catch (_) { throw e; }
    }
    notify();
  }

  const slimCheck = (c) => ({
    id: c.id, status: c.status, severity: c.severity, field: c.field,
    message: c.message, expected: c.expected != null ? c.expected : null,
    found: c.found != null ? c.found : null,
    msgKey: c.msgKey || null, msgParams: c.msgParams || null,
    suggKey: c.suggKey || null, suggParams: c.suggParams || null,
    positions: c.positions || null, suggestions: c.suggestions || null,
  });
  function slimViz(v) {
    if (!v) return null;
    return {
      skipped: v.skipped || [],
      comparisons: (v.comparisons || []).map((c) => ({
        field: c.field, label: c.label, mrz: c.mrz, printed: c.printed,
        status: c.status, effective_status: c.effective_status || c.status,
        confidence: c.confidence || 0, verified: !!c.verified, note: c.note || "", noteKey: c.noteKey || "",
      })),
      extras: (v.extras || []).map((x) => ({ field: x.field, text: x.text, conf: x.conf || 0, status: x.status })),
      conflicts: (v.conflicts || []).map((x) => ({ field: x.field, values: x.values, conf: x.conf || 0 })),
      findings: (v.findings || []).map((x) => ({ ...x })),
    };
  }
  function slim(r) {
    const viz = slimViz(r.viz);
    return {
      v: 1,
      level: r.level, level_ar: r.level_ar, risk_score: r.risk_score,
      summary: r.summary, counts: r.counts, fields: r.fields,
      lines: r.lines, disclaimer: r.disclaimer,
      checks: (r.checks || []).map(slimCheck),
      viz,
      viz_bad: viz ? viz.comparisons.filter((c) => c.effective_status === "mismatch").length : 0,
    };
  }

  function add(report, meta = {}) {
    const list = read();
    const rec = {
      id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      at: Date.now(),
      source: meta.source || report.source || "text",
      ...slim(report),
    };
    list.unshift(rec);
    write(list.slice(0, MAX));
    return rec;
  }
  function remove(id) { write(read().filter((r) => r.id !== id)); }
  function clear() { write([]); }
  function get(id) { return read().find((r) => r.id === id) || null; }
  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  G.Archive = { KEY, add, remove, clear, get, load: read, count: () => read().length, onChange };
})(window);
