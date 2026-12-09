// Formula Corsaro: the welcome tour. Shown once, the first time someone opens the game (new players, and anyone
// coming over from Apexion), and any time from Settings › Welcome tour. Arrow keys, swipes or the buttons move
// through it; "Start my career" goes straight into a new F1 career.
(() => {
  const U = GP.U, esc = U.esc;
  // phones and tablets start on High graphics (Ultra is a lot for a phone); they can change it in Settings
  try { const st = GP.settings(); if (matchMedia("(pointer: coarse)").matches) { document.documentElement.classList.add("touchdev"); if (!st.gfx) { st.gfx = "high"; GP.saveSettings(); } } } catch (e) { }
  const touch = () => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } };
  const SLIDES = () => [
    { k: "welcome", col: "#e10600", ico: "🏁", t: "Welcome to Formula Corsaro", s: "An F1 game you play in your browser or on your Mac: build a career, race real circuits, run a team.",
      pts: ["Real circuits from today's calendar and the classics", "A driver career, or be the team principal", "Everything saves by itself"], chips: ["22 cars", "40+ tracks", "1950–2026"] },
    { k: "career", col: "#f59e0b", ico: "📝", t: "Your career", s: "Start as a rookie or take over a team. Every season is different.",
      pts: ["Contracts with real negotiations: salary, years, lead driver, bonuses", "Your manager sounds out teams for you", "Earn money and spend it on your house"], chips: ["Driver", "Team principal", "Contracts"] },
    { k: "hq", col: "#8b5cf6", ico: "🏢", t: "Walk around your team HQ", s: "Go in as yourself: meetings, the simulator, the factory and your office.",
      pts: ["The team principal reviews your season", "Your race engineer briefs you before each race", "Your house: trophies, TV, gym, supercar…"], chips: ["WASD to walk", "E to use", "Your look"] },
    { k: "weekend", col: "#10b981", ico: "⏱", t: "Race weekends", s: "Practice, live qualifying and the race, the way it really works.",
      pts: ["Q1, Q2 and Q3 with a clock and all 22 cars on track", "Tyres, fuel, weather that changes, pit stops", "Yellow flags, Safety Car, VSC and red flags"], chips: ["Live quali", "Strategy", "Flags"] },
    { k: "drive", col: "#3b82f6", ico: "🏎", t: "Driving", s: touch() ? "Steer on the left, gas and brake on the right." : "Keyboard, controller or steering wheel.",
      pts: touch() ? ["Drag left and right in the bottom-left to steer", "Gas and brake pedals on the right", "Buttons for pause, camera, Straight Line Mode and box"] : ["W / S throttle and brake, A / D steer (or a controller)", "E Straight Line Mode · Shift Overtake · P box · Q radio", "Racing line, assists and difficulty in Settings"], chips: ["Racing line", "Tow & dirty air", "Flashback"] },
    { k: "radio", col: "#06b6d4", ico: "📻", t: "Your engineer is on the radio", s: "Ask questions and answer back.",
      pts: ["Press Q to ask about gaps, tyres, pace or the weather", "Reply with 1, 2 or 3 when they ask you something", "Box for inters when the rain comes, or gamble on slicks"], chips: ["Q: ask", "1 · 2 · 3: reply"] },
    { k: "watch", col: "#ec4899", ico: "📺", t: "Watch, explore, compete", s: "There's more than racing yourself.",
      pts: ["Watch any race as a TV broadcast with commentary", "Free roam every circuit, replays and photo mode", "Online leaderboards: beat your friends' lap times"], chips: ["TV mode", "Free roam", "Leaderboards"] },
    { k: "you", col: "#22c55e", ico: "👤", t: "Make it yours", s: "Your name, number, helmet and livery go everywhere with you.",
      pts: ["Design your helmet and car livery in Profile", "Sign in with Google (website) to keep your progress anywhere", "Found a bug? Report it from the pause menu or Settings"], chips: ["Profile", "Saves", "Bug reports"] },
  ];
  let i = 0, list = [];
  function draw() {
    const S = list[i], last = i === list.length - 1;
    const el = document.getElementById("introBox"); if (!el) return;
    el.style.setProperty("--ic", S.col);
    el.innerHTML = `<div class="in-hero"><div class="in-glow"></div><div class="in-ico">${S.ico}</div><div class="in-chips">${S.chips.map(c => `<span>${esc(c)}</span>`).join("")}</div>${i === 0 ? `<div class="in-lamps"><i></i><i></i><i></i><i></i><i></i></div>` : ""}</div>
      <div class="in-body"><div class="in-step">${i + 1} / ${list.length}</div><h2>${esc(S.t)}</h2><p class="in-sub">${esc(S.s)}</p><ul>${S.pts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
        <div class="in-dots">${list.map((_, k) => `<button class="${k === i ? "on" : ""}" data-a="in:go" data-i="${k}" aria-label="Slide ${k + 1}"></button>`).join("")}</div>
        <div class="in-nav"><button class="btn ghost" data-a="in:skip">${last ? "Look around first" : "Skip"}</button><div class="grow"></div>${i ? `<button class="btn" data-a="in:back">Back</button>` : ""}${last ? `<button class="btn pri" data-a="in:start">🏁 Start my career</button>` : `<button class="btn pri" data-a="in:next">Next</button>`}</div></div>`;
  }
  function done(start) {
    const st = GP.settings(); st.introSeen = 1; st.seenVer = GP.VERSION || st.seenVer; try { GP.saveSettings(); } catch (e) { }
    removeEventListener("keydown", key); GP.close();
    if (start) setTimeout(() => { const b = document.querySelector('[data-a="gp:new"][data-k="f1"]'); if (b) b.click(); }, 80);
  }
  function key(e) { if (!document.getElementById("introBox")) { removeEventListener("keydown", key); return; } if (e.key === "ArrowRight") { e.preventDefault(); GP.act("in:next"); } else if (e.key === "ArrowLeft") { e.preventDefault(); GP.act("in:back"); } }
  GP.intro = () => {
    list = SLIDES(); i = 0;
    GP.modal(`<div class="intro" id="introBox"></div>`, "intro-dlg");
    draw(); addEventListener("keydown", key);
    // swipe left and right on phones and tablets
    const box = document.getElementById("introBox"); let x0 = null;
    box.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) GP.act(dx < 0 ? "in:next" : "in:back"); }, { passive: true });
  };
  GP.act = GP.act || ((name, el) => { const b = document.createElement("button"); b.dataset.a = name; if (el) Object.assign(b.dataset, el); b.style.display = "none"; document.body.appendChild(b); b.click(); b.remove(); });
  GP.on("in:next", () => { if (i < list.length - 1) { i++; draw(); } });
  GP.on("in:back", () => { if (i > 0) { i--; draw(); } });
  GP.on("in:go", el => { i = +el.dataset.i; draw(); });
  GP.on("in:skip", () => done(false));
  GP.on("in:start", () => done(true));
  GP.on("in:open", () => GP.intro());
  // first time here: the tour (it covers what's new too, so the What's new card waits)
  let tries = 0;
  (function check() {
    if (++tries > 120) return;
    const st = GP.settings && GP.settings(); if (!st || !document.querySelector(".home2") || document.getElementById("modal")) { setTimeout(check, 900); return; }
    if (!st.introSeen) GP.intro();
  })();
})();
