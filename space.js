// Space mode: each <section> in <main> is a planet; a rocket flies between them and the section
// opens in the glass panel. Only runs when the inline script in index.html set html.space
// (WebGL available, no reduced motion, no ?text). Anything that goes wrong falls back to the plain page.
import * as THREE from "three";

const root = document.documentElement;

function bail() {
  root.classList.remove("space", "ready");
  document.querySelectorAll(".space-only").forEach((el) => el.remove());
}

// Look of each planet, keyed by section id. cols run from the lowest ground to the highest; cut = the
// height where each colour ends (one fewer than cols). sea = height below which the surface is flattened
// into an ocean (-9: no ocean). land = lowest height that trees and buildings stand on. clouds = how many.
const LOOKS = {
  home:         { name: "Home",         r: 3,   cols: ["#1E5A6E", "#2F8F9D", "#EBCB8B", "#7DB85A", "#4F8F3A", "#EEF1F5"], cut: [-.3, 0, .07, .3, .52],  sea: 0,    land: .08, clouds: 7, glow: "#7FD1C7", deco: "home" },
  about:        { name: "About",        r: 2.4, cols: ["#7A3E25", "#B3643A", "#D08A52", "#E0A96D", "#F4DDB0"],            cut: [-.35, -.12, .1, .32],  sea: -9,   land: -9,  clouds: 2, glow: "#F0B27A", deco: "about" },
  skills:       { name: "Skills",       r: 2.8, cols: ["#2C2566", "#40388A", "#7262C8", "#9E8CF0", "#DCD2FF"],            cut: [-.35, -.1, .15, .38],  sea: -9,   land: -9,  clouds: 0, glow: "#A893FF", deco: "skills" },
  experience:   { name: "Experience",   r: 3.3, cols: ["#143E5A", "#1F5C78", "#CFE3EC", "#8FB9CC", "#EEF6FA"],            cut: [-.25, .05, .12, .38],  sea: .05,  land: .13, clouds: 5, glow: "#8CCBEA", deco: "experience" },
  certificates: { name: "Certificates", r: 2.3, cols: ["#5E4618", "#8A6A2A", "#E3B04B", "#F4CF57", "#FFF1C9"],            cut: [-.3, -.1, .15, .38],   sea: -9,   land: -9,  clouds: 0, glow: "#F4CF57", deco: "certificates" },
  projects:     { name: "Projects",     r: 3,   cols: ["#4E2219", "#6E3227", "#B44A35", "#D2563E", "#F5B638"],            cut: [-.35, -.12, .1, .34],  sea: -9,   land: -9,  clouds: 0, glow: "#F08A5D", deco: "projects" },
  contact:      { name: "Contact",      r: 2.6, cols: ["#1B4A47", "#2F7F7A", "#D9C38A", "#4F8F3A", "#2E6B50", "#8DB85A"], cut: [-.3, -.02, .04, .26, .5], sea: -.02, land: .05, clouds: 5, glow: "#9CD67A", deco: "contact" },
};

// Lights that blink (antenna tips, pad lights, beacons): animated together in frame().
const BLINK = [];
const blinkMat = (color, speed = 3, phase = 0) => {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1, flatShading: true });
  BLINK.push({ m, speed, phase });
  return m;
};

