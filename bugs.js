// Formula Corsaro: bug reports.
// Anyone playing can send one: "Report a bug" in the pause menu or Settings, or Cmd/Ctrl + Shift + B anywhere.
// A report holds what they typed plus what the game knows: version, which screen, the race (track, lap, session,
// graphics), recent error messages and, in a race, a screenshot of that moment.
// Where it goes:
//   • the website (with Google sign-in set up): into the game's online database. Only the owner's Google account
//     (window.GP_OWNER in firebase-config.js, enforced by the database rules) can read, tidy or delete them.
//   • the Mac app, or anywhere without the online database: kept on this computer.
// The owner's Bug inbox lists them, and "Share with Claude" packs them (text + screenshots) into one zip to send.
(() => {
  const VERSION = "36";
  const U = GP.U, esc = U.esc;

  // ---- the last few things that went wrong, so a report carries them ----
  const LOG = [];
  const note = (k, m) => { LOG.push(`${new Date().toISOString().slice(11, 19)} ${k}: ${String(m).slice(0, 700)}`); if (LOG.length > 40) LOG.shift(); };
  window.addEventListener("error", e => note("error", (e.message || "?") + (e.filename ? ` (${String(e.filename).split("/").pop()}:${e.lineno})` : "")));
  window.addEventListener("unhandledrejection", e => note("promise", e.reason && (e.reason.stack || e.reason.message) || e.reason));
  const ce = console.error; console.error = (...a) => { try { note("console", a.map(x => x && x.stack ? x.stack : typeof x === "object" ? JSON.stringify(x) : String(x)).join(" ")); } catch (e) { } return ce.apply(console, a); };

  // ---- what the game can say about where you are ----
  function context() {
    const c = { version: VERSION, when: new Date().toString(), size: `${innerWidth}×${innerHeight}`, device: navigator.userAgent,
      app: window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp ? "Mac app" : window.claude ? "claude.ai page" : "website" };
    try { c.graphics = (GP.settings().gfx || "ultra"); } catch (e) { }
    const h = document.querySelector(".top h1, .top .title, .pt-title, h1"); if (h) c.screen = h.textContent.trim().slice(0, 80);
    const nv = document.querySelector(".nav button.on"); if (nv) c.page = nv.textContent.trim().slice(0, 40);
    if (document.querySelector(".home2")) c.screen = "Home";
    try {
      const G = GP.Track && GP.Track._test && GP.Track._test.state(), w = document.getElementById("ptw");
      if (G && G.tr && w && w.getClientRects().length) Object.assign(c, { screen: "Driving", page: undefined, track: G.tr.id, session: G.mode, phase: G.phase, lap: G.car && G.tr ? Math.floor(G.car.dist / G.tr.len) + 1 : null, laps: G.laps, year: G.opts && G.opts.year, weather: G.wx && G.wx.type || undefined, paused: !!G.paused, pos: G.car ? `${G.car.x | 0},${G.car.y | 0}` : undefined });
    } catch (e) { }
    return c;
  }

  // its own window on top of everything (the race itself lives in the game's normal window, so this mustn't replace it)
  function show(html, cls) {
    let m = document.getElementById("bugdlg");
    if (!m) { m = document.createElement("div"); m.id = "bugdlg"; m.className = "modal"; m.style.zIndex = 10000; document.body.appendChild(m); m.addEventListener("mousedown", e => { if (e.target === m) hide(); }); }
    m.innerHTML = `<div class="dlg ${cls || ""}">${html}</div>`;
  }
  function hide() { const m = document.getElementById("bugdlg"); if (m) m.remove(); }
  // ---- the report form ----
  let shot = "", lastSent = 0;
  async function open() {
    // stop the car while you type
    try { const G = GP.Track && GP.Track._test && GP.Track._test.state(); if (G && G.phase === "run" && !G.paused && document.getElementById("ptw")) G.paused = true; } catch (e) { }
    const w = document.getElementById("ptw"); shot = w && w.getClientRects().length && GP.Track && GP.Track.grab ? await GP.Track.grab() : "";
    let name = ""; try { name = (GP.Profile && GP.Profile.get().name) || ""; } catch (e) { }
    show(`<div class="bug-modal"><h2>🐞 Report a bug</h2>
      <p class="dim" style="margin-top:-4px">Tell us what went wrong. The game adds the details (version, screen, track, errors${shot ? ", a screenshot" : ""}) for you.</p>
      <div class="lbl">What went wrong?</div><textarea id="bugText" rows="4" maxlength="3000" placeholder="e.g. My car fell through the track after the bridge at Suzuka"></textarea>
      <div class="lbl">What were you doing just before? <span class="dim">(optional)</span></div><textarea id="bugBefore" rows="2" maxlength="1500" placeholder="e.g. Lap 3, going into the hairpin, wet tyres"></textarea>
      <div class="lbl">How bad is it?</div><div class="seg" id="bugSev"><button data-v="small">Small thing</button><button class="on" data-v="annoying">Annoying</button><button data-v="broken">Broke the game</button></div>
      <div class="lbl">Your name <span class="dim">(optional)</span></div><input id="bugName" maxlength="40" value="${esc(name)}">
      ${shot ? `<div class="bug-shot"><label><input type="checkbox" id="bugShot" checked> Include this screenshot</label><img src="${shot}" alt=""></div>` : ""}
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" data-a="bug:close">Cancel</button><button class="btn pri" data-a="bug:send">Send report</button></div></div>`);
    document.querySelectorAll("#bugSev button").forEach(b => b.onclick = () => { document.querySelectorAll("#bugSev button").forEach(x => x.classList.toggle("on", x === b)); });
    setTimeout(() => { const t = document.getElementById("bugText"); if (t) t.focus(); }, 50);
  }
  async function send() {
    const text = (document.getElementById("bugText").value || "").trim();
    if (!text) { GP.toast("Say what went wrong first"); return; }
    if (Date.now() - lastSent < 15000) { GP.toast("Give it a few seconds between reports"); return; }
    const sev = (document.querySelector("#bugSev button.on") || {}).dataset?.v || "annoying";
    const r = { text: text.slice(0, 3000), before: (document.getElementById("bugBefore").value || "").trim().slice(0, 1500), sev, name: (document.getElementById("bugName").value || "").trim().slice(0, 40),
      ctx: context(), errs: LOG.slice(-25).join("\n").slice(0, 12000), at: Date.now(), status: "new" };
    const cb = document.getElementById("bugShot"); if (shot && cb && cb.checked && shot.length < 650000) r.shot = shot;
    const btn = document.querySelector('[data-a="bug:send"]'); if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
    let where = "";
    try {
      if (GP.fb && GP.fb.db) { await GP.fb.db.collection("bugs").add(r); where = "sent"; }
      else { local.add(r); where = "saved"; }
    } catch (e) {
      console.warn("[bugs]", e); try { local.add(r); where = "saved"; } catch (e2) { }
    }
    lastSent = Date.now(); hide();
    GP.toast(where === "sent" ? "Thanks! Bug report sent" : where === "saved" ? "Thanks! Bug report saved" : "Couldn't save the report");
  }

  // ---- reports kept on this computer (Mac app, or no online database) ----
  const local = {
    list() { try { return JSON.parse(localStorage.getItem("gp-bugs") || "[]"); } catch (e) { return []; } },
    set(a) { try { localStorage.setItem("gp-bugs", JSON.stringify(a)); } catch (e) { // too big: drop the oldest screenshots
      a.forEach((x, i) => { if (i < a.length - 3) delete x.shot; }); try { localStorage.setItem("gp-bugs", JSON.stringify(a)); } catch (e2) { } } },
    add(r) { const a = local.list(); r.id = "L" + Date.now().toString(36); a.push(r); local.set(a.slice(-60)); }
  };

  // ---- the owner's inbox ----
  let items = [], unsub = null, state = "";
  async function inbox() {
    const fb = GP.fb;
    if (fb && fb.auth && !unsub) unsub = fb.auth.onAuthStateChanged(() => { if (document.querySelector("#bugdlg .bug-inbox")) inbox(); });
    if (fb && fb.db) {
      if (!fb.auth.currentUser) { state = "signin"; items = local.list(); }
      else if (!fb.owner()) { state = "notowner"; items = local.list(); }
      else {
        state = "loading"; render();
        try { const q = await fb.db.collection("bugs").orderBy("at", "desc").limit(150).get(); items = q.docs.map(d => Object.assign({ id: d.id, cloud: true }, d.data())).concat(local.list()); state = "ok"; }
        catch (e) { console.warn("[bugs]", e); state = "denied"; items = local.list(); }
      }
    } else { state = "local"; items = local.list(); }
    items.sort((a, b) => (b.at || 0) - (a.at || 0)); render();
  }
  const SEV = { small: "Small", annoying: "Annoying", broken: "Broke the game" };
  const meEmail = () => { const u = GP.fb && GP.fb.auth && GP.fb.auth.currentUser; return (u && u.email) || "?"; };
  const ownerList = () => { const o = [].concat(window.GP_OWNER || []); return o.length ? o.join(", ") : "none set"; };
  function render() {
    const open = items.filter(x => x.status !== "fixed"), fixed = items.length - open.length;
    const head = state === "signin" ? `<div class="bug-note">Bug reports are private. Sign in with the owner's Google account to read them. <button class="btn sm pri" data-a="bug:signin">Sign in with Google</button></div>`
      : state === "notowner" ? `<div class="bug-note">You're signed in as <b>${esc(meEmail())}</b>, which isn't the owner set in firebase-config.js (<b>${esc(ownerList())}</b>). <button class="btn sm" data-a="bug:switch">Switch Google account</button></div>`
      : state === "denied" ? `<div class="bug-note">The database said no. Check the owner email in the Firestore rules matches this account.</div>`
      : state === "loading" ? `<div class="bug-note">Loading reports…</div>`
      : state === "local" ? `<div class="bug-note">Reports made on this computer.</div>` : "";
    show(`<div class="bug-inbox"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">🐞 Bug inbox</h2>
        <div class="row" style="gap:6px">${open.length ? `<button class="btn pri" data-a="bug:share">Share with Claude (${open.length})</button>` : ""}<button class="btn" data-a="bug:close">Close</button></div></div>
      ${head}
      ${items.length ? `<div class="bug-list">${items.map((x, i) => `<div class="bug-item ${x.status === "fixed" ? "fixed" : ""}">
        ${x.shot ? `<img src="${x.shot}" alt="">` : ""}
        <div class="bug-body"><div class="bug-meta"><b class="sev-${esc(x.sev || "")}">${esc(SEV[x.sev] || "")}</b> · ${esc(x.name || "Someone")} · ${new Date(x.at || 0).toLocaleString()}${x.ctx ? ` · v${esc(x.ctx.version || "?")} · ${esc(x.ctx.app || "")}` : ""}</div>
          <div class="bug-text">${esc(x.text || "")}</div>${x.before ? `<div class="bug-before">Before: ${esc(x.before)}</div>` : ""}
          ${x.ctx ? `<div class="bug-ctx">${esc([x.ctx.screen, x.ctx.page, x.ctx.track, x.ctx.session, x.ctx.lap ? "lap " + x.ctx.lap : "", x.ctx.graphics].filter(Boolean).join(" · "))}</div>` : ""}
          ${x.errs ? `<details><summary>Errors</summary><pre>${esc(x.errs)}</pre></details>` : ""}
          <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-a="bug:fixed" data-i="${i}">${x.status === "fixed" ? "Reopen" : "Mark fixed"}</button><button class="btn sm ghost" data-a="bug:del" data-i="${i}">Delete</button></div></div></div>`).join("")}</div>`
        : state === "ok" || state === "local" ? `<p class="dim" style="margin:26px 0;text-align:center">No bug reports yet.</p>` : ""}
      ${fixed ? `<p class="dim" style="font-size:12px">${fixed} marked fixed (not included when you share).</p>` : ""}</div>`, "bug-wide");
  }
  async function setStatus(i, st) {
    const x = items[i]; if (!x) return; x.status = st;
    if (x.cloud) { try { await GP.fb.db.collection("bugs").doc(x.id).update({ status: st }); } catch (e) { GP.toast("Couldn't update it"); } }
    else local.set(local.list().map(y => y.id === x.id ? Object.assign(y, { status: st }) : y));
    render();
  }
  async function del(i) {
    const x = items[i]; if (!x) return;
    if (x.cloud) { try { await GP.fb.db.collection("bugs").doc(x.id).delete(); } catch (e) { GP.toast("Couldn't delete it"); return; } }
    else local.set(local.list().filter(y => y.id !== x.id));
    items.splice(i, 1); render();
  }

  // ---- "Share with Claude": one zip with every open report written out, plus their screenshots ----
  function share() {
    const open = items.filter(x => x.status !== "fixed"); if (!open.length) return;
    const enc = new TextEncoder(), files = [];
    let md = `# Formula Corsaro bug reports\n\n${open.length} open report${open.length > 1 ? "s" : ""}, exported ${new Date().toString()}.\n\n`;
    open.forEach((x, k) => {
      const n = k + 1, c = x.ctx || {};
      md += `---\n\n## Bug ${n}: ${(x.text || "").split("\n")[0].slice(0, 80)}\n\n`;
      md += `- **How bad:** ${SEV[x.sev] || x.sev || "?"}\n- **From:** ${x.name || "someone"}, ${new Date(x.at || 0).toString()}\n`;
      Object.entries(c).forEach(([key, v]) => { if (v != null && v !== "") md += `- **${key}:** ${v}\n`; });
      md += `\n**What went wrong:**\n\n${x.text || ""}\n\n`;
      if (x.before) md += `**Just before:**\n\n${x.before}\n\n`;
      if (x.shot) { md += `**Screenshot:** screenshots/bug-${n}.jpg\n\n`; const b64 = x.shot.split(",")[1] || "", bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); files.push([`screenshots/bug-${n}.jpg`, u]); }
      if (x.errs) md += "**Recent errors:**\n\n```\n" + x.errs + "\n```\n\n";
    });
    files.unshift(["bug-reports.md", enc.encode(md)]);
    const zip = makeZip(files), name = `corsaro-bug-reports-${new Date().toISOString().slice(0, 10)}.zip`;
    const br = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gp;
    if (br) { let bin = ""; for (let i = 0; i < zip.length; i += 32768) bin += String.fromCharCode.apply(null, zip.subarray(i, i + 32768)); br.postMessage({ type: "export", name, b64: btoa(bin) }); GP.toast("Saved to your Downloads folder. Send that zip to Claude"); }
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); GP.toast("Downloaded. Send that zip to Claude"); }
  }
  // a plain (stored, uncompressed) zip: enough for text and JPEGs
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(([name, data]) => {
      const nm = enc.encode(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + data.length;
    });
    const cs = cen.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    const all = parts.concat(cen, [new Uint8Array(e.buffer)]), out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0; all.forEach(x => { out.set(x, p); p += x.length; }); return out;
  }

  GP.on("bug:open", open);
  GP.on("bug:send", send);
  GP.on("bug:inbox", inbox);
  GP.on("bug:signin", () => GP.fb && GP.fb.signIn());
  GP.on("bug:switch", async () => { if (!GP.fb) return; try { await GP.fb.auth.signOut(); } catch (e) { } GP.fb.signIn(); });
  GP.on("bug:fixed", el => { const x = items[+el.dataset.i]; if (x) setStatus(+el.dataset.i, x.status === "fixed" ? "new" : "fixed"); });
  GP.on("bug:del", el => del(+el.dataset.i));
  GP.on("bug:share", share);
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === "KeyB") { e.preventDefault(); open(); return; }
    if (e.key === "Escape" && document.getElementById("bugdlg")) { e.preventDefault(); e.stopImmediatePropagation(); hide(); }
  }, true);
  GP.on("bug:close", hide);
  GP.Bugs = { open, inbox, context, _zip: makeZip, _local: local };
})();
