// Formula Corsaro: what's new. After an update, the first time the menu shows up you get a card listing what changed since
// the version you last played (kept in your settings, so it works in the Mac app and on the website).
// To add a version: put it at the top of the list and bump GP.VERSION (and VERSION in bugs.js).
(() => {
  GP.VERSION = "36";
  const CHANGES = [
    { v: "36", items: [
      "Apexion is now Formula Corsaro: new name, new logo, new icon. Your saves come with you.",
      "A welcome tour for new players (and anyone who wants a refresher: Settings › Welcome tour).",
      "Phones and iPads: a tab bar along the bottom, touch controls for driving and a thumb stick in the HQ and your house.",
      "Add it to your home screen (Share › Add to Home Screen on iPhone/iPad) and it opens full screen like an app.",
    ] },
    { v: "35", items: [
      "Flags: yellow and double-yellow zones, blue flags, marshal light panels round the track, and penalties for passing under yellow.",
      "Red flags: everyone into the pit lane, then a standing restart from the grid.",
      "Safety Car and VSC happen more, and real crashes can bring them out. Your engineer offers a cheap pit stop.",
      "Team radio you can reply to: press 1, 2 or 3 (box or stay out, tyre calls, wet weather calls).",
      "HQ: a race engineer who briefs you on the next track. Plants, lighting and team colours on the walls.",
      "House upgrades: spend your pay on a big TV, a home sim rig, a gym, a supercar, a pool or a wall of wins.",
      "Online leaderboards for every track (website, signed in). Your best laps go up automatically.",
      "Sound: crowd noise, wheel guns in your pit stop, and each engine maker sounds a bit different.",
      "Controller and wheel test screen with a setup guide (Settings).",
      "Touch controls on phones and tablets.",
    ] },
    { v: "34", items: [
      "This \"What's new\" card. You can open it again any time from Settings.",
    ] },
    { v: "33", items: [
      "Team HQ and Your house (side menu): walk around as yourself with WASD, Shift to jog, E to use things.",
      "HQ: the car on show, trophy cabinet, meetings with the team principal, the simulator (practise the next track), the factory and your office.",
      "House: your trophy shelf, TV, your helmet, bed, and your road car in the garage.",
      "Your person: a proper figure with clothes, face and hair. Change your look from the HQ.",
      "Contracts page: offers with salary, years, status, bonuses and clauses. Negotiate, decline, or ask your manager to sound out a team.",
      "Physics: tow on the straights, dirty air in the corners, marbles off the racing line, bumpy street circuits.",
    ] },
    { v: "32", items: [
      "Live qualifying: Q1, Q2 and Q3 with a clock and the whole field on track. Go out when you like, timing tower with the drop zone.",
      "You drive out of the garage now, and get pushed back into it.",
      "Pit entry is always open in races: just turn in (P still tells the team and picks tyres).",
      "Pit lanes fixed on every track (Miami, Monaco, Shanghai and more).",
      "Team liveries laid out like the real cars.",
    ] },
    { v: "31", items: [
      "The break timer never interrupts a race any more.",
      "Steering wheel turns the right way.",
      "Ad boards no longer mirrored.",
      "One-shot qualifying.",
      "AI cars brake for the car ahead instead of ramming it.",
    ] },
    { v: "30", items: [
      "TV mode: no more cars driving through each other, smooth steering, no swerve at the start, less lag.",
      "AI cars can lose their front wing in a hard hit.",
      "Owner-only list of who's playing right now.",
    ] },
  ];
  GP.CHANGES = CHANGES;
  const num = v => +String(v || 0).replace(/[^\d.]/g, "") || 0;
  function card(since) {
    const list = CHANGES.filter(c => since == null || num(c.v) > num(since)).slice(0, 3);
    if (!list.length) return null;
    return `<div class="wn"><div class="wn-h"><span class="wn-tag">NEW</span><h2>Formula Corsaro v${GP.VERSION}</h2></div>
      ${list.map((c, i) => `<div class="wn-v">${list.length > 1 ? `<b>v${c.v}${i === 0 ? " · this update" : ""}</b>` : ""}<ul>${c.items.map(x => `<li>${GP.U.esc(x)}</li>`).join("")}</ul></div>`).join("")}
      <div class="row" style="justify-content:space-between;align-items:center;margin-top:14px"><button class="btn sm ghost" data-a="bug:open">🐞 Found a bug? Report it</button><button class="btn pri" data-a="wn:ok">Let's go</button></div></div>`;
  }
  GP.whatsNew = (all) => { const h = card(all ? null : (GP.settings().seenVer || null)); if (h) GP.modal(h); };
  GP.on("wn:ok", () => { GP.close(); });
  // once the menu is up (never over a race or a match), show what's new since the last version you played
  let tries = 0;
  (function check() {
    if (++tries > 120) return;
    const st = GP.settings && GP.settings(); if (!st || !document.querySelector(".home2") || document.getElementById("modal")) { setTimeout(check, 1000); return; }
    if (!st.introSeen) return; // the welcome tour covers it
    const seen = st.seenVer;
    st.seenVer = GP.VERSION; try { GP.saveSettings(); } catch (e) { }
    if (seen === GP.VERSION) return;
    const h = card(seen || "29"); if (h) GP.modal(h);
  })();
})();