const Y = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function init() {
  const main = document.querySelector("main");
  const planets = [...main.querySelectorAll(":scope > section[id]")]
    .filter((s) => LOOKS[s.id])
    .map((el, i) => ({ el, id: el.id, i, ...LOOKS[el.id], center: V(i * 26, Math.sin(i * 1.9) * 5, -Math.abs(Math.sin(i * 1.3)) * 14 - (i % 2) * 6) }));
  const idOf = (hash) => planets.findIndex((p) => "#" + p.id === hash);

  // ---------- renderer, camera, scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const touch = matchMedia("(pointer: coarse)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 1.75)); // phones: fewer pixels, cooler battery
  renderer.domElement.id = "space";
  renderer.domElement.className = "space-only";
  renderer.domElement.setAttribute("aria-hidden", "true");
  document.body.prepend(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(38, 1, .1, 3000);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0E0C1F");
  const mid = planets.reduce((s, p) => s.add(p.center), V()).multiplyScalar(1 / planets.length);

  const sunPos = mid.clone().add(V(-320, 160, -520));
  scene.add(new THREE.HemisphereLight("#9AA6E8", "#3A2A4A", 1.1));
  // Key light from the camera side (upper left) so we see the day side; the sun behind adds a warm rim.
  const key = new THREE.DirectionalLight("#FFF1DC", 2.6);
  key.position.copy(mid).add(V(-220, 260, 420));
  const rim = new THREE.DirectionalLight("#FFB070", 1.6);
  rim.position.copy(sunPos);
  key.target.position.copy(mid);
  rim.target = key.target;
  scene.add(key, rim, key.target);

  const glowTex = makeGlowTexture();
  const glow = (color, scale, opacity, pos) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(scale);
    if (pos) s.position.copy(pos);
    return s;
  };
  scene.add(glow("#FFB347", 320, .9, sunPos), glow("#FFF4E0", 70, 1, sunPos));
  scene.add(glow("#5B3FA8", 1100, .35, mid.clone().add(V(-100, -80, -900))));
  scene.add(glow("#EA7A12", 800, .16, mid.clone().add(V(600, 200, -700))));
  scene.add(glow("#2F8F9D", 700, .14, mid.clone().add(V(-700, -150, -200))));
  scene.add(makeStars(mid));

  const rand = mulberry32(7);

  // Faint dotted route through the planets.
  const route = new THREE.CatmullRomCurve3(planets.map((p) => p.center));
  const routeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(route.getPoints(planets.length * 40)),
    new THREE.LineDashedMaterial({ color: "#F1E6D2", dashSize: .5, gapSize: .9, transparent: true, opacity: .18 }));
  routeLine.computeLineDistances();
  scene.add(routeLine);

  // ---------- planets ----------
  const updaters = [];
  const clickTargets = [];
  for (const p of planets) {
    p.group = new THREE.Group();
    p.group.position.copy(p.center);
    p.spin = new THREE.Group();
    p.spinSpeed = .05 + rand() * .05;
    const { mesh, surface, height } = buildPlanet(p, rand);
    mesh.userData.planet = p.i;
    clickTargets.push(mesh);
    p.spin.add(mesh);
    p.group.add(p.spin, glow(p.glow, p.r * 3.6, .55));
    p.top = surface(Y) + .12 * p.r / 3;      // the north pole stays still while the planet spins: the rocket lands on a pad there
    decorate(p, surface, height, rand, updaters);
    scene.add(p.group);
  }

  // ---------- rocket + exhaust ----------
  const rocket = buildRocket();
  scene.add(rocket.group);
  const exhaust = makeParticles({ size: .32, decay: 1.6, color: (l) => [l, l * (.35 + .5 * l), .15 * l * l] }); // yellow → orange → gone
  const smoke = makeParticles({ size: .9, decay: .7, color: (l) => [.42 * l, .4 * l, .5 * l] });
  scene.add(exhaust.points, smoke.points);

  // ---------- DOM: dock, planet labels ----------
  const dock = document.createElement("nav");
  dock.className = "dock space-only";
  dock.setAttribute("aria-label", "Planets");
  dock.innerHTML = `
    <button type="button" class="dock-step" data-step="-1" aria-label="Previous planet">&lsaquo;</button>
    <ol>${planets.map((p) => `<li><a href="#${p.id}" style="--c:${p.glow}"><i></i><span>${p.name}</span></a></li>`).join("")}</ol>
    <button type="button" class="dock-step" data-step="1" aria-label="Next planet">&rsaquo;</button>
    <p class="sr-only" aria-live="polite"></p>`;
  document.querySelector(".nav").after(dock); // before <main> in tab order
  const dockLinks = [...dock.querySelectorAll("ol a")];
  const status = dock.querySelector("[aria-live]");
  dock.querySelectorAll(".dock-step").forEach((b) => b.addEventListener("click", () => step(+b.dataset.step)));

  const labelBox = document.createElement("div");
  labelBox.className = "planet-labels space-only";
  labelBox.setAttribute("aria-hidden", "true");
  labelBox.innerHTML = planets.map((p) => `<a href="#${p.id}" tabindex="-1">${p.name}</a>`).join("");
  document.body.append(labelBox);
  const labels = [...labelBox.children];

  // Skill cards light up their crystal on the Skills planet.
  document.querySelectorAll("#skills .card").forEach((card, k) => {
    card.addEventListener("pointerenter", () => planets.forEach((p) => p.crystals?.[k] && (p.crystals[k].userData.hot = 1)));
    card.addEventListener("pointerleave", () => planets.forEach((p) => p.crystals?.[k] && (p.crystals[k].userData.hot = 0)));
  });

  // ---------- navigation ----------
  let cur = Math.max(0, idOf(location.hash));
  let flight = null, pending = null, landedAt = -99;
  const markDock = (i) => {
    dockLinks.forEach((a, k) => (k === i ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    const ol = dockLinks[i].parentElement.parentElement, ar = dockLinks[i].getBoundingClientRect(), or = ol.getBoundingClientRect();
    ol.scrollTo({ left: ol.scrollLeft + ar.left - or.left - (or.width - ar.width) / 2 }); // keep the current stop in view on narrow docks
  };

  // Bottom sheet (phones, portrait tablets): a handle pulls the panel up to read more.
  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = "sheet-handle space-only";
  handle.setAttribute("aria-label", "Expand panel");
  handle.setAttribute("aria-expanded", "false");
  main.prepend(handle);
  const expand = (on) => {
    main.classList.toggle("expanded", on);
    handle.setAttribute("aria-expanded", on);
    handle.setAttribute("aria-label", on ? "Collapse panel" : "Expand panel");
  };
  handle.addEventListener("click", () => expand(!main.classList.contains("expanded")));

  function showSection(i) {
    planets.forEach((p) => p.el.classList.toggle("current", p.i === i));
    markDock(i);
    main.scrollTop = 0;
  }

  function go(i) {
    if (i < 0) return;
    if (flight) { pending = i; return; }
    if (i === cur) return;
    const a = planets[cur], b = planets[i];
    const A = a.center.clone().add(V(0, a.top, 0)), B = b.center.clone().add(V(0, b.top, 0));
    const lift = 8 + A.distanceTo(B) * .12;
    flight = {
      from: cur, to: i, t: 0, dur: 1.7 + A.distanceTo(B) * .018,
      curve: new THREE.CubicBezierCurve3(A, A.clone().add(V(0, lift, 0)), B.clone().add(V(0, lift, 0)), B),
    };
    main.classList.add("away");
    expand(false);
    smoke.burst(A);
    markDock(i);
    status.textContent = `Flying to ${b.name}`;
  }

  function land() {
    landedAt = clock.elapsedTime;
    cur = flight.to;
    flight = null;
    showSection(cur);
    main.classList.remove("away");
    status.textContent = `Arrived at ${planets[cur].name}`;
    exhaust.burst(rocket.group.position);
    smoke.burst(rocket.group.position);
    if (pending !== null) { const n = pending; pending = null; go(n); }
  }

  const step = (d) => { location.hash = planets[(Math.max(0, (pending ?? flight?.to ?? cur)) + d + planets.length) % planets.length].id; };

  addEventListener("hashchange", () => go(idOf(location.hash)));
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("main, input, select, textarea")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  });

  // Click a planet to fly there.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), mouse = new THREE.Vector2();
  const pick = (e) => {
    ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(clickTargets, false)[0]?.object.userData.planet;
  };
  let downAt = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!downAt) return;
    const dx = e.clientX - downAt[0], dy = e.clientY - downAt[1];
    downAt = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) return step(dx < 0 ? 1 : -1); // swipe left = next planet
    if (Math.hypot(dx, dy) > 6) return;
    const i = pick(e);
    if (i !== undefined) location.hash = planets[i].id;
  });
  addEventListener("pointermove", (e) => {
    mouse.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1);
    overFace = false;
    if (e.target !== renderer.domElement) return;
    const onPlanet = pick(e) !== undefined; // also aims the ray
    renderer.domElement.style.cursor = onPlanet ? "pointer" : "";
    const hit = !onPlanet && ray.intersectObject(face.hit, false)[0];
    if (hit) { overFace = true; faceGaze.copy(hit.point); }
  });

  // ---------- layout: keep the planet in the space the panel leaves free ----------
  let W = 0, H = 0, ox = 0, oy = 0, distK = 7, sheetTop = 0;
  function layout() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H);
    camera.aspect = W / H;
    const m = main.getBoundingClientRect();
    const top = 64, bottom = H - dock.getBoundingClientRect().top + 8;
    const sheet = m.left < W * .2; // phones and portrait tablets: the panel is a bottom sheet
    if (!main.classList.contains("expanded")) sheetTop = m.top; // while expanded, frame as if it weren't
    const free = sheet ? { x: 0, w: W, y: top, h: Math.max(120, sheetTop - top) } : { x: 0, w: m.left, y: top, h: H - top - bottom };
    ox = W / 2 - (free.x + free.w / 2);
    oy = H / 2 - (free.y + free.h / 2);
    const size = Math.min(.44 * H, .6 * free.w, .62 * free.h); // planet diameter in px
    distK = H / (size * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    // Above a bottom sheet there's only a strip of sky: the face comes down, and shrinks on narrow
    // (phone) screens so both eyes stay in view; portrait tablets have room for the full size.
    faceDx = sheet ? -62 : 3;
    face.group.position.y = mid.y + (sheet ? -150 : -95);
    face.group.scale.setScalar(sheet ? Math.min(1, Math.max(.62, (W / H) * 1.35)) : 1);
  }
  addEventListener("resize", layout);

  const VIEW = V(.12, .36, 1).normalize();

  // The face in the dark: far behind the planets, a little above the line of sight, turned towards them.
  const face = buildFace(glowTex, innerWidth < 760 ? 2500 : 5000);
  face.group.position.copy(mid).add(V(-65, -95, -560));
  face.group.lookAt(mid.clone().addScaledVector(VIEW, 25));
  scene.add(face.group);
  let overFace = false, hoverT = 0, faceDx = 3;
  const faceGaze = V();
  const framing = (p) => ({ pos: p.center.clone().addScaledVector(VIEW, p.r * distK).add(V(0, p.r * .15, 0)), look: p.center.clone().add(V(0, p.r * .15, 0)) });

  // ---------- start ----------
  showSection(cur);
  layout();
  rocket.group.position.copy(planets[cur].center).add(V(0, planets[cur].top, 0));
  const start = framing(planets[cur]);
  camera.position.copy(start.pos);
  const look = start.look.clone();
  face.group.position.x = look.x + faceDx;

  const clock = new THREE.Clock();
  const goalPos = V(), goalLook = V(), tan = V(), q = new THREE.Quaternion(), upright = new THREE.Quaternion();
  const ease = (u) => (u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const proj = V();

  // If the device can't keep up (measured once, 2 s after start), drop to 1 pixel per CSS pixel.
  const perf = { n: 0, t0: 0, done: false };
  const checkPerf = (t) => {
    if (perf.done || t < 1.5) return;
    if (!perf.t0) perf.t0 = t;
    perf.n++;
    if (t - perf.t0 < 2) return;
    perf.done = true;
    if (perf.n / (t - perf.t0) < 40 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); layout(); }
  };

  function frame() {
    const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime;
    checkPerf(t);
    for (const p of planets) p.spin.rotation.y += dt * p.spinSpeed;
    for (const u of updaters) u(t, dt);

    let center = 1; // 1 = planet framed beside the panel, 0 = centred (mid-flight)
    let chase = 0;  // 1 = camera chasing the rocket
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const e = ease(flight.t);
      flight.curve.getPoint(e, rocket.group.position);
      flight.curve.getTangent(Math.min(e, .999), tan);
      q.setFromUnitVectors(Y, tan).slerp(upright, smooth(.62, .93, e)); // turn upright to land tail-first
      rocket.group.quaternion.copy(q);
      const a = framing(planets[flight.from]), b = framing(planets[flight.to]);
      const arc = Math.sin(Math.PI * e);
      chase = smooth(0, .18, e) * (1 - smooth(.78, 1, e)); // follow the rocket mid-flight, frame the planets at the ends
      goalPos.lerpVectors(a.pos, b.pos, e).lerp(proj.copy(rocket.group.position).addScaledVector(VIEW, 12).add(V(0, 1.5, 0)), chase);
      goalLook.lerpVectors(a.look, b.look, e).lerp(rocket.group.position, chase);
      center = 1 - arc;
      rocket.legsOut = flight.t < .12 || e > .82;        // fold the legs once clear of the pad
      for (let k = 0; k < 3; k++) exhaust.emit(rocket.group.localToWorld(proj.set(0, -.2, 0)), tan);
      if (e < .08 || e > .92) smoke.emit(rocket.group.localToWorld(proj.set(0, -.2, 0)), tan);
      if (flight.t >= 1) land();
    } else {
      rocket.legsOut = true;
      rocket.group.quaternion.identity();
      const f = framing(planets[cur]);
      goalPos.copy(f.pos).add(V(Math.sin(t * .21) * .5 + mouse.x * .8, Math.sin(t * .27) * .3 + mouse.y * .5, 0));
      goalLook.copy(f.look);
    }
    const k = 1 - Math.exp(-dt * (4 + 40 * chase)); // soft when framing a planet, tight when chasing
    camera.position.lerp(goalPos, k);
    look.lerp(goalLook, k);
    camera.lookAt(look);
    camera.setViewOffset(W, H, ox * center, oy * center, W, H);
    rocket.update(t, dt, flight ? 1 : 0);
    // The face opens its eyes during flights, just after landing, when you hover it, and every
    // 32 s for a while on its own; it watches the rocket, or you.
    hoverT = overFace ? hoverT + dt : 0;
    const watching = hoverT > .6;
    face.group.position.x += (look.x + faceDx - face.group.position.x) * Math.min(1, dt * .6); // drifts to stay behind you
    face.update(t, dt, !!flight || t - landedAt < 2.5 || watching || t % 32 > 25, watching ? faceGaze : rocket.group.position);
    for (const b of BLINK) b.m.emissiveIntensity = Math.sin(t * b.speed + b.phase) > .55 ? 4 : .15;
    exhaust.update(dt);
    smoke.update(dt);

    planets.forEach((p, i) => {
      proj.copy(p.center).y -= p.r * 1.3;
      proj.project(camera);
      const hide = proj.z > 1 || (!flight && i === cur) || (flight && i === flight.to);
      labels[i].style.opacity = hide ? 0 : 1;
      labels[i].style.pointerEvents = hide ? "none" : "";
      labels[i].style.transform = `translate(${(proj.x + 1) / 2 * W}px, ${(1 - proj.y) / 2 * H}px) translate(-50%, 0)`;
    });

    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(frame);
  document.addEventListener("visibilitychange", () => {
    renderer.setAnimationLoop(document.hidden ? null : frame);
    clock.getDelta(); // don't count the hidden time as one big frame
  });
  renderer.domElement.addEventListener("webglcontextlost", bail);
  requestAnimationFrame(() => root.classList.contains("space") && root.classList.add("ready"));
}

