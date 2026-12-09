// Formula Corsaro: who's playing right now. Every player on the website quietly checks in about once a minute
// (their Google name, or "Guest", and which screen they're on). Only the game's owner (GP_OWNER in
// firebase-config.js) can read the list; the database rules enforce that, not just the page.
(() => {
  if (window.claude || (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp)) return;
  if (!window.GP_FIREBASE || !window.GP_FIREBASE.projectId) return;
  const U = GP.U, esc = U.esc, BEAT = 60e3, FRESH = 150e3, OLD = 864e5;
  const O = GP.Online = { n: null, list: [], on: false };
  let gid = null; try { gid = localStorage.getItem("gp-oid"); } catch (e) { }
  if (!gid || !/^g_[a-z0-9]{16}$/.test(gid)) {
    const a = "abcdefghijklmnopqrstuvwxyz0123456789", r = crypto.getRandomValues(new Uint8Array(16));
    gid = "g_" + Array.from(r, b => a[b % 36]).join(""); try { localStorage.setItem("gp-oid", gid); } catch (e) { }
  }
  const since = Date.now();
  let unsub = null, timer = null, myId = null;

  function doing() {
    try {
      const G = GP.Track && GP.Track._test && GP.Track._test.state(), w = document.getElementById("ptw");
      if (G && G.tr && w && w.getClientRects().length) {
        const lap = G.car ? Math.min(G.laps || 99, Math.floor(G.car.dist / G.tr.len) + 1) : 0;
        return `Driving · ${G.tr.name || G.tr.id} · ${G.tv && G.tv.on ? "watching on TV" : G.mode || "drive"}${G.laps ? ` · lap ${lap}/${G.laps}` : ""}`.slice(0, 80);
      }
    } catch (e) { }
    if (document.querySelector(".home2")) return "Home";
    const nv = document.querySelector(".nav button.on"), h = document.querySelector(".top h1, .top .title, h1");
    return [h && h.textContent.trim(), nv && nv.textContent.trim()].filter(Boolean).join(" · ").slice(0, 80) || "In the menus";
  }

  async function beat() {
    const fb = GP.fb; if (!fb || document.hidden) return;
    const u = fb.auth.currentUser, id = u ? u.uid : gid;
    if (myId && myId !== id) { try { await fb.db.collection("online").doc(myId).delete(); } catch (e) { } } // signed in or out: drop the old entry
    myId = id;
    try {
      await fb.db.collection("online").doc(id).set({ name: (u ? u.displayName || "Player" : "Guest " + gid.slice(2, 6)).slice(0, 60), signed: !!u, doing: doing(), at: firebase.firestore.FieldValue.serverTimestamp(), since, v: "36" });
    } catch (e) { console.warn("[online]", e.code || e); }
  }

  const ms = x => x && x.at && x.at.toMillis ? x.at.toMillis() : 0;
  function watch() {
    const fb = GP.fb, owner = fb && fb.owner();
    if (owner && !unsub) {
      unsub = fb.db.collection("online").orderBy("at", "desc").limit(100).onSnapshot(s => {
        const now = Date.now();
        O.list = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
        // tidy up: entries nobody has touched for a day
        O.list.filter(x => ms(x) && now - ms(x) > OLD).forEach(x => fb.db.collection("online").doc(x.id).delete().catch(() => { }));
        refresh();
      }, e => { console.warn("[online]", e.code || e); O.denied = true; refresh(); });
      O.on = true;
    } else if (!owner && unsub) { unsub(); unsub = null; O.on = false; O.n = null; O.list = []; refresh(); }
  }

  function live() { const now = Date.now(); return O.list.filter(x => now - (ms(x) || now) < FRESH); }
  function refresh() {
    const n = O.on ? live().filter(x => x.id !== myId).length : null;
    if (n !== O.n) { O.n = n; try { if (!GP.cur && document.querySelector(".home2")) GP.renderHome(); } catch (e) { } }
    const el = document.getElementById("onlList"); if (el) el.innerHTML = rows();
  }
  const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000) | 0; return s < 60 ? "just now" : s < 3600 ? `${s / 60 | 0} min` : `${s / 3600 | 0} h`; };
  function rows() {
    if (O.denied) return `<p class="dim">The database said no. Add the "online" block to your Firestore rules (see SETUP-GOOGLE-SIGNIN.md).</p>`;
    const L = live(), now = Date.now();
    if (!L.length) return `<p class="dim">Nobody's on right now.</p>`;
    return L.map(x => `<div class="onl-row"><span class="onl-dot"></span><div style="min-width:0;flex:1"><b>${esc(x.name || "?")}</b>${x.id === myId ? ` <span class="dim">(you)</span>` : ""}${x.signed ? "" : ` <span class="tag">guest</span>`}<div class="dim onl-doing">${esc(x.doing || "")}</div></div><div class="dim onl-t">on for ${ago(x.since || now)}</div></div>`).join("");
  }
  function open() {
    if (!O.on) { GP.toast(GP.fb && GP.fb.auth.currentUser ? "Only the owner account can see who's online" : "Sign in with the owner account first"); return; }
    GP.modal(`<div class="hs-modal"><h2>🟢 Playing right now</h2><p class="dim" style="margin-top:-6px">Only you can see this. Updates live; people drop off about 2 minutes after they close the game.</p><div id="onlList">${rows()}</div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-a="gp:close">Done</button></div></div>`);
  }
  GP.on("onl:open", open);

  // wait for sign-in to load (gsave.js), then check in every minute and whenever the tab comes back
  (function wait(k) {
    if (!GP.fb) { if (k < 120) setTimeout(() => wait(k + 1), 500); return; }
    GP.fb.auth.onAuthStateChanged(() => { beat(); watch(); });
    timer = setInterval(() => { beat(); refresh(); }, BEAT);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) beat(); });
    window.addEventListener("pagehide", () => { const fb = GP.fb; if (fb && fb.auth.currentUser && myId) fb.db.collection("online").doc(myId).delete().catch(() => { }); });
  })(0);
})();
