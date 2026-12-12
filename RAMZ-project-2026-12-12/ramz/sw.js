"use strict";
/* RAMZ offline cache: app shell + OCR engine + all reading data. */
const prefix = "ramz-offline-" + new URL(self.registration.scope).pathname + "-";
const version = prefix + "20261212-1";
const url = (path) => new URL(path, self.registration.scope).href;

const shell = [
  "./", "index.html", "style.css", "i18n.js", "engine.js", "viz.js", "pagecheck.js", "ocr.js", "app.js", "pwa.js",
  "eval_results.json", "manifest.webmanifest", "icons/ramz.svg", "icons/ramz-192.png", "icons/ramz-512.png"
];
const reading = [
  "vendor/tesseract/tesseract.min.js",
  "vendor/tesseract/worker.min.js",
  "vendor/tesseract/tesseract-core-lstm.wasm.js",
  "tessdata/mrz.traineddata",
  ...["eng", "ara", "fra", "spa", "deu"].map((lang) => "tessdata/" + lang + ".traineddata.gz")
];
const assets = [...shell, ...reading];
const known = new Set(assets.map(url));
const fresh = new Set(shell.map(url));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(version).then(async (cache) => {
    await cache.addAll(assets.map((path) => new Request(url(path), { cache: "reload", redirect: "error" })));
    await self.skipWaiting();
  }));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function networkFirst(request, key) {
  const cache = await caches.open(version);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(key, response.clone());
      return response;
    }
    const cached = await cache.match(key);
    return cached || response;
  } catch (_) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw _;
  }
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const key = event.request.url;
  if (event.request.mode === "navigate" && [url("./"), url("index.html")].includes(key)) {
    event.respondWith(networkFirst(event.request, url("./")));
  } else if (known.has(key)) {
    if (fresh.has(key)) {
      event.respondWith(networkFirst(event.request, key));
    } else {
      event.respondWith(caches.open(version).then(async (cache) => (await cache.match(key)) || fetch(event.request)));
    }
  }
});