// ---------- builders ----------
function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth bumpy "continents": a sum of sine waves in random directions, roughly in [-1, 1].
function makeNoise(rand) {
  const waves = Array.from({ length: 8 }, (_, k) => ({ d: V(rand() - .5, rand() - .5, rand() - .5).normalize(), f: 1.6 + k * 1.1, p: rand() * 6.28, a: 1 / (1 + k * .7) }));
  const total = waves.reduce((s, w) => s + w.a, 0) * .55;
  return (v) => waves.reduce((s, w) => s + w.a * Math.sin(v.dot(w.d) * w.f + w.p), 0) / total;
}

function buildPlanet(p, rand) {
  const height = makeNoise(rand);
  const surface = (v) => p.r * (1 + .12 * Math.max(height(v), p.sea));
  const geo = new THREE.IcosahedronGeometry(1, 6);
  const pos = geo.attributes.position, v = V();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k).normalize();
    v.multiplyScalar(surface(v));
    pos.setXYZ(k, v.x, v.y, v.z);
  }
  // One colour per triangle, from the height at its centre: that's what makes it read as low-poly.
  const cols = p.cols.map((c) => new THREE.Color(c));
  const colors = new Float32Array(pos.count * 3), a = V(), b = V(), c = V(), col = new THREE.Color();
  for (let k = 0; k < pos.count; k += 3) {
    a.fromBufferAttribute(pos, k); b.fromBufferAttribute(pos, k + 1); c.fromBufferAttribute(pos, k + 2);
    const h = height(a.add(b).add(c).normalize());
    const band = p.cut.findIndex((cut) => h < cut);
    col.copy(cols[band < 0 ? cols.length - 1 : band]).offsetHSL(0, 0, (rand() - .5) * .05);
    for (let j = 0; j < 3; j++) col.toArray(colors, (k + j) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .85 }));
  return { mesh, surface, height };
}

