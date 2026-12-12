"use strict";
/* RAMZ offline shell and install prompt. */
(() => {
  const stateEl = document.querySelector("#offline-status");
  const button = document.querySelector("#install-app");
  const I = window.RAMZ_I18N;
  let stateKey = "pwa.preparing";
  let stateKind = "";
  let prompt = null;

  function render() {
    if (!stateEl) return;
    stateEl.classList.add("visible");
    stateEl.classList.toggle("ready", stateKind === "ready");
    stateEl.classList.toggle("error", stateKind === "error");
    stateEl.textContent = I ? I.t(stateKey) : stateKey;
  }

  function set(key, kind) {
    stateKey = key;
    stateKind = kind || "";
    render();
  }

  window.RAMZ_PWA = { refresh: render };

  if (!("serviceWorker" in navigator)) {
    set("pwa.unsupported", "error");
    return;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    if (button) button.hidden = false;
  });

  if (button) {
    button.addEventListener("click", async () => {
      if (!prompt) return;
      const current = prompt;
      prompt = null;
      button.hidden = true;
      await current.prompt();
    });
  }

  window.addEventListener("appinstalled", () => {
    if (button) button.hidden = true;
  });

  set("pwa.preparing");
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    const ready = () => set("pwa.ready", "ready");
    const watch = (worker) => {
      if (!worker) return;
      const update = () => {
        if (worker.state === "activated") ready();
        if (worker.state === "redundant" && !reg.active) set("pwa.incomplete", "error");
      };
      worker.addEventListener("statechange", update);
      update();
    };
    if (reg.active && reg.active.state === "activated") ready();
    else watch(reg.installing || reg.waiting);
    reg.addEventListener("updatefound", () => watch(reg.installing));
  }).catch(() => set("pwa.failed", "error"));
})();
