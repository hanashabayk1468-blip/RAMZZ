RAMZ — Passport / MRZ inspection
================================
Export date: 2026-12-12
This package contains the full RAMZ web project (client-side only, no backend,
no build step, no database). Everything runs inside the browser and no image is
ever uploaded or stored.

حزمة مشروع RAMZ الكاملة — الواجهة والمنطق والمكتبات المحلية. المشروع كله يعمل
داخل المتصفح بدون سيرفر خلفي وبدون خطوة بناء، ولا تُرفع أي صورة إلى أي مكان.

Contents / المحتويات
--------------------
kashef-mrz/   Current application (Arabic/English UI, MRZ + printed-data
              comparison, report, archive, image overlays).
              - index.html, style.css, app.js, i18n.js, engine.js, ocr.js,
                viz.js, archive.js, favicon.svg, eval_results.json
              - tessdata/mrz.traineddata + license (MRZ OCR model)
              التطبيق الحالي بكل ملفاته وموديل قراءة الـ MRZ.

ramz/         Self-contained PWA variant (service worker, manifest, local
              Tesseract vendor files, multi-language tessdata) that can work
              offline after the first load.
              نسخة PWA مستقلة تعمل أوفلاين بعد أول تحميل.

_dev/         Dev test fixtures used while testing the visual comparison
              (passport-ok.png / passport-bad.png / test-viz.html).
              صور وملف اختبار للمقارنة البصرية.

work/         Older scratch copies (mod/orig) kept for reference only.
              نسخ تطوير قديمة للرجوع إليها فقط.

serve.ps1     Small static dev server (PowerShell). By default it serves the
              ramz/ folder on http://localhost:8787/

MANIFEST.sha256.txt   Every file with its size and SHA-256 checksum.

How to run / طريقة التشغيل
--------------------------
Option A (Windows, PowerShell):
    powershell -ExecutionPolicy Bypass -File serve.ps1
    then open http://localhost:8787/

Option B (serve the kashef-mrz folder with any static server), e.g.:
    python -m http.server 8765 --directory kashef-mrz
    then open http://127.0.0.1:8765/

Notes / ملاحظات
---------------
- Open the app through a local HTTP server, not file://, because the OCR
  workers and traineddata need proper HTTP access.
- The first OCR run may need internet to load Tesseract.js from the CDN
  (kashef-mrz). The ramz/ variant already includes vendor/ and works offline.
- Data stays on the device; the archive uses localStorage and stores no images.