const mats = {};
const std = (color, extra = {}) => mats[color + JSON.stringify(extra)] ??= new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .8, ...extra });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

function decorate(p, surface, height, rand, updaters) {
  const s = p.r / 3;
  const place = (obj, dir, sink = .03) => {
    dir.normalize();
    obj.position.copy(dir).multiplyScalar(surface(dir) - sink * s);
    obj.quaternion.setFromUnitVectors(Y, dir);
    obj.scale.multiplyScalar(s);
    p.spin.add(obj);
    return obj;
  };
  const randDir = (land = false, near = null, spread = .3) => {
    // Near the given spot first; if that's all sea, anywhere with land; after that, anywhere at all.
    for (let tries = 0; ; tries++) {
      const around = near && tries < 200;
      const d = around ? near.clone().normalize().add(V(rand() - .5, rand() - .5, rand() - .5).multiplyScalar(spread)) : V(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
      if (!around && (d.lengthSq() > 1 || d.lengthSq() < .05)) continue;
      d.normalize();
      if (d.y > .72) continue; // keep the pole clear for the rocket
      if (land && height(d) < p.land && tries < 600) continue;
      return d;
    }
  };
  const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
  const flat = (m) => { m.rotation.x = Math.PI / 2; return m; };
  const tree = (color = "#2E6B50") => {
    const g = group(mesh(new THREE.CylinderGeometry(.04, .05, .18, 5), std("#8C5A3B"), 0, .09, 0));
    if (rand() < .35) g.add(mesh(new THREE.IcosahedronGeometry(.17, 0), std(color), 0, .3, 0)); // round tree
    else g.add(mesh(new THREE.ConeGeometry(.17, .42, 6), std(color), 0, .34, 0), mesh(new THREE.ConeGeometry(.12, .3, 6), std(color), 0, .52, 0));
    g.scale.setScalar(.8 + rand() * .5);
    g.rotation.y = rand() * 6;
    return g;
  };
  const rock = (color) => { const m = mesh(new THREE.DodecahedronGeometry(.16, 0), std(color)); m.scale.set(1 + rand(), .6 + rand() * .5, 1 + rand()); m.rotation.y = rand() * 6; return m; };
  const house = (wall, roofColor, w = .34) => {
    const roof = mesh(new THREE.ConeGeometry(w * .82, w * .6, 4), std(roofColor), 0, w * .82 + w * .3, 0);
    roof.rotation.y = Math.PI / 4;
    const g = group(
      mesh(new THREE.BoxGeometry(w, w * .82, w * .9), std(wall), 0, w * .41, 0), roof,
      mesh(new THREE.BoxGeometry(w * .22, w * .4, .02), std("#6B4A35"), 0, w * .2, w * .46),
      mesh(new THREE.BoxGeometry(w * .2, w * .2, .02), std("#FFD27A", { emissive: "#FFD27A", emissiveIntensity: .8 }), w * .28, w * .5, w * .46));
    g.rotation.y = rand() * 6;
    return g;
  };
  const orbiter = (body, radius, speed, tilt, selfSpin = .6) => {
    const tiltG = new THREE.Group(), spinG = new THREE.Group();
    tiltG.rotation.set(tilt, rand() * 6.28, (rand() - .5) * .3);
    spinG.rotation.y = rand() * 6.28;
    body.position.x = radius;
    spinG.add(body); tiltG.add(spinG); p.group.add(tiltG);
    updaters.push((t, dt) => { spinG.rotation.y += dt * speed; body.rotation.y += dt * selfSpin; });
  };
  const puffs = (parent, x, y, z, color = "#D8D2E0") => { // rising smoke
    for (let k = 0; k < 3; k++) {
      const puff = mesh(new THREE.IcosahedronGeometry(.06, 0), new THREE.MeshStandardMaterial({ color, flatShading: true, transparent: true, depthWrite: false }));
      parent.add(puff);
      updaters.push((t) => {
        const ph = (t * .35 + k / 3) % 1;
        puff.position.set(x + ph * .15, y + ph * .6, z);
        puff.scale.setScalar(1 + ph * 2);
        puff.material.opacity = .75 * (1 - ph);
      });
    }
  };

  // Landing pad on the north pole, with chasing lights round the edge.
  const pad = group(
    mesh(new THREE.CylinderGeometry(.75, .85, .34, 16), std("#3F3D56"), 0, -.06, 0),
    mesh(new THREE.CylinderGeometry(.56, .56, .02, 16), std("#A99D92"), 0, .12, 0),
    flat(mesh(new THREE.TorusGeometry(.42, .02, 4, 32), std("#F5B638", { emissive: "#F5B638", emissiveIntensity: .4 }), 0, .132, 0)));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    pad.add(mesh(new THREE.BoxGeometry(.06, .04, .06), blinkMat("#FFD27A", 4, -k * .8), Math.cos(a) * .67, .12, Math.sin(a) * .67));
  }
  place(pad, Y.clone(), 0);

  // Clouds: clumps of puffs drifting round the equator.
  for (let k = 0; k < p.clouds; k++) {
    const cloud = new THREE.Group(), n = 3 + Math.floor(rand() * 3);
    // laid out along the orbit (z), flattened against the planet (x points away from it)
    for (let j = 0; j < n; j++) cloud.add(mesh(new THREE.IcosahedronGeometry(.16 + rand() * .14, 0), std("#FFFFFF", { roughness: 1 }), rand() * .08, (rand() - .5) * .18, (j - n / 2) * .2));
    cloud.scale.setScalar(s * (.8 + rand() * .5));
    orbiter(cloud, p.r * 1.22 + rand() * .2, .04 + rand() * .05, (rand() - .5) * 1.1, 0);
  }

  if (p.deco === "home") {
    for (let k = 0; k < 26; k++) place(tree(["#2E6B50", "#4F8F3A", "#3F7D3A"][k % 3]), randDir(true));
    const village = V(.55, .4, .73);
    const walls = ["#F1DDB5", "#EEF1F5", "#EBCB8B"], roofs = ["#D2563E", "#3B6FD8", "#C47B45"];
    for (let k = 0; k < 6; k++) place(house(walls[k % 3], roofs[k % 3]), randDir(true, village, .32));
    const blades = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const arm = group(mesh(new THREE.BoxGeometry(.07, .4, .015), std("#F1DDB5"), 0, .22, 0));
      arm.rotation.z = (k * Math.PI) / 2;
      blades.add(arm);
    }
    blades.position.set(0, .78, .09);
    updaters.push((t, dt) => { blades.rotation.z += dt * 1.6; });
    place(group(mesh(new THREE.CylinderGeometry(.07, .13, .8, 6), std("#EEF1F5"), 0, .4, 0), mesh(new THREE.ConeGeometry(.11, .14, 6), std("#D2563E"), 0, .87, 0), blades), randDir(true, V(-.3, .5, .8), .2));
    const base = group(
      mesh(new THREE.SphereGeometry(.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), std("#EEF1F5")),
      mesh(new THREE.CylinderGeometry(.03, .03, .5, 4), std("#A99D92"), .3, .25, 0),
      mesh(new THREE.BoxGeometry(.25, .14, .02), std("#EA7A12"), .42, .44, 0));
    place(base, randDir(true, V(.75, .2, .5), .15));
  }
  if (p.deco === "about") {
    const cabin = house("#F1DDB5", "#D2563E", .6);
    cabin.rotation.y = .4;
    cabin.add(mesh(new THREE.BoxGeometry(.09, .25, .09), std("#8C5A3B"), .16, .62, .05));
    puffs(cabin, .16, .78, .05);
    // campfire: two logs and a flickering flame
    const fire = mesh(new THREE.ConeGeometry(.07, .2, 5), new THREE.MeshBasicMaterial({ color: "#FFB347", toneMapped: false }), 0, .12, 0);
    const logs = group(mesh(new THREE.BoxGeometry(.24, .04, .05), std("#6B4A35"), 0, .03, 0), mesh(new THREE.BoxGeometry(.05, .04, .24), std("#6B4A35"), 0, .05, 0), fire);
    logs.position.set(.55, 0, .45);
    cabin.add(logs);
    updaters.push((t) => fire.scale.set(1, .8 + Math.sin(t * 17) * .15 + Math.sin(t * 29) * .1, 1));
    for (let k = 0; k < 5; k++) cabin.add(mesh(new THREE.BoxGeometry(.04, .16, .04), std("#8C5A3B"), -.55 + k * .13, .08, -.5)); // fence
    cabin.add(mesh(new THREE.BoxGeometry(.56, .03, .03), std("#8C5A3B"), -.29, .13, -.5));
    place(cabin, V(.25, .55, .8));
    for (let k = 0; k < 12; k++) place(rock("#9C6A45"), randDir());
    for (let k = 0; k < 9; k++) place(tree(k % 2 ? "#C47B45" : "#E3B04B"), randDir());
  }
  if (p.deco === "skills") {
    const n = document.querySelectorAll("#skills .card").length || 6;
    p.crystals = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const m = mesh(new THREE.OctahedronGeometry(.26, 0), new THREE.MeshStandardMaterial({ color: p.glow, emissive: p.glow, emissiveIntensity: .5, flatShading: true }));
      m.scale.set(1, 2.3, 1);
      m.position.y = .4;
      const g = group(m);
      for (let j = 0; j < 3; j++) { // smaller crystals round each big one
        const c = mesh(new THREE.OctahedronGeometry(.09, 0), m.material, Math.cos(j * 2.1) * .22, .12, Math.sin(j * 2.1) * .22);
        c.scale.y = 2; c.rotation.z = Math.cos(j * 2.1) * -.5; c.rotation.x = Math.sin(j * 2.1) * .5;
        g.add(c);
      }
      place(g, V(Math.cos(a), .3, Math.sin(a)));
      p.crystals.push(m);
      m.userData.hot = 0;
      updaters.push((t, dt) => {
        const target = m.userData.hot ? 3.2 : .5 + Math.sin(t * 1.5 + k) * .2;
        m.material.emissiveIntensity += (target - m.material.emissiveIntensity) * Math.min(1, dt * 8);
        m.rotation.y += dt * (m.userData.hot ? 2 : .2);
      });
    }
    for (let k = 0; k < 16; k++) {
      const m = mesh(new THREE.OctahedronGeometry(.1, 0), std("#8E7BE0", { emissive: "#6C5BB0", emissiveIntensity: .4 }));
      m.scale.y = 2;
      m.position.y = .1;
      place(group(m), randDir());
    }
    // observatory: dome with a telescope poking out
    const scope = mesh(new THREE.CylinderGeometry(.05, .07, .5, 8), std("#3F3D56"), .12, .5, 0);
    scope.rotation.z = -.7;
    place(group(mesh(new THREE.CylinderGeometry(.3, .32, .22, 12), std("#DCD2FF"), 0, .11, 0), mesh(new THREE.SphereGeometry(.29, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), std("#EEF1F5"), 0, .22, 0), scope), V(-.45, .45, .75));
    // a ring of shards orbiting the planet
    const shards = new THREE.Group();
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2, rr = p.r * (1.45 + rand() * .2);
      const m = mesh(new THREE.OctahedronGeometry(.06 + rand() * .05, 0), std("#B6A4FF", { emissive: "#7262C8", emissiveIntensity: .8 }), Math.cos(a) * rr, (rand() - .5) * .3, Math.sin(a) * rr);
      m.rotation.set(rand() * 3, rand() * 3, 0);
      shards.add(m);
    }
    const tilt = group(shards);
    tilt.rotation.set(.25, 0, -.2);
    p.group.add(tilt);
    updaters.push((t, dt) => { shards.rotation.y += dt * .12; });
  }
  if (p.deco === "experience") {
    // a faint ring with an asteroid belt in it
    const tilt = new THREE.Group();
    tilt.rotation.set(.35, 0, .15);
    tilt.add(flat(new THREE.Mesh(new THREE.RingGeometry(p.r * 1.35, p.r * 1.8, 64), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }))));
    const N = 170, belt = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.07, 0), std("#B9C7D6"), N);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler();
    for (let k = 0; k < N; k++) {
      const a = rand() * Math.PI * 2, rr = p.r * (1.38 + rand() * .4);
      m4.compose(V(Math.cos(a) * rr, (rand() - .5) * .14, Math.sin(a) * rr), qq.setFromEuler(e.set(rand() * 3, rand() * 3, rand() * 3)), V(1, 1, 1).multiplyScalar(.5 + rand() * 1.3));
      belt.setMatrixAt(k, m4);
    }
    tilt.add(belt);
    p.group.add(tilt);
    updaters.push((t, dt) => { belt.rotation.y += dt * .06; });
    const n = document.querySelectorAll("#experience .timeline > li").length || 5;
    const moonCols = ["#EEF1F5", "#A99D92", "#8CCBEA", "#F1DDB5", "#C3B2FF", "#EBCB8B"];
    for (let k = 0; k < n; k++) {
      const moon = mesh(new THREE.IcosahedronGeometry(.28 + rand() * .2, 1), std(moonCols[k % moonCols.length]));
      orbiter(moon, p.r * 2 + k * .4, .25 + rand() * .35, (rand() - .5) * .9);
    }
    // a small city of glass towers, the tallest with a beacon
    const city = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const h = .2 + rand() * .55, x = (k % 3 - 1) * .22 + (rand() - .5) * .05, z = (Math.floor(k / 3) - 1) * .22;
      city.add(mesh(new THREE.BoxGeometry(.15, h, .15), std(k % 2 ? "#CFE3EC" : "#8FB9CC", { emissive: "#5FA8C8", emissiveIntensity: .25, roughness: .3, metalness: .3 }), x, h / 2, z));
      if (k === 4) city.add(mesh(new THREE.SphereGeometry(.035, 6, 4), blinkMat("#FF5A4A", 2.5), x, h + .04, z));
    }
    place(city, randDir(true, V(.45, .45, .77), .12));
    for (let k = 0; k < 8; k++) place(rock("#8FB9CC"), randDir(true));
  }
  if (p.deco === "projects") {
    for (let k = 0; k < 14; k++) place(rock("#8A3E2E"), randDir());
    for (let k = 0; k < 4; k++) { // craters
      const c = group(mesh(new THREE.CylinderGeometry(.3, .3, .02, 10), std("#4E2219"), 0, .02, 0), flat(mesh(new THREE.TorusGeometry(.33, .08, 4, 10), std("#B44A35"), 0, .03, 0)));
      c.scale.setScalar(.7 + rand() * .8);
      place(c, randDir(), .04);
    }
    // rover with a mast and a little dish
    const rover = group(
      mesh(new THREE.BoxGeometry(.32, .1, .2), std("#EEF1F5"), 0, .12, 0),
      mesh(new THREE.BoxGeometry(.18, .02, .16), std("#3B6FD8", { metalness: .4, roughness: .4 }), -.04, .18, 0),
      mesh(new THREE.CylinderGeometry(.012, .012, .2, 4), std("#3F3D56"), .1, .27, 0),
      mesh(new THREE.SphereGeometry(.03, 6, 4), blinkMat("#7FE07F", 2), .1, .38, 0));
    for (const [x, z] of [[-.11, -.12], [.11, -.12], [-.11, .12], [.11, .12]]) rover.add(flat(mesh(new THREE.CylinderGeometry(.06, .06, .04, 8), std("#3F3D56"), x, .06, z)));
    place(rover, V(.4, .5, .77));
    const n = document.querySelectorAll("#projects .project").length || 8;
    for (let k = 0; k < n; k++) {
      const sat = new THREE.Group();
      sat.add(mesh(new THREE.BoxGeometry(.16, .16, .22), std(k % 3 ? "#EEF1F5" : "#F5B638", { metalness: .3, roughness: .5 })));
      const panel = new THREE.BoxGeometry(.42, .02, .16), panelMat = std("#3B6FD8", { metalness: .4, roughness: .4 });
      sat.add(mesh(panel, panelMat, .3, 0, 0), mesh(panel, panelMat, -.3, 0, 0));
      sat.add(mesh(new THREE.CylinderGeometry(.008, .008, .16, 4), std("#3F3D56"), 0, .15, 0), mesh(new THREE.SphereGeometry(.025, 6, 4), blinkMat("#FF5A4A", 2 + k * .3, k), 0, .24, 0));
      sat.rotation.z = rand();
      orbiter(sat, p.r * 1.55 + (k % 4) * .35, .3 + rand() * .4, (rand() - .5) * 1.4);
    }
  }
  if (p.deco === "contact") {
    for (let k = 0; k < 16; k++) place(tree(k % 2 ? "#2E6B50" : "#4F8F3A"), randDir(true));
    const dish = group(mesh(new THREE.CylinderGeometry(.05, .08, .4, 6), std("#A99D92"), 0, .2, 0));
    const bowl = mesh(new THREE.SphereGeometry(.45, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3.2), std("#EEF1F5", { side: THREE.DoubleSide }), 0, .85, 0);
    bowl.rotation.x = Math.PI; // open side up
    dish.add(bowl, mesh(new THREE.CylinderGeometry(.015, .015, .4, 4), std("#3F3D56"), 0, .62, 0), mesh(new THREE.SphereGeometry(.04, 6, 4), blinkMat("#FF5A4A", 3), 0, .84, 0));
    for (let k = 0; k < 3; k++) {
      const wave = flat(mesh(new THREE.TorusGeometry(.3, .02, 4, 32), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, depthWrite: false, toneMapped: false }), 0, .9, 0));
      dish.add(wave);
      updaters.push((t) => {
        const ph = (t * .45 + k / 3) % 1;
        wave.position.y = .9 + ph * 1.4;
        wave.scale.setScalar(1 + ph * 2.2);
        wave.material.opacity = 1 - ph;
      });
    }
    place(dish, randDir(true, V(.3, .55, .78), .1));
    // lighthouse with a sweeping beam
    const tower = new THREE.Group();
    for (let k = 0; k < 4; k++) tower.add(mesh(new THREE.CylinderGeometry(.13 - k * .02 - .02, .13 - k * .02, .2, 8), std(k % 2 ? "#D2563E" : "#EEF1F5"), 0, .1 + k * .2, 0));
    tower.add(mesh(new THREE.CylinderGeometry(.07, .07, .1, 8), std("#FFE08A", { emissive: "#FFE08A", emissiveIntensity: 2 }), 0, .86, 0), mesh(new THREE.ConeGeometry(.1, .12, 8), std("#3F3D56"), 0, .97, 0));
    const beamGeo = new THREE.ConeGeometry(.22, 1.6, 12, 1, true);
    beamGeo.translate(0, -.8, 0); // apex at the lamp
    const beam = mesh(beamGeo, new THREE.MeshBasicMaterial({ color: "#FFE08A", transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.rotation.z = Math.PI / 2;
    const sweep = group(beam);
    sweep.position.y = .86;
    tower.add(sweep);
    updaters.push((t, dt) => { sweep.rotation.y += dt * 1.2; });
    place(tower, randDir(true, V(-.55, .45, .7), .15));
    // post office: a house with an envelope sign
    const post = house("#EEF1F5", "#3B6FD8", .42);
    post.add(mesh(new THREE.BoxGeometry(.16, .11, .02), std("#F5B638"), 0, .6, .2));
    place(post, randDir(true, V(.75, .3, .58), .15));
  }
  if (p.deco === "certificates") {
    for (let k = 0; k < 12; k++) place(rock(p.cols[1]), randDir());
    const cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.18, 0], [.18, .05], [.05, .1], [.04, .3], [.2, .38], [.24, .62], [.2, .64], [.15, .42], [0, .36]].map(([x, y]) => new THREE.Vector2(x, y)), 14), std("#F4CF57", { metalness: .6, roughness: .3, side: THREE.DoubleSide }));
    place(group(cup), V(.3, .5, .8));
  }
}

