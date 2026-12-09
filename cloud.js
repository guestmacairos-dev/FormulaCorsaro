// Formula Corsaro: online saves when the game runs as a page on claude.ai. Anyone signed in to Claude (with access to
// save on the page) gets their careers, settings and profile kept online, so a private window or another computer
// picks up where they left off. Elsewhere (the Mac app, a plain website) this does nothing.
(() => {
  if (!window.claude || typeof window.claude.use !== "function") return;
  const CH = 180000; // characters per document (each document holds at most 256 KB)
  const C = GP.cloud = { on: false, status: "Connecting…", last: 0 };
  const stamp = () => { try { return +(localStorage.getItem("gp-cloud-at") || 0); } catch (e) { return 0; } };
  const setStamp = t => { try { localStorage.setItem("gp-cloud-at", String(t)); } catch (e) { } };
  async function gzip(str) { if (!window.CompressionStream) return { z: 0, s: str }; const b = await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); let bin = ""; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return { z: 1, s: btoa(bin) }; }
  async function gunzip(o) { if (!o.z) return o.s; const bin = atob(o.s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
  (async () => {
    const [db, user, dl] = await Promise.all([claude.use("db"), claude.use("user"), claude.use("downloads")]).catch(() => [null, null, null]);
    if (dl) C.download = async (name, json) => { try { await dl.save({ filename: name, data: json }); GP.toast("Save downloaded"); } catch (e) { GP.toast("Download cancelled"); } return true; };
    const id = user && await user.id().catch(() => null);
    if (!db || !id) { C.status = "Sign in to Claude to keep your saves online"; return; }
    const head = db.doc(`data/users/${id}/save`), part = k => db.doc(`data/users/${id}/save-${k}`);
    // 1) on arrival: if the online save is newer than this browser's, bring it in
    try {
      const h = await head.get();
      if (h.exists) { const H = h.data(); if (H.at > stamp() + 1000) {
        const parts = []; for (let k = 0; k < H.n; k++) { const p = await part(k).get(); parts.push(p.exists ? p.data().s : ""); }
        const json = await gunzip({ z: H.z, s: parts.join("") }), o = JSON.parse(json);
        GP.restoreData(o); setStamp(H.at); try { GP.setSettings(JSON.parse(localStorage.getItem("gp-settings") || "{}")); } catch (e) { }
        if (!GP.cur) GP.renderHome(); GP.toast("Loaded your online save");
      } }
      C.on = true; C.status = "Saves online";
    } catch (e) { C.status = "Couldn't reach online saves"; return; }
    // 2) whenever the game saves, upload (at most every 20 s, and only if something changed)
    let busy = false, lastJson = "";
    async function push() {
      if (busy || !C.on) return; busy = true;
      try {
        const o = GP.backupData(); delete o.data["gp-cloud-at"]; const json = JSON.stringify(o.data); if (json === lastJson) { busy = false; return; }
        const z = await gzip(JSON.stringify(o)), n = Math.ceil(z.s.length / CH) || 1, at = Date.now();
        for (let k = 0; k < n; k++) await part(k).set({ s: z.s.slice(k * CH, (k + 1) * CH) });
        await head.set({ at, n, z: z.z, size: z.s.length }); setStamp(at); lastJson = json; C.last = at; C.status = "Saved online";
      } catch (e) { C.status = e && e.code === "invalid_argument" ? "This page can't save online for you (ask for Contributor access)" : "Online save failed, will retry"; if (e && e.code === "invalid_argument") C.on = false; }
      busy = false;
    }
    setInterval(push, 20000); document.addEventListener("visibilitychange", () => { if (document.hidden) push(); });
    C.push = push;
  })();
})();
