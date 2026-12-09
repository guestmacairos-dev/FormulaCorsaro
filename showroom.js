// Formula Corsaro: the main menu's 3D showroom: a car on a glossy studio floor under softbox lights, slowly turning
(function () {
  let S = null;
  function studioEnv(renderer) {
    const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene();
    sc.add(new THREE.Mesh(new THREE.BoxGeometry(60, 24, 60), new THREE.MeshBasicMaterial({ color: 0x0a0b0e, side: THREE.BackSide })));
    const box = (w, h, x, y, z, ry, rx, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); sc.add(m); };
    box(18, 5, 0, 11, 0, 0, Math.PI / 2, 0xffffff, 4);          // the big softbox overhead
    box(3, 16, -14, 6, 0, Math.PI / 2, 0, 0xffffff, 2.2);       // strip lights either side
    box(3, 16, 14, 6, 0, -Math.PI / 2, 0, 0xffe4d6, 1.6);
    box(30, 1.2, 0, 2.5, -20, 0, 0, 0xff2a1a, .45);               // a red line of light behind
    const env = pm.fromScene(sc, .03).texture; pm.dispose(); return env;
  }
  function mount(canvas, save) {
    stop(); const R = GP.Real; if (!canvas || !R || R.mode() === "classic" || !window.THREE) return;
    const P = R.renderer(canvas, { exposure: .82, bloom: .3, threshold: .9, vignette: .55, ao: false }); if (!P) return;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x040506); scene.fog = new THREE.Fog(0x040506, 14, 42); scene.environment = studioEnv(P.renderer);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 96), new THREE.MeshPhysicalMaterial({ color: 0x0b0c10, roughness: .5, metalness: .2, clearcoat: .55, clearcoatRoughness: .35, envMapIntensity: .8 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.25, 3.3, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(1.2), transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .005; scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(3.45, 3.47, 128), new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: .5 })); ring2.rotation.x = -Math.PI / 2; ring2.position.y = .005; scene.add(ring2);
    const key = new THREE.SpotLight(0xffffff, 160, 40, .55, .7, 1.4); key.position.set(3.5, 9, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; scene.add(key, key.target);
    const rimR = new THREE.SpotLight(0xff3020, 16, 22, .35, .8, 1.5); rimR.position.set(-7, 6, -5); rimR.target.position.set(0, .6, 0); scene.add(rimR, rimR.target);
    const rimB = new THREE.SpotLight(0x5b8cff, 34, 30, .5, .8, 1.5); rimB.position.set(7, 6, -6); rimB.target.position.set(0, .6, 0); scene.add(rimB, rimB.target);
    scene.add(new THREE.HemisphereLight(0x9fb3d9, 0x050505, .5));
    // a soft fill from the front so the glossy paint shows its colour, not just reflections of the dark room
    const fill = new THREE.SpotLight(0xfff1e6, 70, 30, .7, 1, 1.5); fill.position.set(7, 3.5, 7); fill.target.position.set(0, .5, 0); scene.add(fill, fill.target);
    const col = save && save.kind === "fb" ? "#10b981" : "#e10600";
    const car = R.f1Car(col, { name: "CORSARO", num: new Date().getFullYear() % 100, accent: "#16181d", tri: "#f2f4f8", pat: 7 }); car.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(car);
    // dust in the light
    const N = 260, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 16; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - .5) * 12; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffffff, size: .025, transparent: true, opacity: .45, depthWrite: false })); scene.add(dust);
    const cam = new THREE.PerspectiveCamera(28, 1, .1, 120);
    let t0 = performance.now(), raf = 0, ang = .9;
    const loop = now => {
      if (!canvas.isConnected) { stop(); return; }
      const dt = Math.min(.05, (now - t0) / 1000); t0 = now; ang += dt * .16;
      const W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight;
      cam.position.set(Math.cos(ang) * 13.2, 1.7 + Math.sin(ang * .7) * .3, Math.sin(ang) * 13.2); cam.lookAt(0, .4, 0);
      cam.setViewOffset(W, H, -W * .24, H * .04, W, H);
      const ud = car.userData; if (ud.wheels) ud.wheels.forEach(w => { if (w.f) w.hub.rotation.y = Math.sin(now / 1600) * .18; });
      key.position.set(Math.cos(now / 5000) * 4, 9, 5); ring.material.opacity = .35 + Math.sin(now / 900) * .12;
      const p = dg.attributes.position; for (let i = 0; i < N; i++) { let y = p.getY(i) + dt * .08; if (y > 6) y = 0; p.setY(i, y); } p.needsUpdate = true;
      P.render(scene, cam, W, H); raf = requestAnimationFrame(loop);
    };
    S = { P, stopRaf: () => cancelAnimationFrame(raf) }; raf = requestAnimationFrame(loop); S.stopRaf = () => cancelAnimationFrame(raf);
  }
  function stop() { if (!S) return; S.stopRaf(); S.P.dispose(); S = null; }
  GP.Showroom = { mount, stop };
})();
