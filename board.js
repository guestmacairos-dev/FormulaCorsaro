// Formula Corsaro: online leaderboards. Your best lap at each track is saved under your Google account (website, signed in),
// and everyone can see the top times. One entry per player per track (only improved laps are sent).
// Database: boards/{track}/laps/{uid} = { name, t (seconds), car (rating), mode, v, at }.
(() => {
  const U = GP.U, esc = U.esc;
  const B = GP.Board = { ok: () => !!(GP.fb && GP.fb.db) };
  const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(3); };
  const mine = {};
  B.submit = async (track, t, info = {}) => {
    const fb = GP.fb; if (!fb || !fb.auth.currentUser || !track || !(t > 20 && t < 600)) return;
    const u = fb.auth.currentUser, ref = fb.db.collection("boards").doc(track).collection("laps").doc(u.uid);
    try {
      if (mine[track] == null) { const d = await ref.get(); mine[track] = d.exists ? d.data().t : Infinity; }
      if (t >= mine[track]) return; mine[track] = t;
      await ref.set({ name: (u.displayName || "Player").slice(0, 40), t: Math.round(t * 1000) / 1000, car: Math.round(info.car || 0), mode: String(info.mode || "").slice(0, 12), v: GP.VERSION || "", at: firebase.firestore.FieldValue.serverTimestamp() });
      GP.toast && GP.toast(`🏆 New best on the online leaderboard: ${fmt(t)}`);
    } catch (e) { console.warn("[board]", e.code || e); }
  };
  B.open = async (track, name) => {
    const fb = GP.fb;
    const shell = body => `<div class="lb"><h2>🏆 ${esc(name || track)} · online leaderboard</h2>${body}<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">${fb && !fb.auth.currentUser ? `<button class="btn sm" data-a="bug:signin">Sign in to get on the board</button>` : ""}<button class="btn pri" data-a="gp:close">Close</button></div></div>`;
    if (!fb) { GP.modal(shell(`<p class="muted">Leaderboards work on the website when you're signed in with Google.</p>`)); return; }
    GP.modal(shell(`<p class="muted">Loading…</p>`));
    try {
      const q = await fb.db.collection("boards").doc(track).collection("laps").orderBy("t").limit(25).get(), me = fb.auth.currentUser && fb.auth.currentUser.uid;
      const rows = q.docs.map(d => Object.assign({ id: d.id }, d.data()));
      const body = rows.length ? `<table class="lb-t">${rows.map((r, i) => `<tr class="${r.id === me ? "me" : ""}"><td class="pos">${i + 1}</td><td><b>${esc(r.name || "?")}</b>${r.id === me ? ` <span class="tag">you</span>` : ""}</td><td class="dim">${r.car ? "car " + r.car : ""}</td><td class="r num">${i === 0 ? fmt(r.t) : "+" + (r.t - rows[0].t).toFixed(3)}</td></tr>`).join("")}</table>` : `<p class="muted">No times yet. Be the first!</p>`;
      GP.modal(shell(body));
    } catch (e) { GP.modal(shell(`<p class="muted">Couldn't load the leaderboard${e.code === "permission-denied" ? ": add the \"boards\" rules in Firebase (see SETUP-GOOGLE-SIGNIN.md)" : ""}.</p>`)); }
  };
})();
