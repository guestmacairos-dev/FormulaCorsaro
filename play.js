// Formula Corsaro · playable football match (3D, low-poly)
// Pitch coords: x 0..105 along the length, y 0..68 across. 3D: X = x - 52.5, Z = y - 34, Y up.
(() => {
  const U = GP.U, PL = 105, PW = 68, GW = 7.32, GH = 2.44, MID = PL / 2;
  const DIFF = { easy: { ai: .93, me: 1.05, tk: -.08, gk: -.06, think: 1.25 }, normal: { ai: 1, me: 1, tk: 0, gk: 0, think: 1 }, hard: { ai: 1.05, me: 1, tk: .05, gk: .04, think: .85 }, legend: { ai: 1.09, me: .98, tk: .1, gk: .07, think: .7 } };
  const KEY = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ShiftLeft: "sprint", ShiftRight: "sprint", KeyE: "jockey" };
  let S = null, raf = 0;
  const keys = {}, padPrev = [];
  const hyp = Math.hypot, rnd = (a, b) => a + Math.random() * (b - a);
  const dir = t => (S.half === 1) === (t === 0) ? 1 : -1;       // which way team t attacks (+x or -x)
  const goalX = t => dir(t) > 0 ? PL : 0;                          // the goal team t attacks
  const ownX = t => dir(t) > 0 ? 0 : PL;
  const isAtt = pos => /ST|CF|LW|RW|AM|LM|RM/.test(pos);
  const inBox = (x, y, defT) => Math.abs(x - ownX(defT)) < 16.5 && Math.abs(y - PW / 2) < 20.16;
  const NUM = { GK: [1], RB: [2], LB: [3], CB: [4, 5, 15], DM: [6, 16], CM: [8, 6, 14, 18], RW: [7, 17], RM: [7, 17], ST: [9, 19, 20], CF: [9, 19], AM: [10, 21], LW: [11, 22], LM: [11, 22] };

  // ---------- setting up ----------
  function mkTeam(t, T) {
    const used = new Set();
    return T.players.map((p, i) => {
      if (!p) return null;
      const num = (NUM[p.pos] || [12 + i]).find(n => !used.has(n)) || 23 + i; used.add(num);
      return { t, i, id: p.id, n: p.n, short: p.n.split(" ").slice(-1)[0], pos: p.pos, px: p.px, py: p.py, o: p.o || 65, gk: p.pos === "GK", num,
        x: 0, y: 0, vx: 0, vy: 0, h: 0, cd: 0, think: Math.random() * .4, dx: 0, dy: 0, tkCd: 0, stun: 0, leg: Math.random() * 6, recv: null, hold: 0, sta: 1, slide: 0 };
    }).filter(Boolean);
  }
  function basePos(p) {
    const d = dir(p.t), own = ownX(p.t);
    const depth = p.gk ? .012 : (100 - p.py) / 100 * .5 + .05;
    return [own + d * depth * PL, d > 0 ? p.px / 100 * PW : PW - p.px / 100 * PW];
  }
  // stamina: sprinting drains it; a tired player is slower
  const staMul = p => p.sta > .45 ? 1 : .8 + p.sta * .45;
  function speedOf(p) { return (5.6 + (p.o - 50) * .042) * (p.t === S.mine ? S.D.me : S.D.ai) * staMul(p); }
  function place(kickTeam) {
    S.all.forEach(p => {
      let [x, y] = basePos(p); const d = dir(p.t);
      x = d > 0 ? Math.min(x, MID - 1.5) : Math.max(x, MID + 1.5);
      if (p.t !== kickTeam && Math.hypot(x - MID, y - PW / 2) < 9.6) x = MID - d * 9.8;
      p.x = x; p.y = y; p.vx = p.vy = 0; p.h = d > 0 ? 0 : Math.PI; p.recv = null; p.cd = 0; p.cele = false; p.slide = 0; p.stun = 0; p.wall = null;
    });
    const tk = S.teams[kickTeam].filter(p => !p.gk).sort((a, b) => Math.abs(a.x - MID) - Math.abs(b.x - MID))[0];
    tk.x = MID - dir(kickTeam) * .6; tk.y = PW / 2;
    const b = S.ball; b.x = MID; b.y = PW / 2; b.z = 0; b.vx = b.vy = b.vz = 0; b.owner = tk; b.last = tk; b.prev = null; b.cv = 0;
    S.phase = "kick"; S.setT = 0; S.setTeam = kickTeam; S.poss = kickTeam; S.set = null; S.offside = null;
    if (kickTeam === S.mine) S.ctrl = tk; else switchCtrl();
  }

  // ---------- kicks ----------
  function kick(p, vx, vy, vz, kind) {
    const b = S.ball; b.owner = null; b.vx = vx; b.vy = vy; b.vz = vz; b.z = Math.max(b.z, .05 * (vz > 0)); b.prev = b.last && b.last.t === p.t ? b.last : null; b.last = p; b.kind = kind; b.kT = S.time; b.cv = 0;
    S.dbg[kind] = (S.dbg[kind] || 0) + 1; p.kickT = S.time; p.cd = .28; p.hold = 0; S.set = null; if (S.phase === "set" || S.phase === "kick") S.phase = "play";
    S.all.forEach(q => q.wall = null);
    sfx("kick", Math.min(1, hyp(vx, vy) / 25));
  }
  function offsideLine(t) { // the second-last opponent, or the ball, or halfway: whichever is furthest forward for team t
    const d = dir(t), xs = S.teams[1 - t].map(o => o.x * d).sort((a, b) => b - a);
    return Math.max(xs[1] != null ? xs[1] : xs[0], MID * d, S.ball.x * d);
  }
  function passTo(p, q, through, loft) {
    const b = S.ball, d = dir(p.t), setKind = S.set;
    let tx = q.x + q.vx * .5, ty = q.y + q.vy * .5;
    if (through) { tx += d * 7; ty += (PW / 2 - ty) * .12; }
    tx = U.clamp(tx, 1, PL - 1); ty = U.clamp(ty, 1, PW - 1);
    const dist = hyp(tx - b.x, ty - b.y), lofted = loft || dist > 32 || setKind === "corner" || setKind === "gk";
    const cross = lofted && inBox(tx, ty, 1 - p.t);
    let ang = Math.atan2(ty - b.y, tx - b.x) + U.gauss() * ((100 - p.o) * .0011 + .008) * (lofted ? 1.6 : 1);
    let v, vz = 0;
    if (lofted) { const T = U.clamp(dist / 17, .9, 2.4), zEnd = cross ? 1.9 : .3; v = dist / T; vz = (zEnd + 4.9 * T * T) / T; }
    else v = U.clamp(Math.sqrt(64 + 2 * 1.7 * dist), 9, 21);
    v *= 1 + U.gauss() * .03;
    // offside is judged the moment the ball is played (not from throw-ins, corners or goal kicks)
    S.offside = !["throw", "corner", "gk"].includes(setKind) && S.phase !== "kick" && q.x * d > offsideLine(p.t) + .4 && q.x * d > b.x * d + .3 ? { q, x: q.x, y: q.y } : null;
    kick(p, Math.cos(ang) * v, Math.sin(ang) * v, vz, "pass");
    S.stats.pas[p.t]++; S.lastPass = { t: p.t, by: p };
    q.recv = { x: tx, y: ty, t: S.time + 3 };
    S.all.forEach(o => { if (o !== q && o.t === p.t) o.recv = null; });
    if (cross) comm(`${p.short} whips it into the box…`);
  }
  function passDir(p, ux, uy, through, loft) {
    if (!ux && !uy && (S.phase === "kick" || S.phase === "set")) { const q = bestPass(p, S.set === "corner" || loft) || nearestTo(S.teams[p.t].filter(o => o !== p && !o.gk), p.x, p.y)[0]; if (q) return passTo(p, q, through, loft); }
    if (!ux && !uy) { ux = Math.cos(p.h); uy = Math.sin(p.h); }
    const L = hyp(ux, uy); ux /= L; uy /= L;
    let best = null, bs = -1e9;
    S.teams[p.t].forEach(q => {
      if (q === p) return;
      const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy); if (d < 3 || d > (loft ? 65 : 55)) return;
      const c = (dx * ux + dy * uy) / d; if (c < .55) return;
      const sc = c * 3 - d * .035 + openness(p, q) * .25;
      if (sc > bs) { bs = sc; best = q; }
    });
    if (best) return passTo(p, best, through, loft);
    const v = through ? 15 : loft ? 17 : 12; kick(p, ux * v, uy * v, loft ? 7 : 0, "pass"); S.stats.pas[p.t]++;
  }
  function openness(p, q) {
    let m = 9;
    S.teams[1 - p.t].forEach(o => {
      const ax = q.x - p.x, ay = q.y - p.y, L2 = ax * ax + ay * ay || 1, t = U.clamp(((o.x - p.x) * ax + (o.y - p.y) * ay) / L2, 0, 1);
      m = Math.min(m, hyp(o.x - (p.x + ax * t), o.y - (p.y + ay * t)) * 1.2, hyp(o.x - q.x, o.y - q.y));
    });
    return m;
  }
  function shoot(p, aimY, power, finesse, header, pen) {
    const b = S.ball, gx = goalX(p.t), side = Math.sign(aimY || (Math.random() - .5)), ty = PW / 2 + U.clamp(finesse ? side * Math.max(Math.abs(aimY), 2.6) : aimY, -3.5, 3.5);
    const dist = hyp(gx - b.x, ty - b.y), v = (header ? 11 + power * 6 : 17 + power * 15) * (finesse ? .84 : 1);
    const spread = ((100 - p.o) * .0018 + .01 + Math.pow(power, 3) * .035 + Math.min(.06, dist * .0012)) * (finesse ? .55 : 1) * (header ? 1.3 : 1) * (pen ? .45 : 1);
    let ang = Math.atan2(ty - b.y, gx - b.x) + U.gauss() * spread;
    const T = dist / v, h = header ? U.clamp(.3 + U.gauss() * .6, .05, 3) : pen ? U.clamp(.3 + power * 1.1 + U.gauss() * .3, .05, 3.5) : U.clamp(.25 + power * 1.45 + U.gauss() * (.2 + power * power * .55) - (finesse ? .3 : 0), .05, 6);
    let vz = Math.max(0, (h + 4.9 * T * T) / T);
    if (header) vz = Math.max(-2, (h - b.z + 4.9 * T * T) / T);
    // finesse: starts wide of the target and bends back in
    const bend = finesse ? .2 : 0; ang += side * dir(p.t) * bend * .5;
    kick(p, Math.cos(ang) * v, Math.sin(ang) * v, Math.min(vz, 14), "shot");
    if (finesse) S.ball.cv = -side * dir(p.t) * bend / Math.max(.4, T);
    const xg = U.clamp(.75 * Math.exp(-dist / 8) * (1 - Math.min(.8, Math.abs(PW / 2 - b.y) / 30)) * (header ? .6 : 1), .02, .75);
    S.stats.sh[p.t]++; S.stats.xg[p.t] += xg; S.shot = { t: p.t, p, on: false };
    comm(header ? `${p.short} gets his head on it!` : finesse ? `${p.short} tries to curl one in…` : power > .8 ? `${p.short} lets fly!` : `${p.short} shoots…`);
  }

  // ---------- brains ----------
  function nearestTo(list, x, y, skipGK) { let b = null, bd = 1e9; list.forEach(p => { if (skipGK && p.gk) return; const d = hyp(p.x - x, p.y - y); if (d < bd) { bd = d; b = p; } }); return [b, bd]; }
  function ballAhead(t) { const b = S.ball; return [b.x + b.vx * t * .7, b.y + b.vy * t * .7]; }
  function shape(p) {
    if (p.wall) return p.wall;
    const d = dir(p.t), [bx, by] = basePos(p), poss = S.poss === p.t, b = S.ball;
    let x = bx + (b.x - MID) * .5 + d * (poss ? 15 : -3), y = by + (b.y - by) * .24;
    // forwards make runs (curved, wide and in behind); full-backs overlap on the ball side; defenders hold a deep line
    if (poss && isAtt(p.pos)) { x += d * (6 + Math.sin(S.time * .6 + p.i * 1.7) * 5); y += Math.cos(S.time * .5 + p.i) * 4 + (y - PW / 2) * .15; }
    if (poss && /LB|RB/.test(p.pos) && Math.abs(b.y - y) < 25) x += d * 8;
    if (!poss && !isAtt(p.pos)) { const gs = d > 0 ? Math.min(x, b.x - 2) : Math.max(x, b.x + 2); x = x * .4 + gs * .6; }
    if (S.phase === "kick") x = d > 0 ? Math.min(x, MID - 1) : Math.max(x, MID + 1);
    // stay onside when your team has it
    if (poss && S.phase === "play") { const ln = S.line[p.t] - .6; if (x * d > ln) x = ln * d; }
    // keep 9 m from a free kick or corner
    if (S.phase === "set" && S.setTeam !== p.t && (S.set === "fk" || S.set === "corner") && hyp(x - b.x, y - b.y) < 9.2) { const a = Math.atan2(y - b.y, x - b.x); x = b.x + Math.cos(a) * 9.3; y = b.y + Math.sin(a) * 9.3; }
    // penalty: everyone except the taker and keepers waits outside the box and the D
    if (S.phase === "set" && S.set === "pen") { const dt_ = 1 - S.setTeam, gx = ownX(dt_), dd = dir(dt_); if (Math.abs(x - gx) < 21.5) x = gx + dd * (21.5 + (p.i % 3)); }
    return [U.clamp(x, 2, PL - 2), U.clamp(y, 2, PW - 2)];
  }
  function keeper(p) {
    const b = S.ball, gx = ownX(p.t), gy = PW / 2;
    if (S.ball.owner === p) return [p.x, p.y];
    if (S.set === "pen" && S.phase === "set") return [gx + dir(p.t) * .2, gy];
    if (!b.owner && b.kind === "shot" && Math.sign(b.vx) === -dir(p.t) && Math.abs(b.vx) > 4) {
      if (S.penGuess != null) return [gx + dir(p.t) * .3, gy + S.penGuess];
      const ty = b.y + b.vy * (p.x - b.x) / b.vx; return [gx + dir(p.t) * .8, U.clamp(ty, gy - GW / 2 - 1.2, gy + GW / 2 + 1.2)];
    }
    if (!b.owner && hyp(b.x - gx, b.y - gy) < 9 && b.z < 2) return [b.x, b.y];
    const dx = b.x - gx, dy = b.y - gy, L = hyp(dx, dy) || 1, k = U.clamp(L * .1, .8, 5.5);
    return [gx + dx / L * k, U.clamp(gy + dy / L * k, gy - GW / 2 + .3, gy + GW / 2 - .3)];
  }
  function carrierAI(p, dt) {
    const d = dir(p.t), gx = goalX(p.t), dg = hyp(gx - p.x, PW / 2 - p.y), opp = S.teams[1 - p.t];
    p.think -= dt * (p.t === S.mine ? 1 : 1 / S.D.think);
    const [no, nd] = nearestTo(opp, p.x, p.y);
    if (p.gk && !(S.phase === "set" && S.set === "gk" && S.setT < 1.1)) {
      p.hold += dt; if (p.hold > 1.2) { const tg = S.teams[p.t].filter(q => !q.gk).map(q => [q, openness(p, q) - hyp(q.x - p.x, q.y - p.y) * .04]).sort((a, c) => c[1] - a[1])[0]; if (tg) { S.set = "gk"; passTo(p, tg[0]); } }
      return [0, 0];
    }
    if (p.think <= 0) {
      p.think = (.22 + Math.random() * .3) * (1.15 - (p.o - 50) / 120);
      if (S.phase === "kick" || S.phase === "set") {
        if (p.t === S.mine && p === S.ctrl && !S.auto && S.setT < 8) return [0, 0]; // your kick-off / set piece: you take it
        if (S.setT > (S.phase === "kick" ? .9 : S.set === "pen" ? 1.6 : 1.1)) {
          if (S.set === "pen") { penShot(p, [-2.7, -1.5, 0, 1.5, 2.7][(Math.random() * 5) | 0], .6 + Math.random() * .25); return [0, 0]; }
          if (S.set === "fk" && dg < 30 && Math.abs(p.y - PW / 2) < 18) { shoot(p, U.gauss() * 2.2, .55 + Math.random() * .25, Math.random() < .7); return [0, 0]; }
          const lob = S.set === "corner" || (S.set === "fk" && dg < 42);
          const tg = bestPass(p, lob); if (tg) passTo(p, tg, false, lob);
        }
        return [0, 0];
      }
      const angOk = Math.abs(PW / 2 - p.y) < 16 + (30 - dg) * .3;
      if (dg < 28 && angOk && Math.random() < .4 + (28 - dg) * .03) { shoot(p, U.gauss() * 2.2, U.clamp(.45 + Math.random() * .4 + (dg - 15) * .01, .3, .95), dg > 14 && Math.random() < .35); return [0, 0]; }
      const tg = bestPass(p), space = !no || nd > 5 || (no.x - p.x) * d < 0;
      // crosses from wide areas near the box
      if (Math.abs(gx - p.x) < 25 && Math.abs(p.y - PW / 2) > 20 && Math.random() < .5) { const c = bestPass(p, true); if (c && inBox(c.x, c.y, 1 - p.t)) { passTo(p, c, false, true); return [0, 0]; } }
      if (tg && (nd < 2.6 || (!space && Math.random() < .2 && openness(p, tg) > 4) || (dg > 45 && Math.random() < .12))) { passTo(p, tg, Math.random() < .3 && isAtt(tg.pos)); return [0, 0]; }
      let ux = gx - p.x, uy = PW / 2 - p.y; const L = hyp(ux, uy) || 1; ux /= L; uy /= L;
      if (no && nd < 6) { const ax = p.x - no.x, ay = p.y - no.y, aL = hyp(ax, ay) || 1; ux += ax / aL * (6 - nd) * .18; uy += ay / aL * (6 - nd) * .3; }
      if (p.y < 4) uy += .5; if (p.y > PW - 4) uy -= .5;
      const n = hyp(ux, uy) || 1; p.dx = ux / n; p.dy = uy / n;
    }
    if (S.phase === "kick" || S.phase === "set") return [0, 0];
    const sp = speedOf(p) * .9; return [p.dx * sp, p.dy * sp];
  }
  function bestPass(p, cross) {
    const d = dir(p.t); let best = null, bs = -1e9;
    S.teams[p.t].forEach(q => {
      if (q === p || q.gk) return;
      const dist = hyp(q.x - p.x, q.y - p.y); if (dist < 5 || dist > (cross ? 50 : 42)) return;
      const fw = (q.x - p.x) * d, op = openness(p, q); if (op < (cross ? 1 : 1.6)) return;
      const box = cross && inBox(q.x, q.y, 1 - p.t) ? 10 : 0, fin = Math.abs(q.x - goalX(p.t)) < 30 ? 2.5 : 0;
      const sc = fw * .32 + Math.min(op, 7) * 1.1 - dist * .04 + box + fin + Math.random() * 1.5;
      if (sc > bs) { bs = sc; best = q; }
    });
    return best;
  }
  // tackles: a clean one wins the ball; a late one, or one from behind, can be a foul (and a card)
  function tackle(p, c, user, slide) {
    if (p.tkCd > 0 || c.stun > 0) return false;
    p.tkCd = slide ? 1.4 : .9; S.stats.tk[p.t]++; S.dbg.tk++;
    const behind = (c.x - p.x) * Math.cos(c.h) + (c.y - p.y) * Math.sin(c.h) > .5 * hyp(c.x - p.x, c.y - p.y);
    const jk = user ? Math.min(.12, (S.jockeyT || 0) * .2) : 0;
    const base = .32 + (p.o - c.o) * .014 + (user ? .1 : 0) + (p.t === S.mine ? 0 : S.D.tk) + jk + (slide ? .08 : 0) - (behind ? .08 : 0);
    const ok = Math.random() < U.clamp(base, .08, .8);
    const foulP = ok ? (slide ? .07 : .03) : (slide ? .38 : .17) + (behind ? .2 : 0);
    if (Math.random() < foulP) { foul(p, c, slide, behind); return false; }
    if (ok) {
      S.stats.tkw[p.t]++; S.dbg.tkw++;
      c.stun = .6; const b = S.ball; b.owner = null; b.last = p;
      const a = Math.atan2(c.y - p.y, c.x - p.x) + rnd(-.8, .8); b.vx = Math.cos(a) * 4 + p.vx * .4; b.vy = Math.sin(a) * 4 + p.vy * .4;
      p.cd = 0; if (Math.random() < .5 && !slide) give(p);
      sfx("kick", .4); if (user) toast(slide ? "Great slide tackle!" : "Won it!", "good"); comm(`${p.short} wins it back.`); return true;
    }
    p.stun = slide ? 1 : .45; if (user) toast("Missed the tackle", "bad"); return false;
  }
  function foul(p, c, slide, behind) {
    S.stats.fo[p.t]++; sfx("whistle", 1);
    let card = Math.random() < (slide ? .05 : .015) ? "red" : Math.random() < (slide ? .32 : .1) + (behind ? .15 : 0) ? "yellow" : null;
    if (card === "yellow") { S.cards[p.id] = (S.cards[p.id] || 0) + 1; if (S.cards[p.id] >= 2) card = "red2"; }
    const pen = inBox(c.x, c.y, p.t);
    toast(`Foul by ${p.short}${card ? card === "yellow" ? " · 🟨 Yellow card" : " · 🟥 Sent off!" : ""}${pen ? " · PENALTY!" : ""}`, card && card !== "yellow" ? "bad" : "", 3);
    comm(card === "red" ? `Straight red! ${p.short} is off.` : card === "red2" ? `Second yellow for ${p.short}. He's off.` : card ? `${p.short} goes in the book.` : `Free kick. ${p.short} was late.`);
    if (card) { S.cardLog.push({ id: p.id, t: p.t, type: card === "yellow" ? "y" : "r" }); S.stats[card === "yellow" ? "yc" : "rc"][p.t]++; }
    if (card && card !== "yellow") sendOff(p);
    if (pen) penalty(c.t); else setPiece("fk", c.t, U.clamp(c.x, 1, PL - 1), U.clamp(c.y, 1, PW - 1));
  }
  function sendOff(p) {
    p.off = true; S.all = S.all.filter(q => q !== p); S.teams[p.t] = S.teams[p.t].filter(q => q !== p);
    if (S.ctrl === p) switchCtrl();
  }
  function give(p) {
    const b = S.ball; S.dbg.give++; if (b.last && b.last.t !== p.t) S.dbg.turn++;
    if (S.offside && S.offside.q === p) { const o = S.offside; S.offside = null; S.stats.off[p.t]++; toast(`Offside · ${p.short}`, "bad"); comm(`The flag's up. ${p.short} was offside.`); sfx("whistle", 1); setPiece("fk", 1 - p.t, U.clamp(o.x, 1, PL - 1), U.clamp(o.y, 1, PW - 1), true); return; }
    S.offside = null;
    if (S.lastPass && S.lastPass.t === p.t && S.lastPass.by !== p) S.stats.pasOk[p.t]++;
    S.lastPass = null;
    b.owner = p; b.vz = 0; b.z = 0; b.kind = null; b.cv = 0; if (b.last !== p) { if (b.last && b.last.t === p.t) b.prev = b.last; else b.prev = null; } b.last = p; p.recv = null; S.poss = p.t;
    if (p.t === S.mine && !p.gk) S.ctrl = p; if (p.t !== S.mine) switchCtrl();
    S.shot = null; S.penGuess = null;
  }
  function switchCtrl(ex) {
    const b = S.ball, mine = S.teams[S.mine].filter(p => !p.gk && p !== ex);
    const [n] = nearestTo(mine, b.x + b.vx * .3, b.y + b.vy * .3); if (n) S.ctrl = n;
  }

  // ---------- one physics step ----------
  function update(dt) {
    S.time += dt; S.flash && S.flash.until < S.time && (S.flash = null);
    if (S.phase === "ready" || S.phase === "ft" || S.paused) return;
    if (S.phase === "replay") { S.rp.t += dt * .5; if (S.rp.t * 30 >= S.rp.f.length - 1) endReplay(); return; }
    if (S.phase === "goal" || S.phase === "ht") {
      S.wait -= dt;
      S.all.forEach(p => {
        if (p.cele) { const dx = p.celeAt[0] - p.x, dy = p.celeAt[1] - p.y, L = hyp(dx, dy), sp = L > 1 ? 7 : 0; p.vx = L ? dx / L * sp : 0; p.vy = L ? dy / L * sp : 0; }
        else if (S.phase === "goal" && S.scorer && p.t === S.scorer.t && hyp(p.x - S.scorer.x, p.y - S.scorer.y) < 30) { const dx = S.scorer.x - p.x, dy = S.scorer.y - p.y, L = hyp(dx, dy); p.vx = L > 2.5 ? dx / L * 5 : 0; p.vy = L > 2.5 ? dy / L * 5 : 0; }
        else { p.vx *= .92; p.vy *= .92; }
        p.x += p.vx * dt; p.y += p.vy * dt; const s = hyp(p.vx, p.vy); if (s > .4) p.h = Math.atan2(p.vy, p.vx); p.leg += s * dt * 2.4;
      });
      ballPhys(dt, true);
      if (S.wait <= 0) { if (S.phase === "ht") { S.half = 2; banner(""); place(1); S.all.forEach(p => p.sta = Math.min(1, p.sta + .35)); } else startReplay(); }
      return;
    }
    if (S.phase === "play" || S.phase === "set") { S.playT += dt; S.stats.pos[S.poss] += dt; }
    S.setT += dt;
    const min = S.playT / (S.mins * 60) * 90;
    if (S.half === 1 && min >= 45 && S.phase === "play") { S.phase = "ht"; S.wait = 4; banner("Half-time"); showFacts("Half-time"); sfx("whistle", 2); return; }
    if (min >= 90 && S.phase === "play") { endMatch(); return; }
    const b = S.ball, me = S.auto ? null : S.ctrl, mineHas = b.owner && b.owner.t === S.mine;
    S.line = [offsideLine(0), offsideLine(1)];
    // your input (keyboard or controller)
    let ux = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), uy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (S.pad && !ux && !uy) { ux = S.pad.x; uy = S.pad.y; }
    if (S.view === "goal") { const d = dir(S.mine); [ux, uy] = [-uy * d, ux * d]; }
    if (ux || uy) { const L = Math.max(1, hyp(ux, uy)); ux /= L; uy /= L; S.idle = 0; } else S.idle += dt;
    S.u = [ux, uy];
    const sprint = keys.sprint || (S.pad && S.pad.sprint), jockey = (keys.jockey || (S.pad && S.pad.jockey)) && !mineHas;
    S.jockeyT = jockey ? (S.jockeyT || 0) + dt : 0;
    if (S.charge != null) S.charge = Math.min(1, S.charge + dt / .85);
    // who goes for the ball on each team (your team's AI only contains: the tackling is up to you)
    const chase = [null, null];
    [0, 1].forEach(t => {
      if (b.owner && b.owner.t === t) return;
      const [px, py] = b.owner ? [b.owner.x + b.owner.vx * .25, b.owner.y + b.owner.vy * .25] : ballAhead(.5);
      const recv = S.teams[t].find(p => p.recv && p.recv.t > S.time && !b.owner);
      chase[t] = recv || nearestTo(S.teams[t], px, py, true)[0];
    });
    S.all.forEach(p => {
      p.cd -= dt; p.tkCd -= dt; p.stun -= dt; p.slide -= dt;
      let tx, ty, vx = 0, vy = 0, run = false;
      if (p.slide > 0) { vx = p.vx * .97; vy = p.vy * .97; }
      else if (p === me && S.phase !== "kick" && !(S.phase === "set" && b.owner === p)) {
        const sp = speedOf(p) * (sprint && !jockey ? 1.3 : jockey ? .62 : 1) * (b.owner === p ? .9 : 1) * (S.burst > S.time ? 1.25 : 1);
        vx = ux * sp; vy = uy * sp; run = sprint && (ux || uy);
      } else if (b.owner === p) [vx, vy] = carrierAI(p, dt);
      else if (p.gk) { [tx, ty] = keeper(p); run = !b.owner && b.kind === "shot"; }
      else if (p === chase[p.t] && S.phase === "play") {
        if (b.owner) {
          if (p.t === S.mine) { // contain: goal-side, a couple of metres off
            const gx = ownX(p.t), dx = gx - b.owner.x, dy = PW / 2 - b.owner.y, L = hyp(dx, dy) || 1; tx = b.owner.x + dx / L * 2; ty = b.owner.y + dy / L * 2;
            if (hyp(b.owner.x - p.x, b.owner.y - p.y) < 1.6 && Math.random() < dt * 1.1) tackle(p, b.owner);
          } else { tx = b.owner.x + b.owner.vx * .2; ty = b.owner.y + b.owner.vy * .2; if (hyp(b.owner.x - p.x, b.owner.y - p.y) < 1.5) tackle(p, b.owner); }
        } else if (p.recv && p.recv.t > S.time) { const pr = ballAhead(.35); tx = (p.recv.x + pr[0]) / 2; ty = (p.recv.y + pr[1]) / 2; }
        else [tx, ty] = ballAhead(Math.min(1.2, hyp(b.x - p.x, b.y - p.y) / 7));
        run = true;
      } else [tx, ty] = shape(p);
      if (tx != null) {
        const dx = tx - p.x, dy = ty - p.y, L = hyp(dx, dy);
        const sp = speedOf(p) * (run ? 1.25 : L > 6 ? 1 : .65) * (p.gk && run ? 1.15 : 1);
        const want = Math.min(sp, L * 2.2); if (L > .05) { vx = dx / L * want; vy = dy / L * want; }
      }
      if (p.stun > 0 && p.slide <= 0) { vx *= .25; vy *= .25; }
      p.sta = U.clamp(p.sta + (run && hyp(vx, vy) > 5 ? -.06 : .02) * dt, .05, 1);
      const ax = vx - p.vx, ay = vy - p.vy, aL = hyp(ax, ay), amax = (p.gk && run ? 34 : 16) * dt; // keepers explode off the line to dive
      if (p.slide > 0) { p.vx = vx; p.vy = vy; } else if (aL > amax) { p.vx += ax / aL * amax; p.vy += ay / aL * amax; } else { p.vx = vx; p.vy = vy; }
      p.x = U.clamp(p.x + p.vx * dt, -3, PL + 3); p.y = U.clamp(p.y + p.vy * dt, -3, PW + 3);
      const s = hyp(p.vx, p.vy), face = a => { let dh = a - p.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; return dh; };
      if (p === me && jockey && b.owner) p.h += face(Math.atan2(b.owner.y - p.y, b.owner.x - p.x)) * Math.min(1, dt * 10);
      else if (s > .4 && p.slide <= 0) p.h += face(Math.atan2(p.vy, p.vx)) * Math.min(1, dt * 10);
      else if (b.owner !== p && p.slide <= 0) p.h += face(Math.atan2(b.y - p.y, b.x - p.x)) * Math.min(1, dt * 4);
      p.leg += s * dt * 2.4;
      // a slide that reaches the man
      if (p.slide > 0 && !p.slid && b.owner && b.owner.t !== p.t && hyp(b.owner.x - p.x, b.owner.y - p.y) < 1.6) { p.slid = true; p.tkCd = 0; tackle(p, b.owner, p === S.ctrl, true); p.stun = Math.max(p.stun, .5); }
      if (p.slide <= 0) p.slid = false;
    });
    for (let i = 0; i < S.all.length; i++) for (let j = i + 1; j < S.all.length; j++) {
      const a = S.all[i], c = S.all[j], dx = c.x - a.x, dy = c.y - a.y, d = hyp(dx, dy);
      if (d < .9 && d > .001) { const k = (.9 - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; c.x += dx * k; c.y += dy * k; }
    }
    if (!mineHas && S.phase === "play" && me) {
      const [n, nd] = nearestTo(S.teams[S.mine], b.x, b.y, true), md = hyp(me.x - b.x, me.y - b.y);
      if (n !== me && md - nd > 9 && S.idle > .35) S.ctrl = n;
    }
    ballPhys(dt, false); record();
  }
  function ballPhys(dt, dead) {
    const b = S.ball, px = b.x;
    if (b.owner) {
      const o = b.owner, s = hyp(o.vx, o.vy), r = .55 + Math.min(.35, s * .05);
      b.x = o.x + Math.cos(o.h) * r; b.y = o.y + Math.sin(o.h) * r; b.z = 0; b.vx = o.vx; b.vy = o.vy; b.vz = 0; b.spin += s * dt * 3;
      if (!dead && S.phase === "play" && (b.x < -.3 || b.x > PL + .3 || b.y < -.3 || b.y > PW + .3)) { b.owner = null; b.last = o; lines(); }
      return;
    }
    if (b.cv) { const a = b.cv * dt, c = Math.cos(a), s = Math.sin(a), vx = b.vx; b.vx = vx * c - b.vy * s; b.vy = vx * s + b.vy * c; if (b.z <= 0) b.cv *= .9; }
    if (b.z > 0 || b.vz > 0) {
      b.vz -= 9.81 * dt; b.z += b.vz * dt;
      if (b.z <= 0) { b.z = 0; if (b.vz < -2.2) { b.vz *= -.45; b.vx *= .8; b.vy *= .8; } else b.vz = 0; }
      b.vx *= 1 - .05 * dt; b.vy *= 1 - .05 * dt;
    } else { const s = hyp(b.vx, b.vy); if (s > 0) { const ns = Math.max(0, s - (1.7 + s * .05) * dt); b.vx *= ns / s; b.vy *= ns / s; } }
    b.x += b.vx * dt; b.y += b.vy * dt; b.spin += hyp(b.vx, b.vy) * dt * 3;
    if (dead) return;
    // the woodwork
    [0, PL].forEach(gx => {
      if ((px - gx) * (b.x - gx) > 0) return;
      [PW / 2 - GW / 2, PW / 2 + GW / 2].forEach(py => { if (Math.abs(b.y - py) < .22 && b.z < GH) { b.vx *= -.6; b.vy += (b.y - py) * 10; b.x = gx + Math.sign(px - gx) * .1; toast("Off the post!"); comm("Off the post! So close."); sfx("kick", 1); } });
      if (Math.abs(b.y - PW / 2) < GW / 2 && Math.abs(b.z - GH) < .18) { b.vx *= -.5; b.vz = -Math.abs(b.vz) * .5; b.x = gx + Math.sign(px - gx) * .1; toast("Off the bar!"); comm("Crashes off the crossbar!"); }
    });
    // the keepers
    [0, 1].forEach(t => {
      const k = S.teams[t].find(p => p.gk); if (!k || k.cd > 0 || b.owner) return;
      const toward = Math.sign(b.vx) === -dir(t);
      const crossed = (px - k.x) * (b.x - k.x) <= 0 && toward && Math.abs(b.vx) > 3;
      const near = hyp(b.x - k.x, b.y - k.y) < 1.3 && b.z < 2.6;
      if (!(crossed || near)) return;
      const dy = Math.abs(b.y - k.y), reach = 1 + 1.4 + (k.o - 60) * .025 - (S.penGuess != null ? .6 : 0), spd = hyp(b.vx, b.vy);
      if (dy > reach || b.z > 2.7) return;
      const pSave = U.clamp(.86 - Math.max(0, spd - 17) * .022 - dy / reach * .42 + (k.o - 75) * .012 + (t === S.mine ? 0 : S.D.gk) + (b.kind === "shot" ? 0 : .3) - (S.penGuess != null ? .12 : 0), .08, .98);
      if (b.kind !== "shot" && spd < 16) { give(k); return; }
      k.dive = 1;
      if (Math.random() < pSave) {
        if (S.shot && S.shot.t !== t && !S.shot.on) { S.shot.on = true; S.stats.ot[S.shot.t]++; }
        if (spd < 21 && dy < 1) { give(k); toast(`Saved! ${k.short} holds it`); comm(`Comfortable for ${k.short}.`); }
        else { b.vx = -b.vx * .3 + dir(t) * 2; b.vy = rnd(-7, 7); b.vz = rnd(1.5, 4); b.last = k; b.kind = "parry"; b.cv = 0; toast(`Great save by ${k.short}!`); comm(`What a save from ${k.short}!`); }
        k.cd = .6; sfx("kick", .6); sfx("crowd", .5); S.penGuess = null;
      } else k.cd = .8;
    });
    lines();
    if (S.phase === "play") pickup();
  }
  function lines() {
    const b = S.ball;
    if (b.x <= 0 || b.x >= PL) {
      const side = b.x >= PL ? 1 : -1, inGoal = Math.abs(b.y - PW / 2) < GW / 2 && b.z < GH;
      const att = [0, 1].find(t => dir(t) === side), def = 1 - att;
      if (inGoal) return goal(att);
      if (S.shot && !S.shot.on) { comm(b.z > GH ? "Over the bar." : "Wide of the post."); S.shot = null; }
      S.penGuess = null;
      const last = b.last ? b.last.t : att;
      if (last === def) { S.stats.cor[att]++; setPiece("corner", att, side > 0 ? PL - .5 : .5, b.y < PW / 2 ? .5 : PW - .5); }
      else setPiece("gk", def, side > 0 ? PL - 5.5 : 5.5, PW / 2 + (b.y < PW / 2 ? -4 : 4));
      return;
    }
    if (b.y <= 0 || b.y >= PW) { const last = b.last ? b.last.t : 0; setPiece("throw", 1 - last, U.clamp(b.x, 1, PL - 1), b.y <= 0 ? .2 : PW - .2); }
  }
  function pickup() {
    const b = S.ball;
    // high balls: the keeper claims them in his box, otherwise someone heads it
    if (b.z >= 1.4 && b.z < 2.8) {
      [0, 1].forEach(t => { const k = S.teams[t].find(p => p.gk); if (!b.owner && k && k.cd <= 0 && hyp(k.x - b.x, k.y - b.y) < 1.8 && inBox(b.x, b.y, t)) { give(k); comm(`${k.short} comes and claims it.`); } });
      if (b.owner) return;
      const [h, hd] = nearestTo(S.all.filter(p => p.cd <= 0 && p.stun <= 0 && !p.gk), b.x, b.y);
      if (h && hd < 1.1) {
        if (S.offside && S.offside.q === h) { give(h); return; }
        const att = Math.abs(goalX(h.t) - h.x) < 16 && Math.abs(h.y - PW / 2) < 12;
        S.offside = null;
        if (att) { b.z = Math.max(b.z, 1.6); shoot(h, U.gauss() * 2, .45, false, true); }
        else { const q = bestPass(h); const a = q ? Math.atan2(q.y - h.y, q.x - h.x) : Math.atan2(PW / 2 - h.y, goalX(h.t) - h.x); kick(h, Math.cos(a) * 9, Math.sin(a) * 9, 3, "pass"); comm(`${h.short} heads it on.`); }
        return;
      }
    }
    if (b.z < 1.7) {
      let best = null, bd = 9;
      S.all.forEach(p => {
        if (p.cd > 0 || p.stun > 0 || p.slide > 0) return;
        const d = hyp(p.x - b.x, p.y - b.y), spd = hyp(b.vx, b.vy), r = p.gk ? 1.3 : U.clamp(1.15 - spd * .022, .6, 1.15);
        if (d < r && d < bd) { bd = d; best = p; }
      });
      if (best) give(best);
    }
  }
  function setPiece(kind, team, x, y, quiet) {
    const b = S.ball; b.x = x; b.y = y; b.z = 0; b.vx = b.vy = b.vz = 0; b.kind = null; b.cv = 0;
    S.all.forEach(p => p.wall = null);
    let list = S.teams[team].filter(p => kind === "gk" ? p.gk : !p.gk);
    const gdist = hyp(goalX(team) - x, PW / 2 - y), danger = kind === "fk" && gdist < 32;
    // dangerous free kick: the best of the nearby players takes it, and the defence builds a wall
    if (danger) {
      list = list.slice().sort((a, c) => hyp(a.x - x, a.y - y) - hyp(c.x - x, c.y - y)).slice(0, 4).sort((a, c) => c.o - a.o);
      const gx = goalX(team), a = Math.atan2(PW / 2 - y, gx - x), wx = x + Math.cos(a) * 9.15, wy = y + Math.sin(a) * 9.15;
      S.teams[1 - team].filter(p => !p.gk).sort((p, q) => hyp(p.x - wx, p.y - wy) - hyp(q.x - wx, q.y - wy)).slice(0, 3).forEach((p, i) => { p.wall = [wx - Math.sin(a) * (i - 1) * .75, wy + Math.cos(a) * (i - 1) * .75]; p.x = p.wall[0]; p.y = p.wall[1]; });
    }
    const tk = danger ? list[0] : nearestTo(list, x, y)[0];
    tk.x = x - Math.sign(x - MID) * .4; tk.y = y + (y < 1 ? -.4 : y > PW - 1 ? .4 : 0); tk.vx = tk.vy = 0;
    tk.h = Math.atan2(PW / 2 - y, (kind === "fk" || kind === "corner" ? goalX(team) : MID) - x);
    give(tk); b.x = x; b.y = y; S.set = kind; S.phase = "set"; S.setT = 0; S.setTeam = team;
    if (team === S.mine && !tk.gk) S.ctrl = tk; else if (team !== S.mine) switchCtrl();
    if (kind === "gk") tk.hold = 0;
    if (!quiet) toast(kind === "corner" ? `Corner to ${S.T[team].n}` : kind === "throw" ? `Throw-in · ${S.T[team].n}` : kind === "fk" ? `Free kick · ${S.T[team].n}` : `Goal kick · ${S.T[team].n}`);
    if (kind === "corner") comm(`Corner. ${tk.short} goes over to take it.`);
    if (danger) comm(`Free kick in a dangerous spot. ${tk.short} stands over it.`);
  }
  function penalty(team) {
    const gx = goalX(team), d = dir(team), sx = gx - d * 11, b = S.ball;
    const tk = S.teams[team].filter(p => !p.gk).sort((a, c) => c.o - a.o)[0];
    S.all.forEach(p => { p.wall = null; if (p !== tk && !p.gk && inBox(p.x, p.y, 1 - team)) p.x = gx - d * (18 + Math.random() * 4); });
    const k = S.teams[1 - team].find(p => p.gk); if (k) { k.x = gx - d * .2; k.y = PW / 2; }
    tk.x = sx - d * .6; tk.y = PW / 2; tk.h = d > 0 ? 0 : Math.PI;
    give(tk); b.x = sx; b.y = PW / 2; S.set = "pen"; S.phase = "set"; S.setT = 0; S.setTeam = team;
    if (team === S.mine) S.ctrl = tk;
    banner("Penalty!"); setTimeout(() => S && S.phase === "set" && banner(""), 1400);
    comm(`Penalty! ${tk.short} to take it.`);
  }
  function penShot(p, aimY, power) {
    // the keeper picks a side as it's struck; if it's your keeper, the direction you're pushing is your dive
    const k = S.teams[1 - p.t].find(q => q.gk);
    let g = [-2.8, 0, 2.8][Math.random() < .45 ? 0 : Math.random() < .18 ? 1 : 2];
    if (k && k.t === S.mine && (S.u[0] || S.u[1])) g = (S.view === "goal" ? S.u[0] * dir(S.mine) : S.u[1]) * 2.8;
    shoot(p, aimY, power, false, false, true); S.penGuess = g;
  }
  function goal(t) {
    const b = S.ball, sc = b.last && b.last.t === t ? b.last : null, as = sc && b.prev && b.prev.t === t && b.prev !== sc && S.time - (b.kT || 0) < 12 ? b.prev : null;
    S.score[t]++; if (S.shot && S.shot.t === t && !S.shot.on) S.stats.ot[t]++; S.shot = null; S.penGuess = null;
    const m = Math.min(90, Math.max(1, Math.ceil(S.playT / (S.mins * 60) * 90)));
    S.goals.push({ side: t === 0 ? "h" : "a", p: sc ? sc.id : null, a: as ? as.id : null, m, n: sc ? sc.short : "OG" });
    S.phase = "goal"; S.wait = 3; S.kickNext = 1 - t; banner("Goal!"); b.vx *= .2; b.vy *= .2; S.netHit = S.time; S.netSide = Math.sign(b.x - MID);
    S.scorer = sc; if (sc) { sc.cele = true; const gx = goalX(t); sc.celeAt = [U.clamp(gx - dir(t) * 4, 2, PL - 2), sc.y < PW / 2 ? 3 : PW - 3]; }
    toast(sc ? `⚽ ${sc.n}${as ? ` · assist ${as.short}` : ""}` : "Own goal!", t === S.mine ? "good" : "bad", 3);
    comm(sc ? `GOAL! ${sc.short} scores for ${S.T[t].n}!` : "Oh no, it's an own goal!");
    sfx("crowd", t === S.mine ? 1.6 : 1); sfx("whistle", 1);
  }
  // ---------- replays: the build-up to a goal, slowed down, from a low angle ----------
  function record() {
    if (S.time - (S.recT || 0) < 1 / 30) return; S.recT = S.time;
    const f = new Float32Array(S.everyone.length * 5 + 3);
    S.everyone.forEach((p, i) => f.set([p.x, p.y, p.h, p.leg, p.off ? 1 : p.slide > 0 ? 2 : 0], i * 5));
    f.set([S.ball.x, S.ball.y, S.ball.z], S.everyone.length * 5);
    S.rec.push(f); if (S.rec.length > 240) S.rec.shift();
  }
  function startReplay() {
    if (S.noReplay || S.rec.length < 45) return endReplay();
    S.all.forEach(p => p.cele = false);
    S.phase = "replay"; S.rp = { f: S.rec.slice(-120), t: 0 }; banner("");
    const el = $("pmReplay"); if (el) el.style.display = "block";
  }
  function endReplay() { const el = $("pmReplay"); if (el) el.style.display = "none"; S.rp = null; S.rec = []; S.all.forEach(p => p.cele = false); place(S.kickNext); }
  function endMatch() {
    S.phase = "ft"; banner(""); sfx("whistle", 3);
    const [h, a] = S.score, myW = S.score[S.mine] > S.score[1 - S.mine], dr = h === a;
    centre(`<div class="pt-title">${h} – ${a}</div><div class="pt-meta">Full-time · ${U.esc(S.T[0].n)} v ${U.esc(S.T[1].n)} · ${myW ? "You won it!" : dr ? "A draw." : "Beaten this time."}</div>
      <div class="row" style="gap:14px;align-items:flex-start;flex-wrap:wrap;justify-content:center"><div class="pt-res" style="min-width:260px">${S.goals.map(g => `<div class="${(g.side === "h" ? 0 : 1) === S.mine ? "me" : ""}"><b>${g.m}'</b><i style="background:${S.T[g.side === "h" ? 0 : 1].kit[0]}"></i><span>${U.esc(g.n)}</span><em>${U.esc(abbr(S.T[g.side === "h" ? 0 : 1].n))}</em></div>`).join("") || `<div><span>No goals</span></div>`}</div>${factsTable()}</div>
      <button class="pt-go" data-a="pm:done">Save the result</button>`);
  }
  function factsTable() {
    const st = S.stats, tot = st.pos[0] + st.pos[1] || 1, pc = t => st.pas[t] ? Math.round(st.pasOk[t] / st.pas[t] * 100) + "%" : "–";
    const rows = [["Possession", Math.round(st.pos[0] / tot * 100) + "%", Math.round(st.pos[1] / tot * 100) + "%"], ["Shots", st.sh[0], st.sh[1]], ["On target", st.ot[0], st.ot[1]], ["xG", st.xg[0].toFixed(2), st.xg[1].toFixed(2)],
      ["Passes", st.pas[0], st.pas[1]], ["Pass accuracy", pc(0), pc(1)], ["Tackles won", st.tkw[0], st.tkw[1]], ["Fouls", st.fo[0], st.fo[1]], ["Offsides", st.off[0], st.off[1]], ["Corners", st.cor[0], st.cor[1]], ["Cards", "🟨".repeat(st.yc[0]) + "🟥".repeat(st.rc[0]) || "0", "🟨".repeat(st.yc[1]) + "🟥".repeat(st.rc[1]) || "0"]];
    return `<div class="pm-facts"><div class="hd"><span style="background:${S.T[0].kit[0]}"></span><b>MATCH FACTS</b><span style="background:${S.T[1].kit[0]}"></span></div>${rows.map(r => `<div><em>${r[1]}</em><span>${r[0]}</span><em>${r[2]}</em></div>`).join("")}</div>`;
  }
  function showFacts(title) { centre(`<div class="pt-title" style="font-size:44px">${title} · ${S.score[0]} – ${S.score[1]}</div>${factsTable()}`); setTimeout(() => { if (S && S.phase !== "ft" && S.phase !== "ready") centre(""); }, 3800); }

  // ---------- 3D ----------
  const flat = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  function canvasTex(w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
  function shirtTex(col, ink, p, back) {
    return canvasTex(64, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.textAlign = "center";
      if (back) { c.font = "800 9px -apple-system,Helvetica,Arial"; c.fillText(p.short.toUpperCase().slice(0, 11), 32, 14); c.font = "900 34px -apple-system,Helvetica,Arial"; c.fillText(p.num, 32, 50); }
      else { c.font = "900 14px -apple-system,Helvetica,Arial"; c.fillText(p.num, 44, 24); } });
  }
  function makePlayer(p, shirt, shorts, gk) {
    const g = new THREE.Group(), body = flat(shirt), sh = flat(shorts), skin = flat(["#f1c7a5", "#c68b59", "#8d5524", "#e0ac69"][Math.floor(Math.random() * 4)]), sock = flat(gk ? shirt : shorts), boot = flat("#111827");
    const ink = txtOn(shirt);
    // torso faces: +x is the front (small number), -x the back (name and big number)
    const torsoM = [new THREE.MeshLambertMaterial({ map: shirtTex(shirt, ink, p, false) }), new THREE.MeshLambertMaterial({ map: shirtTex(shirt, ink, p, true) }), body, body, body, body];
    const hair = flat(["#1f1308", "#3b2a1a", "#0b0b0b", "#a16207", "#6b4423"][Math.floor(Math.random() * 5)]);
    const box = (w, h, d, m, x, y, z, parent) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); (parent || g).add(o); return o; };
    const legs = [-.13, .13].map(z => { const hip = new THREE.Group(); hip.position.set(0, .86, z); g.add(hip); box(.2, .5, .2, skin, 0, -.25, 0, hip); box(.21, .3, .21, sock, 0, -.62, 0, hip); box(.28, .1, .2, boot, .04, -.8, 0, hip); return hip; });
    box(.36, .3, .5, sh, 0, .98, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(.34, .62, .52), torsoM); torso.position.set(0, 1.42, 0); g.add(torso);
    const arms = [-.34, .34].map(z => { const s_ = new THREE.Group(); s_.position.set(0, 1.68, z); g.add(s_); box(.16, .55, .16, body, 0, -.26, 0, s_); box(.14, .12, .14, gk ? flat("#f8fafc") : skin, 0, -.58, 0, s_); return s_; });
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(.2, 0), skin); head.position.set(0, 1.95, 0); g.add(head);
    const hr = new THREE.Mesh(new THREE.IcosahedronGeometry(.205, 0), hair); hr.scale.set(1, .55, 1); hr.position.set(-.03, 2.06, 0); g.add(hr);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(.45, 12), new THREE.MeshBasicMaterial({ color: 0x0a2a12, transparent: true, opacity: .3, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .02; g.add(blob);
    g.userData = { legs, arms };
    return g;
  }
  function build3D(canvas) {
    if (!window.THREE) return null;
    let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return null; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const night = S.night, scene = new THREE.Scene(), sky = new THREE.Color(night ? "#0c1a33" : "#7cc8f5"); scene.background = sky; scene.fog = new THREE.Fog(sky, night ? 140 : 160, night ? 380 : 420);
    scene.add(new THREE.HemisphereLight(night ? 0xdfe8ff : 0xffffff, 0x4d8a3a, night ? 1.15 : 1.05)); const sun = new THREE.DirectionalLight(0xffffff, night ? .7 : .9); sun.position.set(night ? 0 : -60, 120, night ? 0 : 80); scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), flat(night ? "#2d5a26" : "#4f9a3e")); ground.rotation.x = -Math.PI / 2; ground.position.y = -.05; scene.add(ground);
    const B = 4, K = 10, pitchTex = canvasTex((PL + 2 * B) * K, (PW + 2 * B) * K, (c, w, h) => {
      for (let i = 0; i < 18; i++) { c.fillStyle = i % 2 ? "#5cb85c" : "#52ad52"; c.fillRect(i * w / 18, 0, w / 18 + 1, h); }
      const X = x => (x + B) * K, Y = y => (y + B) * K; c.strokeStyle = "#ffffff"; c.lineWidth = 2.2;
      c.strokeRect(X(0), Y(0), PL * K, PW * K); c.beginPath(); c.moveTo(X(MID), Y(0)); c.lineTo(X(MID), Y(PW)); c.stroke();
      c.beginPath(); c.arc(X(MID), Y(PW / 2), 9.15 * K, 0, 7); c.stroke(); c.fillStyle = "#fff"; c.beginPath(); c.arc(X(MID), Y(PW / 2), 3, 0, 7); c.fill();
      [[0, 1], [PL, -1]].forEach(([x0, d]) => {
        c.strokeRect(X(d > 0 ? 0 : PL - 16.5), Y(PW / 2 - 20.16), 16.5 * K, 40.32 * K); c.strokeRect(X(d > 0 ? 0 : PL - 5.5), Y(PW / 2 - 9.16), 5.5 * K, 18.32 * K);
        c.beginPath(); c.arc(X(x0 + d * 11), Y(PW / 2), 3, 0, 7); c.fill();
        c.beginPath(); c.arc(X(x0 + d * 11), Y(PW / 2), 9.15 * K, d > 0 ? -.93 : Math.PI - .93, d > 0 ? .93 : Math.PI + .93); c.stroke();
      });
      [[0, 0], [PL, 0], [0, PW], [PL, PW]].forEach(([x, y]) => { c.beginPath(); c.arc(X(x), Y(y), K, 0, 7); c.stroke(); });
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PL + 2 * B, PW + 2 * B), new THREE.MeshLambertMaterial({ map: pitchTex })); pitch.rotation.x = -Math.PI / 2; scene.add(pitch);
    const adTex = canvasTex(1024, 64, (c, w, h) => { const cols = ["#e10600", "#16a34a", "#2563eb", "#f59e0b"]; for (let i = 0; i < 8; i++) { c.fillStyle = cols[i % 4]; c.fillRect(i * w / 8, 0, w / 8, h); c.fillStyle = "#fff"; c.font = "900 italic 30px -apple-system,Helvetica,Arial"; c.textAlign = "center"; c.fillText(i % 2 ? "CORSARO" : "PLAY ON", i * w / 8 + w / 16, 43); } });
    adTex.wrapS = THREE.RepeatWrapping;
    const crowdTex = canvasTex(512, 256, (c, w, h) => { c.fillStyle = night ? "#1e293b" : "#334155"; c.fillRect(0, 0, w, h); const cols = [S.T[0].kit[0], S.T[0].kit[1], "#f8fafc", "#facc15", "#64748b", S.T[1].kit[0]]; for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 6) { c.fillStyle = cols[(Math.random() * cols.length * (Math.random() < .55 ? .34 : 1)) | 0]; c.fillRect(x + (y / 8 % 2) * 3, y, 4, 6); } });
    crowdTex.wrapS = crowdTex.wrapT = THREE.RepeatWrapping;
    const crowds = [];
    const side = (len, cx, cz, rot, adOnly) => {
      const g = new THREE.Group(), ad = new THREE.Mesh(new THREE.BoxGeometry(len, .9, .2), new THREE.MeshBasicMaterial({ map: adTex })); ad.material.map.repeat.set(len / 60, 1); ad.position.set(0, .45, 0); g.add(ad);
      if (!adOnly) for (let r = 0; r < 3; r++) { const t = crowdTex.clone(); t.needsUpdate = true; t.repeat.set(len / 20, 1); const st = new THREE.Mesh(new THREE.BoxGeometry(len + 10, 4, 9), [flat("#475569"), flat("#475569"), new THREE.MeshLambertMaterial({ map: t }), flat("#475569"), flat("#475569"), new THREE.MeshLambertMaterial({ map: t })]); st.position.set(0, 2 + r * 4, 8 + r * 9); st.userData.y0 = st.position.y; g.add(st); crowds.push(st); }
      if (!adOnly) { const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 14, .8, 30), flat(night ? "#94a3b8" : "#e2e8f0")); roof.position.set(0, 16, 16); g.add(roof); }
      g.position.set(cx, 0, cz); g.rotation.y = rot; scene.add(g);
    };
    // the near side (where the TV camera sits) only has boards
    side(PL + 10, 0, PW / 2 + 6, 0, true); side(PL + 10, 0, -PW / 2 - 6, Math.PI); side(PW + 10, PL / 2 + 6, 0, Math.PI / 2); side(PW + 10, -PL / 2 - 6, 0, -Math.PI / 2);
    // floodlight towers
    const lampM = new THREE.MeshBasicMaterial({ color: night ? 0xfffbe6 : 0xe2e8f0 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c]) => { const t = new THREE.Group(); const pole = new THREE.Mesh(new THREE.BoxGeometry(1, 38, 1), flat("#94a3b8")); pole.position.y = 19; t.add(pole); const head = new THREE.Mesh(new THREE.BoxGeometry(7, 4.5, .6), lampM); head.position.set(0, 38, 0); head.rotation.y = Math.atan2(-a, -c); t.add(head); t.position.set(a * (PL / 2 + 16), 0, c * (PW / 2 + 16)); scene.add(t); });
    if (night) { const glow = new THREE.Mesh(new THREE.PlaneGeometry(PL + 20, PW + 20), new THREE.MeshBasicMaterial({ color: 0xfff7d6, transparent: true, opacity: .06, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = .05; scene.add(glow); }
    const white = flat("#ffffff"), nets = [];
    [-1, 1].forEach(s => {
      const gx = s * PL / 2, g = new THREE.Group();
      [-GW / 2, GW / 2].forEach(z => { const post = new THREE.Mesh(new THREE.BoxGeometry(.14, GH, .14), white); post.position.set(gx, GH / 2, z); g.add(post); });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, GW + .14), white); bar.position.set(gx, GH, 0); g.add(bar);
      const pts = [], D = 2.2;
      for (let z = -GW / 2; z <= GW / 2 + .01; z += .35) pts.push(gx, GH, z, gx + s * D, GH * .8, z, gx + s * D, GH * .8, z, gx + s * D, 0, z);
      for (let y = 0; y <= GH * .8; y += .35) pts.push(gx + s * D, y, -GW / 2, gx + s * D, y, GW / 2);
      for (let d = 0; d <= D + .01; d += .35) pts.push(gx + s * d, 0, -GW / 2, gx + s * d, GH - (GH * .2) * d / D, -GW / 2, gx + s * d, 0, GW / 2, gx + s * d, GH - (GH * .2) * d / D, GW / 2);
      const ng = new THREE.BufferGeometry(); ng.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const net = new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 })); const pivot = new THREE.Group(); pivot.position.x = gx; net.position.x = -gx; pivot.add(net); g.add(pivot); nets.push({ pivot, s });
      scene.add(g);
    });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c]) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.5, 5), white); f.position.set(a * PL / 2, .75, c * PW / 2); scene.add(f); const fl = new THREE.Mesh(new THREE.PlaneGeometry(.45, .3), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })); fl.position.set(a * PL / 2 + .22, 1.35, c * PW / 2); scene.add(fl); });
    const meshes = S.everyone.map(p => { const T = S.T[p.t], m = makePlayer(p, p.gk ? T.gk : T.kit[0], p.gk ? "#111827" : T.kit[1], p.gk); scene.add(m); return m; });
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
    const bshadow = new THREE.Mesh(new THREE.CircleGeometry(.25, 10), new THREE.MeshBasicMaterial({ color: 0x062010, transparent: true, opacity: .35, depthWrite: false })); bshadow.rotation.x = -Math.PI / 2; scene.add(ball, bshadow);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.62, .85, 24), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .04; scene.add(ring);
    const camera = new THREE.PerspectiveCamera(42, 1, .5, 900);
    return { renderer, scene, camera, meshes, ball, bshadow, ring, nets, crowds, cam: { x: 0, z: 0 } };
  }
  function render3D(V, W, H) {
    const { renderer, camera } = V, rp = S.phase === "replay" && S.rp;
    const fr = rp ? rp.f[Math.min(rp.f.length - 1, Math.floor(rp.t * 30))] : null;
    if (!V.P) { renderer.setSize(W, H, false); camera.aspect = W / H; }
    const now = performance.now(), fdt = Math.min(.05, (now - (V.lastT || now)) / 1000); V.lastT = now;
    S.everyone.forEach((p, i) => {
      const m = V.meshes[i];
      if (V.real) { V.posePlayer(V, i, p, fr, fdt); return; }
      let x = p.x, y = p.y, h = p.h, leg = p.leg, st = p.off ? 1 : p.slide > 0 ? 2 : 0, s = hyp(p.vx, p.vy);
      if (fr) { x = fr[i * 5]; y = fr[i * 5 + 1]; h = fr[i * 5 + 2]; leg = fr[i * 5 + 3]; st = fr[i * 5 + 4]; s = 5; }
      m.visible = st !== 1;
      const sw = Math.sin(leg) * Math.min(.75, s * .12);
      m.position.set(x - MID, st === 2 ? .3 : 0, y - PW / 2); m.rotation.y = -h;
      m.userData.legs[0].rotation.z = sw; m.userData.legs[1].rotation.z = -sw;
      if (p.cele && !fr) { m.userData.arms[0].rotation.set(2.6, 0, 0); m.userData.arms[1].rotation.set(-2.6, 0, 0); }
      else { m.userData.arms[0].rotation.set(0, 0, -sw * .8); m.userData.arms[1].rotation.set(0, 0, sw * .8); }
      m.rotation.z = st === 2 ? 1.2 : p.stun > 0 && !fr ? -.5 : 0;
      if (p.gk && p.dive > 0 && !fr) { m.rotation.x = Math.sign(p.vy || 1) * 1.1 * Math.min(1, p.dive); p.dive -= .03; } else m.rotation.x = 0;
    });
    const n = S.everyone.length * 5, bx = fr ? fr[n] : S.ball.x, by = fr ? fr[n + 1] : S.ball.y, bz = fr ? fr[n + 2] : S.ball.z;
    V.ball.position.set(bx - MID, (V.real ? .13 : .22) + bz, by - PW / 2); V.ball.rotation.z = -S.ball.spin; V.bshadow.position.set(bx - MID, .03, by - PW / 2);
    // the net billows after a goal, and the crowd bounces
    V.nets.forEach(nt => { const tt = S.time - (S.netHit || -9), k = tt < 1.2 && nt.s === S.netSide ? Math.sin(tt * 14) * .14 * (1.2 - tt) : 0; nt.pivot.scale.x = 1 + k; });
    V.crowds.forEach((c, i) => { c.position.y = c.userData.y0 + (S.phase === "goal" ? Math.abs(Math.sin(S.time * 9 + i)) * .35 : 0); });
    const c = S.ctrl; V.ring.visible = !!c && S.phase !== "ft" && !fr;
    if (c) { V.ring.position.x = c.x - MID; V.ring.position.z = c.y - PW / 2; }
    const lx = bx - MID, lz = by - PW / 2;
    V.cam.x += (U.clamp(lx, -40, 40) - V.cam.x) * (fr ? .2 : .06); V.cam.z += (lz - V.cam.z) * (fr ? .2 : .06);
    if (fr) { // replay: low, from beside the goal
      const s = S.netSide || 1; camera.fov = 40;
      camera.position.set(s * (PL / 2 + 7), 4, (lz >= 0 ? -1 : 1) * 15 + lz * .5); camera.lookAt(lx, 1, lz);
    } else if (S.view === "goal") {
      const d = dir(S.mine), tx = V.cam.x - d * 26; camera.fov = 55;
      camera.position.set(tx, 15, V.cam.z * .7); camera.lookAt(V.cam.x + d * 6, 0, V.cam.z * .9);
    } else if (V.real) { camera.fov = 30; camera.position.set(V.cam.x * .9, 22, PW / 2 + 38); camera.lookAt(V.cam.x, 0, V.cam.z * .6 + 1); }
    else { camera.fov = 40; camera.position.set(V.cam.x * .92, 21, PW / 2 + 27); camera.lookAt(V.cam.x, 0, V.cam.z * .55 + 2); }
    if (V.camHook) V.camHook(camera);
    camera.updateProjectionMatrix();
    if (V.P) { V.extra(V, fdt); V.P.render(V.scene, camera, W, H); } else renderer.render(V.scene, camera);
    // the name tag (stamina, shot power) above your player
    const tag = $("pmTag");
    if (tag) {
      if (c && !fr && S.phase !== "ft" && S.phase !== "ready") {
        const v = new THREE.Vector3(c.x - MID, 2.55, c.y - PW / 2).project(camera);
        tag.style.display = v.z < 1 ? "block" : "none"; tag.style.left = ((v.x + 1) / 2 * W) + "px"; tag.style.top = ((1 - v.y) / 2 * H) + "px";
        tag.querySelector("b").textContent = c.short; const si = tag.querySelector(".st i"); si.style.width = Math.round(c.sta * 100) + "%"; si.style.background = c.sta > .45 ? "#4ade80" : "#f59e0b";
        const pw = tag.querySelector(".pw"); pw.style.display = S.charge != null ? "block" : "none"; if (S.charge != null) pw.firstChild.style.width = (S.charge * 100) + "%";
      } else tag.style.display = "none";
    }
  }
  // ---------- Ultra graphics: a real stadium, motion-captured players, sun or floodlights ----------
  function build3DReal(canvas) {
    const RR = GP.Real, night = S.night, P = RR.renderer(canvas, { bloom: night ? .5 : .16, threshold: night ? .8 : .93, vignette: .28, exposure: night ? .9 : .78 });
    if (!P) return null;
    const scene = new THREE.Scene(), std = o => new THREE.MeshStandardMaterial(o);
    RR.sky(scene, P.renderer, { night, elev: 36, azim: 210, radius: 850 });
    scene.fog = new THREE.Fog(night ? 0x0b1326 : 0xa9c9e6, 520, 1500);
    scene.add(new THREE.HemisphereLight(night ? 0xc9d8ff : 0xe3f1ff, 0x3d5a2c, night ? .8 : .35));
    const ultra = RR.mode() !== "high";
    if (night) {
      // four floodlight banks: one casts the shadows, the rest fill in
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c], i) => { const l = new THREE.DirectionalLight(0xfff6e8, i ? .75 : 1.5); l.position.set(a * 70, 60, c * 55); if (!i) { l.castShadow = true; Object.assign(l.shadow.camera, { left: -70, right: 70, top: 50, bottom: -50, near: 1, far: 250 }); l.shadow.mapSize.set(ultra ? 4096 : 2048, ultra ? 4096 : 2048); l.shadow.bias = -.0003; l.shadow.normalBias = .02; } scene.add(l); });
    } else {
      const sun = RR.sunLight(scene, new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(54), THREE.MathUtils.degToRad(210)), { intensity: 2.7, size: 70, map: ultra ? 4096 : 2048 });
      sun.target.position.set(0, 0, 0); sun.shadow.camera.far = 500;
    }
    // the pitch: mown stripes, fine grass and the markings painted into one big texture (20 px per metre)
    const B = 6, K = 20, pc = document.createElement("canvas"); pc.width = (PL + 2 * B) * K; pc.height = (PW + 2 * B) * K;
    { const c = pc.getContext("2d"), w = pc.width, h = pc.height;
      for (let i = 0; i < 22; i++) { c.fillStyle = i % 2 ? "#4d8f3a" : "#5a9c42"; c.fillRect(i * w / 22, 0, w / 22 + 1, h); }
      const im = c.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 22 + Math.sin(i * .0007) * 3; d[i] += n * .6; d[i + 1] += n; d[i + 2] += n * .4; } c.putImageData(im, 0, 0);
      const X = x => (x + B) * K, Y = y => (y + B) * K; c.strokeStyle = "rgba(245,247,240,.95)"; c.lineWidth = .12 * K; c.lineJoin = "round";
      c.strokeRect(X(0), Y(0), PL * K, PW * K); c.beginPath(); c.moveTo(X(MID), Y(0)); c.lineTo(X(MID), Y(PW)); c.stroke();
      c.beginPath(); c.arc(X(MID), Y(PW / 2), 9.15 * K, 0, 7); c.stroke(); c.fillStyle = "#f5f7f0"; c.beginPath(); c.arc(X(MID), Y(PW / 2), .2 * K, 0, 7); c.fill();
      [[0, 1], [PL, -1]].forEach(([x0, dd]) => {
        c.strokeRect(X(dd > 0 ? 0 : PL - 16.5), Y(PW / 2 - 20.16), 16.5 * K, 40.32 * K); c.strokeRect(X(dd > 0 ? 0 : PL - 5.5), Y(PW / 2 - 9.16), 5.5 * K, 18.32 * K);
        c.beginPath(); c.arc(X(x0 + dd * 11), Y(PW / 2), .2 * K, 0, 7); c.fill();
        c.beginPath(); c.arc(X(x0 + dd * 11), Y(PW / 2), 9.15 * K, dd > 0 ? -.93 : Math.PI - .93, dd > 0 ? .93 : Math.PI + .93); c.stroke();
      });
      [[0, 0], [PL, 0], [0, PW], [PL, PW]].forEach(([x, y]) => { c.beginPath(); c.arc(X(x), Y(y), K, 0, 7); c.stroke(); }); }
    const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8;
    const gn = RR.grass().normal.clone(); gn.needsUpdate = true; gn.repeat.set(60, 40);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PL + 2 * B, PW + 2 * B), std({ map: pt, normalMap: gn, roughness: .95, normalScale: new THREE.Vector2(.5, .5) }));
    pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(PL + 40, PW + 40), std({ color: 0x3f7a33, roughness: 1 })); apron.rotation.x = -Math.PI / 2; apron.position.y = -.02; apron.receiveShadow = true; scene.add(apron);
    // LED advertising boards (they glow under the lights)
    const adC = document.createElement("canvas"); adC.width = 2048; adC.height = 64;
    { const c = adC.getContext("2d"); const cols = ["#e10600", "#0ea5e9", "#16a34a", "#f59e0b", "#7c3aed", "#0f172a"]; for (let i = 0; i < 12; i++) { c.fillStyle = cols[i % 6]; c.fillRect(i * 2048 / 12, 0, 2048 / 12, 64); c.fillStyle = "#fff"; c.font = "900 italic 30px -apple-system,Helvetica,Arial"; c.textAlign = "center"; c.fillText(["CORSARO", "PLAY ON", "NIGHT FOOTBALL", "MATCHDAY", "GOAL!", "SUPPORT LOCAL"][i % 6], i * 2048 / 12 + 2048 / 24, 43); } }
    const adT = new THREE.CanvasTexture(adC); adT.colorSpace = THREE.SRGBColorSpace; adT.wrapS = THREE.RepeatWrapping;
    const adM = std({ map: adT, emissiveMap: adT, emissive: 0xffffff, emissiveIntensity: night ? 1.3 : .5, roughness: .4 });
    const board = (len, x, z, rot) => { const t = adT.clone(); t.needsUpdate = true; t.repeat.set(len / 70, 1); const m = new THREE.Mesh(new THREE.BoxGeometry(len, .95, .15), [std({ color: 0x111 }), std({ color: 0x111 }), std({ color: 0x111 }), std({ color: 0x111 }), Object.assign(adM.clone(), { map: t, emissiveMap: t }), std({ color: 0x111 })]); m.position.set(x, .475, z); m.rotation.y = rot; m.castShadow = true; scene.add(m); return t; };
    const adTs = [board(PL + 6, 0, -PW / 2 - 4.5, 0), board(PL + 6, 0, PW / 2 + 4.5, Math.PI), board(PW, -PL / 2 - 5, 0, Math.PI / 2), board(PW, PL / 2 + 5, 0, -Math.PI / 2)];
    // the bowl: two tiers of seats with fans on three sides, a lower tier behind the TV camera, a roof with a light strip
    const seatM = std({ color: S.T[0].kit[0], roughness: .7 }), concM = std({ color: night ? 0x7b8494 : 0x9aa3ad, roughness: .9 }), roofM = std({ color: 0xe5e9ef, roughness: .5, metalness: .3 });
    const rows = [], stands = new THREE.Group(); scene.add(stands);
    const tier = (len, dist, rot, r0, nRows, y0, back) => {
      const g = new THREE.Group(); g.rotation.y = rot; stands.add(g);
      for (let r = 0; r < nRows; r++) {
        const y = y0 + r * .42, z = dist + r * .82, step = new THREE.Mesh(new THREE.BoxGeometry(len + r * 1.2, .42, .82), r % 2 ? seatM : concM); step.position.set(0, y - .21, z); step.receiveShadow = true; g.add(step);
        if (r % 1 === 0) { g.updateMatrixWorld(); const a = new THREE.Vector3(-len / 2 + .4, y, z - .1).applyMatrix4(g.matrixWorld), b = new THREE.Vector3(len / 2 - .4, y, z - .1).applyMatrix4(g.matrixWorld); rows.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, y, face: rot + Math.PI }); }
      }
      if (back) { const w = new THREE.Mesh(new THREE.BoxGeometry(len + nRows * 1.2, 4, .5), concM); w.position.set(0, y0 + nRows * .42 + 1.6, dist + nRows * .82); g.add(w); }
      return g;
    };
    const stand = (len, dist, rot, roof) => {
      tier(len, dist, rot, 0, 22, .6, false); const up = tier(len + 10, dist + 22 * .82 + 3, rot, 22, 18, 13, true);
      if (roof) { const g = new THREE.Group(); g.rotation.y = rot; stands.add(g); const rf = new THREE.Mesh(new THREE.BoxGeometry(len + 40, .6, 34), roofM); rf.position.set(0, 32, dist + 22); rf.rotation.x = .08; rf.castShadow = true; g.add(rf);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(len + 36, .5, .6), new THREE.MeshBasicMaterial({ color: night ? 0xfff3da : 0xd8dee8, toneMapped: !night })); strip.position.set(0, 30.2, dist + 5.5); g.add(strip);
        for (let x = -len / 2; x <= len / 2; x += len / 5) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 32, 8), roofM); c.position.set(x, 16, dist + 38); g.add(c); } }
      return up;
    };
    stand(PL + 10, PW / 2 + 9, Math.PI, true); stand(PW + 4, PL / 2 + 11, -Math.PI / 2, true); stand(PW + 4, PL / 2 + 11, Math.PI / 2, true);
    tier(PL + 10, PW / 2 + 9, 0, 0, 10, .6, true); // near side, below the camera
    // corners filled in
    [[-1, -1], [1, -1]].forEach(([a, c]) => { const blk = new THREE.Mesh(new THREE.BoxGeometry(30, 26, 30), concM); blk.position.set(a * (PL / 2 + 26), 13, c * (PW / 2 + 26)); scene.add(blk); });
    const crowd = RR.crowd(rows, { gap: .62, empty: .04 }); scene.add(crowd);
    // dugouts
    [-12, 12].forEach(x => { const d = new THREE.Group(); d.position.set(x, 0, PW / 2 + 6.5); scene.add(d); const base = new THREE.Mesh(new THREE.BoxGeometry(9, .5, 2.4), concM); base.position.y = .25; d.add(base); const cover = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 9, 16, 1, true, 0, Math.PI), new THREE.MeshPhysicalMaterial({ color: 0xbfd4e6, transparent: true, opacity: .35, roughness: .05, side: THREE.DoubleSide })); cover.rotation.z = Math.PI / 2; cover.position.y = .9; d.add(cover); });
    // goals: round posts, a real net
    const postM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .25, clearcoat: .6 }), nets = [];
    const netC = document.createElement("canvas"); netC.width = netC.height = 64; { const c = netC.getContext("2d"); c.strokeStyle = "rgba(245,245,245,.95)"; c.lineWidth = 3; for (let i = 0; i <= 64; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(64, i); c.stroke(); } }
    const netT = new THREE.CanvasTexture(netC); netT.wrapS = netT.wrapT = THREE.RepeatWrapping;
    [-1, 1].forEach(s => {
      const gx = s * PL / 2, g = new THREE.Group(); scene.add(g);
      [-GW / 2, GW / 2].forEach(z => { const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, GH, 16), postM); post.position.set(gx, GH / 2, z); post.castShadow = true; g.add(post); });
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, GW + .12, 16), postM); bar.rotation.x = Math.PI / 2; bar.position.set(gx, GH, 0); bar.castShadow = true; g.add(bar);
      const pivot = new THREE.Group(); pivot.position.x = gx; g.add(pivot);
      const D = 2.2, mk = (w, h, tx, ty) => { const t = netT.clone(); t.needsUpdate = true; t.repeat.set(tx, ty); return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .3, side: THREE.DoubleSide, roughness: .8 }); };
      const back = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH * .85), mk(GW, GH, GW / .16, GH / .16)); back.position.set(s * D, GH * .42, 0); back.rotation.y = Math.PI / 2; pivot.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(D, GW), mk(D, GW, D / .16, GW / .16)); top.position.set(s * D / 2, GH - .15, 0); top.rotation.set(-Math.PI / 2, 0, -s * .09); pivot.add(top);
      [-1, 1].forEach(zz => { const sd = new THREE.Mesh(new THREE.PlaneGeometry(D, GH), mk(D, GH, D / .16, GH / .16)); sd.position.set(s * D / 2, GH / 2, zz * GW / 2); pivot.add(sd); });
      nets.push({ pivot, s });
    });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c]) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.5, 6), std({ color: 0xfafafa })); f.position.set(a * PL / 2, .75, c * PW / 2); scene.add(f); const fl = new THREE.Mesh(new THREE.PlaneGeometry(.45, .3), std({ color: 0xfacc15, side: THREE.DoubleSide })); fl.position.set(a * PL / 2 + .22, 1.35, c * PW / 2); scene.add(fl); });
    // floodlight banks on masts at the corners
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c]) => { const t = new THREE.Group(); t.position.set(a * (PL / 2 + 30), 0, c * (PW / 2 + 30)); scene.add(t); const mast = new THREE.Mesh(new THREE.CylinderGeometry(.6, .9, 48, 10), roofM); mast.position.y = 24; t.add(mast); const head = new THREE.Mesh(new THREE.BoxGeometry(9, 5, .8), new THREE.MeshBasicMaterial({ color: night ? 0xfffbea : 0xcfd6df, toneMapped: !night })); head.position.y = 49; t.add(head); head.lookAt(0, 0, 0); });
    // players and ball
    const players = S.everyone.map(p => { const T = S.T[p.t], kit = p.gk ? { shirt: T.gk, shorts: "#111827", socks: T.gk, gk: true } : { shirt: T.kit[0], shorts: T.kit[1], socks: T.kit[0] }; const P_ = RR.player(p, kit); scene.add(P_.root); return P_; });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.13, 24, 16), std({ map: RR.ballTex(), roughness: .35 })); ball.castShadow = true;
    const bshadow = new THREE.Mesh(new THREE.CircleGeometry(.18, 16), new THREE.MeshBasicMaterial({ map: RR.blobTex(), transparent: true, depthWrite: false, opacity: .6 })); bshadow.rotation.x = -Math.PI / 2; scene.add(ball, bshadow);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.55, .72, 32), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: .9, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; scene.add(ring);
    const camera = new THREE.PerspectiveCamera(30, 1, .5, 1200);
    return { real: true, P, renderer: P.renderer, scene, camera, meshes: players, players, ball, bshadow, ring, nets, crowds: [], crowd, adTs, cam: { x: 0, z: 0 }, posePlayer: posePlayerReal, extra: extraReal };
  }
  function posePlayerReal(V, i, p, fr, dt) {
    const P_ = V.players[i];
    let x = p.x, y = p.y, h = p.h, st = p.off ? 1 : p.slide > 0 ? 2 : 0, s = hyp(p.vx, p.vy);
    if (fr) { x = fr[i * 5]; y = fr[i * 5 + 1]; h = fr[i * 5 + 2]; st = fr[i * 5 + 4]; const pf = S.rp.f[Math.max(0, Math.floor(S.rp.t * 30) - 1)]; s = pf ? hyp(x - pf[i * 5], y - pf[i * 5 + 1]) * 30 : 0; dt *= .5; }
    P_.root.visible = st !== 1; if (st === 1) return;
    P_.root.position.set(x - MID, 0, y - PW / 2); P_.root.rotation.y = Math.PI / 2 - h;
    GP.Real.animate(P_, st === 2 ? 0 : s, dt);
    const b = P_.bones, body = P_.body;
    body.rotation.set(0, 0, 0); body.position.y = 0;
    if (!fr) {
      // a kick: swing the right leg through
      const kt = S.time - (p.kickT || -9); if (kt < .35 && b.rLeg) { const k = Math.sin(kt / .35 * Math.PI); b.rLeg.rotation.x -= k * 1.1; if (b.rKnee) b.rKnee.rotation.x += k * .5; }
      if (st === 2) { body.rotation.x = -1.15; body.position.y = .25; if (b.rLeg) b.rLeg.rotation.x -= 1.2; }        // sliding in
      else if (p.stun > 0) body.rotation.x = .35 * Math.min(1, p.stun * 2);                                         // stumbling
      if (p.gk && p.dive > 0) { body.rotation.z = Math.sign(p.vy || 1) * (p.t === 0 ? 1 : -1) * 1.25 * Math.min(1, p.dive); body.position.y = .5 * Math.min(1, p.dive); p.dive -= .025; }
      if (p.cele) { if (b.lArm) b.lArm.rotation.z -= 1.9; if (b.rArm) b.rArm.rotation.z += 1.9; }
    }
  }
  function extraReal(V, dt) {
    V.crowd.userData.uni.uT.value = S.time; V.crowd.userData.uni.uAmp.value = S.phase === "goal" || S.phase === "replay" ? .32 : S.shot ? .1 : .03;
    V.adTs.forEach(t => { t.offset.x = (t.offset.x + dt * .04) % 1; });
    V.P.fx.uniforms.uBlur.value = 0;
  }

  function draw2D(cv) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min(W / (PL + 8), H / (PW + 8)), ox = (W - PL * s) / 2, oy = (H - PW * s) / 2;
    ctx.fillStyle = "#4f9a3e"; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = i % 2 ? "#5cb85c" : "#52ad52"; ctx.fillRect(ox + i * PL * s / 18, oy, PL * s / 18 + 1, PW * s); }
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(ox, oy, PL * s, PW * s); ctx.beginPath(); ctx.moveTo(ox + MID * s, oy); ctx.lineTo(ox + MID * s, oy + PW * s); ctx.stroke();
    ctx.beginPath(); ctx.arc(ox + MID * s, oy + PW / 2 * s, 9.15 * s, 0, 7); ctx.stroke();
    [0, PL].forEach(x => { ctx.strokeRect(ox + (x ? PL - 16.5 : 0) * s, oy + (PW / 2 - 20.16) * s, 16.5 * s, 40.32 * s); ctx.fillStyle = "#fff"; ctx.fillRect(ox + (x ? PL : -1.5) * s, oy + (PW / 2 - GW / 2) * s, 1.5 * s, GW * s); });
    S.all.forEach(p => { ctx.beginPath(); ctx.arc(ox + p.x * s, oy + p.y * s, Math.max(5, s * .9), 0, 7); ctx.fillStyle = p.gk ? S.T[p.t].gk : S.T[p.t].kit[0]; ctx.fill(); ctx.lineWidth = p === S.ctrl ? 3 : 1.2; ctx.strokeStyle = p === S.ctrl ? "#facc15" : "rgba(0,0,0,.5)"; ctx.stroke(); });
    const b = S.ball; ctx.beginPath(); ctx.arc(ox + b.x * s, oy + b.y * s, Math.max(3, s * .4) + b.z * .8, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#111"; ctx.lineWidth = 1; ctx.stroke();
  }
  function radar(cv) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const sx = (W - 12) / PL, sy = (H - 12) / PW, X = x => 6 + x * sx, Y = y => 6 + y * sy;
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1; ctx.strokeRect(X(0), Y(0), PL * sx, PW * sy); ctx.beginPath(); ctx.moveTo(X(MID), Y(0)); ctx.lineTo(X(MID), Y(PW)); ctx.stroke();
    S.all.forEach(p => { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p === S.ctrl ? 4.2 : 3, 0, 7); ctx.fillStyle = S.T[p.t].kit[0]; ctx.fill(); ctx.lineWidth = p === S.ctrl ? 2 : 1; ctx.strokeStyle = p === S.ctrl ? "#facc15" : "rgba(0,0,0,.6)"; ctx.stroke(); });
    ctx.beginPath(); ctx.arc(X(S.ball.x), Y(S.ball.y), 2.6, 0, 7); ctx.fillStyle = "#fff"; ctx.fill();
  }

  // ---------- sound ----------
  function audioOn() {
    if (S.au || S.muted) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)(), out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination);
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const crowd = ac.createBufferSource(); crowd.buffer = buf; crowd.loop = true; const lp = ac.createBiquadFilter(); lp.type = "bandpass"; lp.frequency.value = 700; lp.Q.value = .6; const cg = ac.createGain(); cg.gain.value = .05;
      crowd.connect(lp); lp.connect(cg); cg.connect(out); crowd.start();
      S.au = { ac, out, cg, buf };
    } catch (e) { S.au = null; }
  }
  function sfx(kind, k) {
    const A = S && S.au; if (!A || S.muted) return; const ac = A.ac, t = ac.currentTime;
    if (kind === "kick") { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(50, t + .12); g.gain.setValueAtTime(.35 * (k || .5), t); g.gain.exponentialRampToValueAtTime(.001, t + .14); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + .15); }
    if (kind === "whistle") { for (let i = 0; i < (k || 1); i++) { const o = ac.createOscillator(), g = ac.createGain(), s = t + i * .35; o.frequency.value = 2900; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.12, s + .02); g.gain.setValueAtTime(.12, s + (i === k - 1 ? .5 : .2)); g.gain.linearRampToValueAtTime(0, s + (i === k - 1 ? .55 : .25)); o.connect(g); g.connect(A.out); o.start(s); o.stop(s + .6); } }
    if (kind === "crowd") { A.cg.gain.cancelScheduledValues(t); A.cg.gain.setValueAtTime(A.cg.gain.value, t); A.cg.gain.linearRampToValueAtTime(.05 + .2 * k, t + .3); A.cg.gain.linearRampToValueAtTime(.05, t + 1.2 + 2 * k); }
  }

  // ---------- HUD ----------
  const $ = id => document.getElementById(id);
  function centre(html) { const el = $("pmCenter"); if (el) { el.innerHTML = html; el.style.display = html ? "flex" : "none"; } }
  function banner(txt) { const el = $("pmBanner"); if (el) { el.textContent = txt; el.className = "pm-banner" + (txt ? " show" : ""); } }
  function toast(txt, cls, secs) { S.flash = { txt, cls: cls || "", until: S.time + (secs || 2) }; }
  function comm(txt) { S.cap = { txt, until: S.time + 3.2 }; }
  function hud() {
    if (!$("pmClock")) return;
    const min = Math.min(90, Math.floor(S.playT / (S.mins * 60) * 90));
    $("pmClock").textContent = S.phase === "ft" ? "FT" : S.phase === "ht" ? "HT" : String(min).padStart(2, "0") + ":" + String(Math.floor(((S.playT / (S.mins * 60) * 90) % 1) * 60)).padStart(2, "0");
    $("pmScore").textContent = S.score[0] + " – " + S.score[1];
    $("pmRed0").textContent = "▮".repeat(S.stats.rc[0]); $("pmRed1").textContent = "▮".repeat(S.stats.rc[1]);
    const c = S.ctrl, b = S.ball;
    $("pmWho").innerHTML = c ? `<span style="color:#facc15">●</span> ${U.esc(c.n)} <span style="opacity:.7">#${c.num} ${c.pos} · ${Math.round(c.o)}</span>${S.phase === "kick" && S.setTeam === S.mine ? " · <b>Space</b> to kick off" : S.phase === "set" && S.setTeam === S.mine && b.owner === c ? S.set === "pen" ? " · aim ↑↓ · hold <b>K</b> to shoot" : S.set === "fk" ? " · <b>Space</b> pass · <b>I</b> cross · <b>K</b>/<b>O</b> shoot" : " · <b>Space</b> to take it" : ""}` : "";
    const t = $("pmToast"); if (S.flash) { t.textContent = S.flash.txt; t.className = "pt-toast show " + S.flash.cls; } else t.className = "pt-toast";
    const cp = $("pmCap"); if (S.cap && S.cap.until > S.time) { if (cp.dataset.t !== S.cap.txt) { cp.innerHTML = `<b>🎙</b> ${U.esc(S.cap.txt)}`; cp.dataset.t = S.cap.txt; } cp.className = "pm-cap show"; } else cp.className = "pm-cap";
    radar($("pmRadar"));
  }

  // ---------- input (keyboard and controller share these actions) ----------
  function press(a) {
    if (!S) return;
    if (a === "start") { if (S.phase === "ready") begin(); else if (S.phase === "replay") endReplay(); return; }
    if (a === "pause") { if (S.phase !== "ready") { S.paused = !S.paused; banner(S.paused ? "Paused" : ""); } return; }
    if (a === "cam") { S.view = S.view === "tv" ? "goal" : "tv"; syncBar(); return; }
    if (S.phase === "replay" && (a === "pass" || a === "shoot")) { endReplay(); return; }
    if (S.paused || S.phase === "ft" || S.phase === "goal" || S.phase === "ht" || S.phase === "ready" || S.phase === "replay") return;
    const c = S.ctrl, b = S.ball, has = c && b.owner === c;
    if (a === "pass") {
      if (has && S.set === "pen") { penShot(c, (S.u[1] || 0) * 2.8, .65); return; }
      if (has) passDir(c, S.u[0], S.u[1], false);
      else if (b.owner && b.owner.t !== S.mine && c && hyp(b.owner.x - c.x, b.owner.y - c.y) < 2.3) { c.vx += Math.cos(c.h) * 3; c.vy += Math.sin(c.h) * 3; tackle(c, b.owner, true); }
    }
    if (a === "through" && has && S.set !== "pen") passDir(c, S.u[0], S.u[1], true);
    if (a === "lob" && has && S.set !== "pen") passDir(c, S.u[0], S.u[1], false, true);
    if (a === "shoot" || a === "finesse") {
      if (has || (!b.owner && c && hyp(b.x - c.x, b.y - c.y) < 1.6)) { if (S.phase === "play" || (S.phase === "set" && (S.set === "fk" || S.set === "pen"))) { S.charge = 0; S.finesse = a === "finesse"; } }
      else if (a === "shoot" && b.owner && b.owner.t !== S.mine && c && hyp(b.owner.x - c.x, b.owner.y - c.y) < 4.5 && c.slide <= 0 && c.tkCd <= 0) { // slide tackle
        c.h = Math.atan2(b.owner.y - c.y, b.owner.x - c.x); c.slide = .7; c.vx = Math.cos(c.h) * 9; c.vy = Math.sin(c.h) * 9;
      }
    }
    if (a === "switch") { if (!(b.owner && b.owner.t === S.mine)) switchCtrl(S.ctrl); }
    if (a === "skill" && has && S.phase === "play" && !(S.skillCd > S.time)) {
      S.skillCd = S.time + 1.2;
      const [o, od] = nearestTo(S.teams[1 - S.mine], c.x, c.y);
      if (o && od < 3.5 && Math.random() < .4 + (c.o - o.o) * .02) { o.stun = .8; S.burst = S.time + .8; toast("Step-over!", "good", 1.2); comm(`Lovely skill from ${c.short}!`); }
      else if (o && od < 2 && Math.random() < .3) { const bl = S.ball; bl.owner = null; bl.vx = Math.cos(c.h) * 3; bl.vy = Math.sin(c.h) * 3; c.cd = .5; toast("Lost it on the skill", "bad", 1.2); }
      else { S.burst = S.time + .5; toast("Step-over", "", 1); }
    }
  }
  function release(a) {
    if (!S || (a !== "shoot" && a !== "finesse") || S.charge == null) return;
    const c = S.ctrl, b = S.ball, pw = Math.max(.15, S.charge), fin = S.finesse; S.charge = null;
    if (!c || S.paused) return;
    const aim = S.view === "goal" ? S.u[0] * dir(S.mine) : S.u[1], aimY = aim * 2.8 + U.gauss() * .4;
    if (b.owner === c) {
      if (S.set === "pen") return penShot(c, aimY, pw);
      if (S.phase === "set" && S.set !== "fk") return;
      shoot(c, aimY, pw, fin);
    } else if (!b.owner && hyp(b.x - c.x, b.y - c.y) < 1.6 && b.z < 1.8 && c.cd <= 0) { give(c); shoot(c, aimY, pw, fin); toast("Volley!"); }
  }
  const KEYACT = { Space: "pass", KeyJ: "pass", KeyK: "shoot", KeyO: "finesse", KeyL: "through", KeyI: "lob", KeyQ: "switch", Tab: "switch", KeyF: "skill", KeyP: "pause", KeyC: "cam" };
  document.addEventListener("keydown", e => {
    if (!S) return;
    const k = KEY[e.code]; if (k) { keys[k] = true; e.preventDefault(); }
    if (e.repeat) return;
    if (S.phase === "ready" && (e.code === "Space" || e.code === "Enter")) { e.preventDefault(); press("start"); return; }
    if (e.code === "KeyM") { S.muted = !S.muted; if (S.au) S.au.out.gain.value = S.muted ? 0 : .5; return; }
    if (KEYACT[e.code]) { e.preventDefault(); press(KEYACT[e.code]); }
  });
  document.addEventListener("keyup", e => {
    if (!S) return; const k = KEY[e.code]; if (k) { keys[k] = false; e.preventDefault(); }
    if (KEYACT[e.code]) release(KEYACT[e.code]);
  });
  // controller, FC layout on an Xbox pad: A pass/tackle, B shoot/slide, X cross, Y through, LB switch, RB finesse, RT sprint, LT jockey, R3 skill, Menu pause, View camera
  const PADMAP = { 0: "pass", 1: "shoot", 2: "lob", 3: "through", 4: "switch", 5: "finesse", 11: "skill", 9: "pause", 8: "cam" };
  function pollPad() {
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!gp) { S.pad = null; return; }
    const dz = v => Math.abs(v) < .15 ? 0 : v;
    S.pad = { x: dz(gp.axes[0] || 0), y: dz(gp.axes[1] || 0), sprint: !!(gp.buttons[7] && gp.buttons[7].value > .3), jockey: !!(gp.buttons[6] && gp.buttons[6].value > .3) };
    Object.entries(PADMAP).forEach(([i, a]) => { const on = !!(gp.buttons[i] && gp.buttons[i].pressed); if (on && !padPrev[i]) { audioOn(); press(S.phase === "ready" && a === "pass" ? "start" : a); } if (!on && padPrev[i]) release(a); padPrev[i] = on; });
  }
  function syncBar() { const el = document.querySelector('[data-a="pm:view"]'); if (el) el.textContent = `C · ${S.view === "tv" ? "Behind-goal cam" : "TV cam"}`; }

  // ---------- the match ----------
  // opts: {home:{n, kit:[shirt, shorts], gk, players:[{id, n, pos, px, py, o}]}, away:{…}, mine: 0|1, diff, mins, comp, night, onDone(res)}
  function match(opts) {
    stop();
    S = { opts, T: [opts.home, opts.away], mine: opts.mine, D: DIFF[opts.diff] || DIFF.normal, mins: opts.mins || 6, half: 1, time: 0, playT: 0, setT: 0, phase: "ready", score: [0, 0], goals: [], night: !!opts.night,
      stats: { sh: [0, 0], ot: [0, 0], xg: [0, 0], pos: [0, 0], pas: [0, 0], pasOk: [0, 0], tk: [0, 0], tkw: [0, 0], fo: [0, 0], yc: [0, 0], rc: [0, 0], off: [0, 0], cor: [0, 0] },
      cards: {}, cardLog: [], rec: [], line: [MID, MID],
      ball: { x: MID, y: PW / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, spin: 0, cv: 0 }, view: "tv", dbg: { give: 0, turn: 0, tk: 0, tkw: 0 }, idle: 0, u: [0, 0], charge: null };
    S.teams = [mkTeam(0, opts.home), mkTeam(1, opts.away)]; S.all = S.teams[0].concat(S.teams[1]); S.everyone = S.all.slice();
    place(0); S.phase = "ready";
    const md = GP.modal(`<div class="pt-wrap pm">
        <canvas id="pm3" class="pt-layer"></canvas><canvas id="pm2" class="pt-layer"></canvas>
        <div class="pm-bug"><div class="tm" style="background:${opts.home.kit[0]};color:${txtOn(opts.home.kit[0])}">${U.esc(abbr(opts.home.n))}<u id="pmRed0"></u></div><div class="sc" id="pmScore">0 – 0</div><div class="tm" style="background:${opts.away.kit[0]};color:${txtOn(opts.away.kit[0])}"><u id="pmRed1"></u>${U.esc(abbr(opts.away.n))}</div><div class="clk" id="pmClock">00:00</div></div>
        <div class="pm-replay" id="pmReplay">REPLAY</div>
        <div class="pm-tag" id="pmTag"><b></b><div class="st"><i></i></div><div class="pw"><i></i></div></div>
        <div class="pt-toast" id="pmToast"></div>
        <div class="pm-cap" id="pmCap"></div>
        <div class="pm-who" id="pmWho"></div>
        <canvas class="pm-radar" id="pmRadar"></canvas>
        <div class="pm-banner" id="pmBanner"></div>
        <div class="pt-center" id="pmCenter"></div>
        <div class="pt-bar"><button data-a="pm:view">C · Behind-goal cam</button><button data-a="pm:pause">P · Pause</button><button data-a="pm:quit">Leave · sim the rest</button></div>
      </div>`, "game");
    md.dataset.lock = "1";
    centre(`<div class="pt-title">${U.esc(opts.home.n)} v ${U.esc(opts.away.n)}</div>
      <div class="pt-meta">${U.esc(opts.comp || "")} · You're ${U.esc(S.T[S.mine].n)} · ${S.mins} minute match · ${(GP.DIFF[opts.diff] || GP.DIFF.normal).n}${S.night ? " · 🌙 Under the lights" : ""}</div>
      <div class="pt-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span><span><kbd>Shift</kbd> sprint</span><span><kbd>Space</kbd> pass · tackle</span><span><kbd>K</kbd> hold to shoot · slide</span><span><kbd>O</kbd> finesse shot</span><span><kbd>L</kbd> through ball</span><span><kbd>I</kbd> cross · lob</span><span><kbd>F</kbd> skill move</span><span><kbd>E</kbd> hold to jockey</span><span><kbd>Q</kbd> switch</span><span><kbd>C</kbd> camera</span></div>
      <div class="pt-meta" style="opacity:.8;font-size:12.5px">Defending is manual: your teammates hold their shape and you make the tackles. 🎮 A controller works too.</div>
      <button class="pt-go" data-a="pm:begin">Press Space to kick off</button>`);
    let last = performance.now();
    const loop = now => {
      if (!S) return; const cv = $("pm2"); if (!cv) { stop(); return; }
      let dt = Math.min(.05, (now - last) / 1000); last = now;
      pollPad();
      while (dt > 0) { const h = Math.min(dt, 1 / 90); dt -= h; update(h); }
      if (!S.V2d && !S.V) {
        const real = GP.Real && GP.Real.on();
        if (real && !GP.Real.playerReady() && !S.noReal) { if (!S.waitGLB) { S.waitGLB = true; GP.Real.loadPlayer().then(g => { if (S && !g) S.noReal = true; }); } }
        else { const c3 = $("pm3"); S.V = (real && !S.noReal && build3DReal(c3)) || build3D(c3); if (!S.V) S.V2d = true; }
      }
      if (S.V) { render3D(S.V, cv.clientWidth, cv.clientHeight); cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); } else if (!S.waitGLB || S.noReal) draw2D(cv);
      hud(); raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  const abbr = n => n.replace(/^(FC|AFC|AC|AS|SS|SSC|RC|RCD|CF|SL|SC|VfB|VfL|TSG|1\.)\s+/i, "").slice(0, 3).toUpperCase();
  function txtOn(hex) { const v = parseInt((hex || "#000").slice(1), 16), r = v >> 16, g = v >> 8 & 255, b = v & 255; return r * .3 + g * .59 + b * .11 > 150 ? "#0b1220" : "#fff"; }
  function begin() { if (!S || S.phase !== "ready") return; centre(""); audioOn(); sfx("whistle", 1); S.phase = "kick"; S.setT = 0; }
  function stop() { cancelAnimationFrame(raf); Object.keys(keys).forEach(k => keys[k] = false); if (S) { if (S.au) try { S.au.ac.close(); } catch (e) {} if (S.V) try { S.V.renderer.dispose(); } catch (e) {} } }
  function result(quit) {
    const tot = S.stats.pos[0] + S.stats.pos[1] || 1;
    return { hg: S.score[0], ag: S.score[1], scorers: S.goals.map(g => ({ side: g.side, p: g.p, a: g.a, m: g.m })), minute: Math.min(90, Math.floor(S.playT / (S.mins * 60) * 90)), quit: !!quit,
      cards: S.cardLog.slice(), stats: { sh: S.stats.sh.slice(), ot: S.stats.ot.slice(), xg: S.stats.xg.slice(), pos: [S.stats.pos[0] / tot * 90, S.stats.pos[1] / tot * 90] } };
  }
  function finish(quit) { if (!S) return; const res = result(quit), o = S.opts; stop(); S = null; GP.close(); o.onDone && o.onDone(res); }
  GP.on("pm:begin", () => press("start"));
  GP.on("pm:done", () => finish(false));
  GP.on("pm:quit", () => finish(true));
  GP.on("pm:pause", () => press("pause"));
  GP.on("pm:view", () => press("cam"));
  GP.Play = { match, _test: { state: () => S, update: dt => S && update(dt), begin, press, release, penalty, setPiece, goal } };
})();
