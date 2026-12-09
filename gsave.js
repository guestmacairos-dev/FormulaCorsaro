// Formula Corsaro: "Sign in with Google" saves for the website version (GitHub Pages or any normal web host).
// Uses Firebase (Google's free login + database). It only switches on when firebase-config.js holds your project's
// config, and never inside the Mac app or on claude.ai (those have their own saving). Each player's careers,
// settings and profile are stored under their own Google account, so a private window, another computer or a
// cleared browser picks up where they left off after signing in again.
(() => {
  if (window.claude || (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp)) return;
  const CFG = window.GP_FIREBASE;
  if (!CFG || !CFG.apiKey || !CFG.projectId) return;
  const V = "10.12.2", CH = 700000; // characters per database document (Firestore allows 1 MB each)
  const C = GP.cloud = { on: false, status: "Loading sign-in…", last: 0, google: true, user: null };
  const stamp = () => { try { return +(localStorage.getItem("gp-cloud-at") || 0); } catch (e) { return 0; } };
  const setStamp = t => { try { localStorage.setItem("gp-cloud-at", String(t)); } catch (e) { } };
  const redraw = () => { try { if (!GP.cur) GP.renderHome(); } catch (e) { } };
  const say = (s) => { C.status = s; redraw(); };
  async function gzip(str) { if (!window.CompressionStream) return { z: 0, s: str }; const b = await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); let bin = ""; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return { z: 1, s: btoa(bin) }; }
  async function gunzip(o) { if (!o.z) return o.s; const bin = atob(o.s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
  const load = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("couldn't load " + src)); document.head.appendChild(s); });

  let auth, db, uid = null, busy = false, lastJson = "", timer = 0;
  const head = () => db.collection("saves").doc(uid), part = k => db.collection("saves").doc(uid).collection("parts").doc(String(k));

  async function pull() {
    const h = await head().get();
    if (h.exists) {
      const H = h.data();
      if (H.at > stamp() + 1000) {
        const parts = []; for (let k = 0; k < H.n; k++) { const p = await part(k).get(); parts.push(p.exists ? p.data().s : ""); }
        const o = JSON.parse(await gunzip({ z: H.z, s: parts.join("") }));
        GP.restoreData(o); setStamp(H.at); try { GP.setSettings(JSON.parse(localStorage.getItem("gp-settings") || "{}")); } catch (e) { }
        GP.toast("Loaded your save");
      }
      return true;
    }
    return false;
  }
  async function push(force) {
    if (busy || !C.on || !uid) return; busy = true;
    try {
      const o = GP.backupData(); delete o.data["gp-cloud-at"]; const json = JSON.stringify(o.data);
      if (json !== lastJson || force) {
        const z = await gzip(JSON.stringify(o)), n = Math.ceil(z.s.length / CH) || 1, at = Date.now();
        for (let k = 0; k < n; k++) await part(k).set({ s: z.s.slice(k * CH, (k + 1) * CH) });
        await head().set({ at, n, z: z.z, size: z.s.length, name: (C.user && C.user.name) || "" });
        setStamp(at); lastJson = json; C.last = at; C.status = "Saved to your Google account";
      }
    } catch (e) { C.status = "Save failed, will retry"; console.warn("[gsave]", e); }
    busy = false;
  }
  C.push = push;

  C.signIn = async () => {
    if (!auth) return;
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    try { await auth.signInWithPopup(p); }
    catch (e) {
      if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) { try { await auth.signInWithRedirect(p); return; } catch (e2) { e = e2; } }
      if (e && (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request")) return;
      GP.toast(e && e.code === "auth/unauthorized-domain" ? "Sign-in isn't set up for this web address yet" : "Couldn't sign in");
      console.warn("[gsave]", e);
    }
  };
  C.signOut = async () => { await push(true); clearInterval(timer); C.on = false; uid = null; await auth.signOut(); GP.toast("Signed out. Progress on this browser stays until it's closed or cleared"); };

  GP.on("gp:gin", () => C.signIn());
  GP.on("gp:gout", () => C.signOut());

  (async () => {
    try {
      await load(`https://www.gstatic.com/firebasejs/${V}/firebase-app-compat.js`);
      await Promise.all([load(`https://www.gstatic.com/firebasejs/${V}/firebase-auth-compat.js`), load(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore-compat.js`)]);
      firebase.initializeApp(CFG); auth = firebase.auth(); db = firebase.firestore();
      GP.fb = { db, auth, signIn: () => C.signIn(), owner: () => { const u = auth.currentUser, O = [].concat(window.GP_OWNER || []).map(x => String(x).toLowerCase()); return !!(u && u.email && O.includes(u.email.toLowerCase())); } };
    } catch (e) { say("Sign-in couldn't load (check your internet)"); return; }
    say("Sign in to keep your progress");
    auth.getRedirectResult().catch(() => { });
    auth.onAuthStateChanged(async u => {
      if (!u) { uid = null; C.user = null; C.on = false; say("Sign in to keep your progress"); return; }
      uid = u.uid; C.user = { name: u.displayName || u.email || "Player", email: u.email || "" };
      say("Loading your save…");
      try {
        const had = await pull();
        C.on = true; C.status = "Saved to your Google account";
        if (!had) await push(true); // first sign-in: whatever's on this browser becomes the online save
        redraw();
      } catch (e) { console.warn("[gsave]", e); say("Couldn't reach your save, try again"); return; }
      clearInterval(timer); timer = setInterval(push, 30000);
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) push(); });
    window.addEventListener("pagehide", () => push());
  })();
})();