function buildRocket() {
  const group = new THREE.Group();
  const white = std("#EEF1F5", { roughness: .5 }), orange = std("#EA7A12"), dark = std("#3F3D56", { metalness: .3, roughness: .5 }), steel = std("#A9B0C2", { metalness: .5, roughness: .4 });
  const lathe = (pts, mat, seg = 16) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
  group.add(lathe([[.2, .2], [.28, .26], [.3, .45], [.3, .85], [.28, 1.1], [.25, 1.3]], white));   // body
  group.add(lathe([[.25, 1.3], [.21, 1.5], [.14, 1.7], [.06, 1.84], [0, 1.9]], orange));             // nose cone
  group.add(mesh(new THREE.CylinderGeometry(.306, .306, .07, 16, 1, true), orange, 0, .52, 0));      // stripes
  group.add(mesh(new THREE.CylinderGeometry(.306, .306, .025, 16, 1, true), dark, 0, .8, 0));
  group.add(mesh(new THREE.CylinderGeometry(.258, .258, .03, 16, 1, true), dark, 0, 1.3, 0));
  const glass = std("#8CCBEA", { emissive: "#8CCBEA", emissiveIntensity: .6, roughness: .2 });
  group.add(mesh(new THREE.TorusGeometry(.1, .025, 6, 16), steel, 0, 1.02, .282), mesh(new THREE.CircleGeometry(.1, 16), glass, 0, 1.02, .288)); // portholes
  group.add(mesh(new THREE.TorusGeometry(.055, .018, 6, 12), steel, 0, .66, .3), mesh(new THREE.CircleGeometry(.055, 12), glass, 0, .66, .306));
  group.add(mesh(new THREE.CylinderGeometry(.008, .008, .2, 4), steel, 0, 1.98, 0));                // antenna
  group.add(mesh(new THREE.SphereGeometry(.028, 8, 6), blinkMat("#FF5A4A", 4), 0, 2.09, 0));
  // swept fins
  const finGeo = new THREE.ExtrudeGeometry(new THREE.Shape([[0, .72], [0, .28], [.34, .06], [.36, .22], [.12, .6]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: .05, bevelEnabled: false });
  finGeo.translate(0, 0, -.025);
  for (let k = 0; k < 3; k++) {
    const holder = group_(mesh(finGeo, orange, .22, 0, 0));
    holder.rotation.y = (k / 3) * Math.PI * 2 + Math.PI / 2;
    group.add(holder);
  }
  // landing legs between the fins: fold in flight, spread to land
  const legs = [];
  for (let k = 0; k < 3; k++) {
    const pivot = group_(mesh(new THREE.CylinderGeometry(.022, .022, .56, 5), steel, 0, -.28, 0), mesh(new THREE.CylinderGeometry(.07, .08, .03, 8), dark, 0, -.56, 0));
    pivot.position.set(.25, .5, 0);
    pivot.rotation.z = .45;
    const holder = group_(pivot);
    holder.rotation.y = (k / 3) * Math.PI * 2 + Math.PI / 2 + Math.PI / 3;
    group.add(holder);
    legs.push(pivot);
  }
  // engine: nozzle bell, inner glow, flame cones, glow sprite and a light that washes the ground
  group.add(lathe([[.12, .22], [.13, .16], [.17, .08], [.21, .01]], std("#3F3D56", { side: THREE.DoubleSide, metalness: .4, roughness: .4 }), 12));
  const hot = new THREE.MeshBasicMaterial({ color: "#FF9A3C", transparent: true, opacity: 0, toneMapped: false });
  group.add(flat_(mesh(new THREE.CircleGeometry(.19, 12), hot, 0, .03, 0)));
  const flame = new THREE.Group();
  const fire = (r, h, color) => { const m = mesh(new THREE.ConeGeometry(r, h, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.rotation.x = Math.PI; m.position.y = -h / 2; return m; };
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(), color: "#FF8A2A", blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.scale.setScalar(1.4);
  halo.position.y = -.25;
  flame.add(fire(.18, 1, "#FF7A1A"), fire(.11, .6, "#FFE08A"), halo);
  flame.position.y = .02;
  const light = new THREE.PointLight("#FF9A3C", 0, 9, 2);
  light.position.y = -.4;
  group.add(flame, light);
  group.scale.setScalar(.9);

  const rocket = { group, legsOut: true, thrust: 0 };
  rocket.update = (t, dt, on) => {
    rocket.thrust += (on - rocket.thrust) * Math.min(1, dt * 6);
    const th = rocket.thrust, flicker = .85 + Math.random() * .3;
    flame.visible = th > .02;
    flame.scale.set(th, th * flicker, th);
    light.intensity = th * 18 * flicker;
    hot.opacity = th;
    for (const leg of legs) leg.rotation.z += ((rocket.legsOut ? .45 : .04) - leg.rotation.z) * Math.min(1, dt * 5);
  };
  return rocket;
}
const group_ = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
const flat_ = (m) => { m.rotation.x = Math.PI / 2; return m; };

// Particles (exhaust, smoke). Additive blending, so fading a colour to black fades the particle out.
function makeParticles({ size, decay, color }) {
  const N = 300, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: true, map: makeGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  points.frustumCulled = false;
  let next = 0;
  const spawn = (o, vx, vy, vz) => {
    const k = next++ % N;
    pos.set([o.x, o.y, o.z], k * 3);
    vel.set([vx, vy, vz], k * 3);
    life[k] = 1;
  };
  return {
    points,
    emit(o, dir) {
      const sp = 2.5 + Math.random() * 2;
      spawn(o, -dir.x * sp + (Math.random() - .5) * .8, -dir.y * sp + (Math.random() - .5) * .8, -dir.z * sp + (Math.random() - .5) * .8);
    },
    burst(o) {
      for (let k = 0; k < 40; k++) {
        const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 1.5;
        spawn(o, Math.cos(a) * sp, Math.random() * .4, Math.sin(a) * sp);
      }
    },
    update(dt) {
      for (let k = 0; k < N; k++) {
        if (life[k] <= 0) continue;
        life[k] = Math.max(0, life[k] - dt * decay);
        for (let j = 0; j < 3; j++) { pos[k * 3 + j] += vel[k * 3 + j] * dt; vel[k * 3 + j] *= 1 - dt * 1.5; }
        col.set(color(life[k]), k * 3);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}

function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(.25, "rgba(255,255,255,.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStars(center) {
  const N = 3000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rand = mulberry32(3), c = new THREE.Color();
  const tints = ["#FFFFFF", "#F1E6D2", "#C3D4FF", "#FFD8A8"];
  for (let k = 0; k < N; k++) {
    const v = V(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize().multiplyScalar(500 + rand() * 600).add(center);
    v.toArray(pos, k * 3);
    c.set(tints[k % tints.length]).multiplyScalar(.4 + rand() * .6).toArray(col, k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, sizeAttenuation: true, depthWrite: false, toneMapped: false }));
}

// ---------- the face ----------
// A generic sculpted mask drawn with soft shapes on a hidden canvas: brightness = how much dust.
function faceMask() {
  const W = 256, H = 320, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  const blob = (x, y, rx, ry, a, rot = 0, dark = false) => {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1), col = dark ? "0,0,0" : "255,255,255";
    grad.addColorStop(0, `rgba(${col},${a})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    g.globalCompositeOperation = dark ? "source-over" : "lighter";
    g.fillStyle = grad;
    g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  const pair = (x, ...rest) => { blob(x, ...rest); blob(W - x, rest[0], rest[1], rest[2], rest[3], -(rest[4] || 0), rest[5]); };
  blob(128, 165, 105, 140, .5);                 // head
  blob(128, 90, 75, 40, .3);                    // forehead
  pair(88, 128, 38, 13, .45, -.12);             // brows
  pair(28, 150, 22, 55, .6, 0, true);           // temples fall away
  pair(90, 150, 30, 19, .85, 0, true);          // eye sockets
  blob(128, 180, 11, 40, .35);                  // bridge of the nose
  blob(128, 218, 22, 13, .55);                  // tip of the nose
  pair(116, 224, 6, 4, .7, 0, true);            // nostrils
  pair(80, 198, 32, 24, .3);                    // cheekbones
  pair(92, 235, 16, 26, .35, 0, true);          // hollow cheeks
  blob(128, 237, 24, 6, .5, 0, true);           // shadow under the nose
  blob(128, 252, 30, 8, .45);                   // lips
  blob(128, 267, 26, 10, .5);
  blob(128, 259, 30, 2.5, .8, 0, true);
  blob(128, 300, 32, 18, .35);                  // chin
  g.globalCompositeOperation = "lighter";       // closed eyelids
  g.strokeStyle = "rgba(255,255,255,.55)";
  g.lineWidth = 2.5;
  for (const x of [90, 166]) { g.beginPath(); g.ellipse(x, 146, 18, 7, 0, .15 * Math.PI, .85 * Math.PI); g.stroke(); }
  return { W, H, canvas: c, data: g.getImageData(0, 0, W, H).data };
}

function buildFace(glowTex, N) {
  const { W, H, canvas, data } = faceMask();
  const size = 380, k = size / W, depth = 30, rand = mulberry32(11);
  const lum = (x, y) => data[(y * W + x) * 4] / 255;
  const pos = [], col = [], c = new THREE.Color(), purple = new THREE.Color("#7A6AD8"), teal = new THREE.Color("#5FB8C8");
  for (let tries = 0; pos.length < N * 3 && tries < N * 40; tries++) {
    const x = Math.floor(rand() * W), y = Math.floor(rand() * H), l = lum(x, y);
    if (rand() > l ** 2.2) continue; // sparkle where the features are brightest
    pos.push((x - W / 2 + rand() - .5) * k, -(y - 165 + rand() - .5) * k, l * depth + (rand() - .5) * 4);
    c.lerpColors(purple, teal, Math.min(1, Math.max(0, y / H + (rand() - .5) * .5))).multiplyScalar(.3 + .9 * l);
    col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  const dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.6, map: glowTex, vertexColors: true, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  // The face itself: the mask as a glowing texture, purple at the brow fading to teal at the chin.
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const planeGeo = new THREE.PlaneGeometry(size, size * H / W);
  const tint = [], top = new THREE.Color("#8C7CF0"), bottom = new THREE.Color("#4FA8C0");
  for (let k = 0; k < planeGeo.attributes.position.count; k++) (planeGeo.attributes.position.getY(k) > 0 ? top : bottom).toArray(tint, k * 3);
  planeGeo.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
  const glowFace = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  glowFace.position.y = -(H / 2 - 165) * k;
  const group = new THREE.Group();
  group.add(glowFace, dust);

  const sprite = (color) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const eyes = [90, 166].map((x) => {
    const base = V((x - W / 2) * k, -(146 - 165) * k, 12);
    const halo = sprite("#FF8A2A"), core = sprite("#FFE0A0");
    halo.position.copy(base);
    group.add(halo, core);
    return { base, halo, core };
  });

  // An invisible oval over the face, for hover.
  const hit = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ visible: false }));
  hit.scale.set(size * .42, size * .55, 1);
  hit.position.set(0, -10, depth);
  group.add(hit);

  let open = 0, blinkAt = 5, blinkEnd = 0;
  const local = V();
  return {
    group, hit,
    update(t, dt, wantOpen, target) {
      open += ((wantOpen ? 1 : 0) - open) * Math.min(1, dt * 1.2); // about 2 s to open or close
      if (t > blinkAt) { blinkEnd = t + .16; blinkAt = t + 4 + Math.random() * 6; }
      const o = open * (t < blinkEnd ? .08 : 1);
      group.worldToLocal(local.copy(target));
      for (const e of eyes) {
        const dz = Math.max(Math.abs(local.z - e.base.z), 60), clamp = (v) => Math.max(-5, Math.min(5, v));
        e.core.position.set(e.base.x + clamp(((local.x - e.base.x) / dz) * 20), e.base.y + clamp(((local.y - e.base.y) / dz) * 20), e.base.z + 1);
        e.core.material.opacity = o;
        e.core.scale.set(11, 11 * Math.max(.12, o), 1); // the lid closes top and bottom
        e.halo.material.opacity = .45 * o;
        e.halo.scale.setScalar(30 + 25 * o);
      }
      dust.material.opacity = .7 + .25 * open;
      glowFace.material.opacity = (.3 + .12 * open) * (1 + .08 * Math.sin(t * .5));
      dust.material.size = 2.6 * (1 + .05 * Math.sin(t * .5)); // slow breathing
      dust.scale.z = 1 + .15 * Math.sin(t * .5);
      dust.rotation.z = Math.sin(t * .03) * .02;
    },
  };
}

// Start last, once every const above exists.
if (root.classList.contains("space")) {
  try { init(); } catch (err) { console.error(err); bail(); }
}
