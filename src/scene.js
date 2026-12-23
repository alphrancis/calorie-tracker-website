import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OUTLINE } from './lib/drumstick.js';

/* Every 3D view on the site. Loaded on demand, so pages appear before three.js does. */
const ORANGE = '#ff6c0a', BLUE = '#0a9dff';
const { damp, clamp } = THREE.MathUtils;
const gloss = (color, o) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.18, ...o });

/** Starts a view on a canvas. Throws when the browser has no WebGL. */
export function mount(canvas, kind, props, on, dark) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = { scene, camera, renderer, canvas, on, still, dark, pointer: { x: 0, y: 0 }, aspect: 1 };
  const view = { drumstick, bars }[kind](ctx);
  view.set(props);

  let raf = 0, last = 0, visible = true, slow = 0, seen = 0;
  // On slow graphics, trade sharpness and then shadows for smooth motion.
  const adapt = (ms) => {
    if (ms > 120 || ++seen < 4) return; // longer gaps are a throttled tab, not slow graphics
    slow = slow * 0.7 + ms * 0.3;
    if (seen < 12 || slow < 34) return;
    const r = renderer.getPixelRatio();
    if (r > 0.75) renderer.setPixelRatio(Math.max(0.75, r * 0.7));
    else renderer.shadowMap.autoUpdate = false;
    seen = slow = 0;
  };
  const frame = (now) => {
    raf = 0;
    const ms = last ? now - last : 16;
    const dt = still ? 9 : Math.min(0.4, ms / 1000);
    if (!still) adapt(ms);
    last = now;
    view.tick(dt);
    renderer.render(scene, camera);
    if (!still) wake();
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  const move = (e) => { ctx.pointer.x = (e.clientX / innerWidth) * 2 - 1; ctx.pointer.y = (e.clientY / innerHeight) * 2 - 1; };
  const ro = new ResizeObserver(() => {
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = ctx.aspect = w / h;
    view.resize?.();
    camera.updateProjectionMatrix();
    wake();
  });
  ro.observe(canvas.parentElement);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); });
  io.observe(canvas);
  if (!still) addEventListener('pointermove', move, { passive: true });
  document.addEventListener('visibilitychange', wake);
  canvas.dataset.kind = kind;
  return {
    set: (p) => (view.set(p), wake()),
    theme: (d) => (view.theme(d), wake()),
    stop() {
      cancelAnimationFrame(raf);
      visible = false;
      ro.disconnect(); io.disconnect();
      removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', wake);
      view.stop?.();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      env.dispose(); pm.dispose(); renderer.dispose();
    },
  };
}

function light(scene) {
  const key = new THREE.DirectionalLight('#ffffff');
  key.position.set(-3, 5, 6);
  const rim = new THREE.PointLight(BLUE);
  rim.position.set(4, 2, -3);
  const warm = new THREE.PointLight(ORANGE);
  warm.position.set(-4, -2, 3);
  scene.add(key, rim, warm);
  return (dark) => { key.intensity = dark ? 2.2 : 2.6; rim.intensity = dark ? 60 : 22; warm.intensity = dark ? 22 : 8; };
}

const EDGE = `
  uniform float uHot, uSoon, uFade; uniform vec3 uTrack;
  vec4 edge(float f) {
    float lit = (1. - smoothstep(uHot - .006, uHot + .006, f)) * step(.002, uHot);
    float next = (1. - lit) * (1. - smoothstep(uHot + uSoon - .006, uHot + uSoon + .006, f)) * step(.001, uSoon);
    return vec4(vec3(1.,.15,.003) * lit + vec3(.003,.33,1.) * next, max(lit, next));
  }`;

const FIRE = `
  uniform float uT, uFire, uFront; varying vec2 vUv;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
  float fbm(vec2 p) { return n(p) * .55 + n(p * 2.1 + 7.) * .3 + n(p * 4.3 + 3.) * .15; }
  void main() {
    float y = vUv.y, x = (vUv.x - .5) * 2.;
    x += (fbm(vec2(y * 2.5 - uT * 1.1, uFront * 9.)) - .5) * .5 * y;
    x *= mix(1.9, 1., smoothstep(0., .34, y)); // rounded base
    float f = fbm(vec2(x * 3.2 + uFront * 5., y * 2.6 - uT * 2.1));
    float shape = 1. - x * x * (1.5 + y * 2.2) - y * mix(1.05, 1.75, uFront);
    float v = shape + (f - .5) * 1.5 * (.35 + y) - (1. - uFire) * 1.25;
    float a = smoothstep(.02, .2, v) * smoothstep(0., .16, y - (1. - f) * .07 + x * x * -.05) * smoothstep(1., .86, y);
    vec3 c = mix(vec3(.93, .1, .002), vec3(1., .3, .02), smoothstep(.05, .4, v));
    c = mix(c, vec3(1., .68, .3), smoothstep(.45, .95, v));
    c = mix(vec3(.003, .33, 1.), c, smoothstep(.05, .3, y + (f - .5) * .2)); // blue at the base, like a gas flame
    gl_FragColor = vec4(c, a * mix(.95, .72, uFront));
    #include <colorspace_fragment>
  }`;

/**
 * The calorie counter: a glass drumstick whose border fills as the day fills.
 * When value reaches 1 the border melts away and the chicken turns into a roasted, coloured one.
 * Above 1 it catches fire: it chars, shakes and throws embers, harder the further over it is.
 */
function drumstick({ scene, camera, canvas, pointer, still, dark }) {
  const lamps = light(scene), glasses = [];
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  root.rotation.z = -0.55;
  scene.add(root);
  const u = { uHot: { value: 0 }, uSoon: { value: 0 }, uFade: { value: 1 }, uTrack: { value: new THREE.Color() } };
  const burn = { value: 0 }, clock = { value: 0 }, blaze = { value: 0 };
  const cut = { value: -3 }; // height up to which the chicken is cooked

  // Border
  const curve = new THREE.CatmullRomCurve3(OUTLINE.map(([x, y]) => new THREE.Vector3(x, y - 0.42, 0)), true);
  const line = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, transparent: true });
  line.defines = { USE_UV: '' };
  line.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', EDGE + '\nvoid main() {')
      .replace('#include <emissivemap_fragment>', 'vec4 e = edge(vUv.x); diffuseColor.rgb = mix(uTrack, e.rgb * .35, e.a); totalEmissiveRadiance += e.rgb * .8; diffuseColor.a = uFade;');
  };
  const border = new THREE.Mesh(new THREE.TubeGeometry(curve, 360, 0.062, 18, true), line);
  const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.2, 14, true), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 n, v; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: EDGE + 'varying vec2 vUv; varying vec3 n, v; void main() { vec4 e = edge(vUv.x); gl_FragColor = vec4(e.rgb, e.a * uFade * .38 * pow(max(dot(normalize(n), normalize(v)), 0.), 3.)); #include <colorspace_fragment>\n }'.replace(' #include', '\n#include'),
  }));
  root.add(border, halo);

  // Meat and bone. The same shapes are drawn twice: as glass above the cut and roasted below it.
  const lathe = (pts, seg) => new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y - 0.42, 0))).getPoints(seg).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y)), 96);
  const meat = lathe([[0, -1.3], [0.48, -1.23], [0.86, -0.97], [1.04, -0.56], [1.03, -0.12], [0.87, 0.32], [0.62, 0.74], [0.4, 1.07], [0.29, 1.27], [0.2, 1.32], [0, 1.3]], 110);
  const pos = meat.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const lo = new THREE.Color('#8a3300'), hi = new THREE.Color('#ff8a2b'), char = new THREE.Color('#4d1c00');
  const wave = (x, y, z) => Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 - y * 1.9) * 0.6 + Math.sin(x * 9.3 - z * 7.7 + y * 6.1) * 0.28 + Math.sin(y * 17 + x * 13) * Math.sin(z * 15) * 0.12;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), w = wave(x, y, z), k = 1 + w * 0.035;
    pos.setXYZ(i, x * k, y, z * k * 0.94);
    c.lerpColors(lo, hi, clamp(0.55 + w * 0.6, 0, 1));
    if (w < -0.45) c.lerp(char, clamp((-0.45 - w) * 2.2, 0, 0.7));
    if (y > 0.5) c.lerp(char, (y - 0.5) * 0.5);
    c.toArray(col, i * 3);
  }
  meat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  meat.computeVertexNormals();
  const bone = lathe([[0, 0.9], [0.17, 1], [0.15, 1.35], [0.145, 1.7], [0.17, 1.86], [0.12, 1.95], [0, 1.97]], 40);
  const knob = new THREE.SphereGeometry(0.17, 32, 24);
  const split = (mat, below) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uCut: cut, uBurn: burn, uT: clock });
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vP;\nvoid main() {\nvP = (vec4(position, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vP; uniform float uCut, uBurn, uT;\nvoid main() {\nfloat yy = vP.y + ' + (mat.userData.lift ?? 0).toFixed(2) + ' + sin(vP.x * 9. + vP.z * 7.) * .05; if (yy ' + (below ? '>' : '<') + ' uCut) discard;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (below ? 'float ash = sin(vP.x * 6. + yy * 4.) * sin(vP.z * 7. - yy * 5.) * .5 + sin(yy * 13. + vP.x * 9.) * sin(vP.z * 12.) * .3; diffuseColor.rgb *= mix(1., .16 + .3 * smoothstep(-.2, .7, ash), uBurn);' : ''))
        .replace('#include <emissivemap_fragment>', below ? 'totalEmissiveRadiance += vec3(1.,.16,.004) * uBurn * smoothstep(.13, .0, abs(ash)) * (1.1 + .6 * sin(uT * 5. + yy * 6.)); totalEmissiveRadiance += vec3(1.,.2,.01) * smoothstep(uCut - .22, uCut, yy) * 2.;' : '');
    };
    mat.customProgramCacheKey = () => `${below}${mat.userData.lift ?? 0}`;
    return mat;
  };
  const glass = (lift) => { const m = split(new THREE.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, transparent: true, userData: { lift } }), false); glasses.push(m); return m; };
  const theme = (d) => {
    lamps(d);
    u.uTrack.value.set(d ? '#33424f' : '#c3d2dd');
    glasses.forEach((m) => { m.color.set(d ? '#7fb4d6' : '#8fb9d3'); m.opacity = d ? 0.2 : 0.3; });
  };
  const roast = split(gloss('#ffffff', { vertexColors: true, roughness: 0.42, clearcoat: 0.85, clearcoatRoughness: 0.22 }), true);
  const ivory = (lift) => split(gloss('#ffeedd', { roughness: 0.45, clearcoat: 0.4, userData: { lift } }), true);
  for (const cooked of [false, true]) {
    body.add(new THREE.Mesh(meat, cooked ? roast : glass(0)), new THREE.Mesh(bone, cooked ? ivory(0) : glass(0)));
    for (const x of [-0.13, 0.13]) {
      const k = new THREE.Mesh(knob, cooked ? ivory(1.62) : glass(1.62));
      k.position.set(x, 1.62, 0);
      body.add(k);
    }
  }

  // Crumbs that burst out at the moment it turns
  const crumbs = Array.from({ length: 34 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035 + 0.03 * ((i * 0.37) % 1), 0), gloss(i % 3 ? ORANGE : BLUE));
    m.userData = { a: i * 2.4, s: 1.3 + 1.5 * ((i * 0.618) % 1), z: Math.sin(i * 5) * 1.2 };
    m.visible = false;
    scene.add(m);
    return m;
  });

  // Fire: one sheet behind the chicken, a lower one in front, and embers.
  const flames = [0, 1].map((front) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(front ? 3 : 4.3, front ? 2.5 : 4.4), new THREE.ShaderMaterial({
      uniforms: { uT: clock, uFire: blaze, uFront: { value: front } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FIRE,
    }));
    m.position.set(-0.12, front ? -0.95 : 0.02, front ? 1.3 : -1.3);
    m.scale.setScalar(front ? 0.85 : 1.14); // evens out perspective
    m.renderOrder = front ? 5 : -5;
    scene.add(m);
    return m;
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff8a2b', toneMapped: false });
  const embers = Array.from({ length: 30 }, (_, i) => {
    const m = new THREE.Mesh(crumbs[0].geometry, glowMat);
    m.userData = { x: Math.sin(i * 12.9) * 1.25, s: 0.35 + 0.5 * ((i * 0.618) % 1), o: (i * 0.381) % 1, z: i % 2 ? 1.2 : -0.8 };
    scene.add(m);
    return m;
  });
  const glow = new THREE.PointLight(ORANGE, 0);
  glow.position.set(0, -1.6, 2.2);
  scene.add(glow);

  theme(dark);
  let fire = 0, was = false;
  let want = { value: 0, extra: 0 }, v = 0, x = 0, t = 0, cook = 0, burst = 9, turn = 0, vel = 0, grab = null;
  const down = (e) => { grab = e.clientX; canvas.setPointerCapture(e.pointerId); };
  const drag = (e) => { if (grab !== null) { vel = (e.clientX - grab) * 0.4; grab = e.clientX; } };
  const up = () => { grab = null; };
  const events = [['pointerdown', down], ['pointermove', drag], ['pointerup', up], ['pointercancel', up]];
  events.forEach(([n, f]) => canvas.addEventListener(n, f));
  return {
    theme(d) { theme(d); vel += 7; },
    set(p) { if (p.value > want.value) vel += 2.5; want = p; },
    resize() { camera.position.set(0, 0, 8.4 / Math.min(1, camera.aspect)); camera.lookAt(0, 0, 0); },
    tick(dt) {
      t += dt;
      v = damp(v, Math.min(1, want.value), want.live ? 12 : 3.2, dt);
      x = damp(x, Math.min(want.extra ?? 0, Math.max(0, 1 - want.value)), 8, dt);
      const met = want.value >= 1 && v > 0.985;
      if (met && cook === 0) { burst = 0; vel += 9; }
      cook = clamp(cook + (met ? dt / 1.1 : -dt / 0.5), 0, 1);
      burst += dt;
      const over = want.value - 1, lit = cook === 1 && over > 0.0005;
      if (lit && !was) { burst = 0; vel += 16; }
      was = lit;
      fire = damp(fire, lit ? clamp(0.78 + over * 0.9, 0.78, 1) : 0, lit ? 2.2 : 5, dt);
      if (fire < 0.004) fire = 0;
      clock.value = still ? 2 : t;
      blaze.value = fire;
      burn.value = damp(burn.value, lit ? clamp(0.45 + over * 1.6, 0.45, 0.95) : 0, 1.6, dt);
      flames.forEach((m) => { m.visible = fire > 0; });
      glow.intensity = fire * (15 + Math.sin(t * 17) * 3 + Math.sin(t * 29) * 2);
      cut.value = cook === 0 ? -9 : cook === 1 ? 9 : -1.95 + cook * 4.1;
      u.uHot.value = v > 0.985 ? 1.02 : v;
      u.uSoon.value = x < 0.002 ? 0 : x;
      u.uFade.value = 1 - THREE.MathUtils.smoothstep(cook, 0.35, 1);
      border.visible = halo.visible = u.uFade.value > 0.01;
      const grow = 1 + (1 - u.uFade.value) * 0.14;
      border.scale.setScalar(grow);
      halo.scale.setScalar(grow);
      vel = damp(vel, 0, 2.2, dt);
      turn += (vel + (still ? 0 : cook * 0.7)) * Math.min(dt, 0.05);
      body.rotation.y = turn;
      body.scale.setScalar(1 + Math.sin(Math.min(1, burst / 0.7) * Math.PI) * 0.12);
      const s = still ? 0 : t;
      root.scale.setScalar(1 - fire * 0.2);
      root.position.x = Math.sin(s * 41) * 0.022 * fire;
      root.rotation.z = -0.55 + Math.sin(s * 7) * 0.05 * fire;
      root.rotation.x = damp(root.rotation.x, pointer.y * 0.25 + Math.sin(s * 0.9) * 0.05, 4, dt);
      root.rotation.y = damp(root.rotation.y, pointer.x * 0.4 + Math.sin(s * 0.7) * 0.12, 4, dt);
      root.position.y = Math.sin(s * 1.1) * 0.05 - fire * 0.22 + Math.abs(Math.sin(s * 5)) * 0.07 * fire;
      embers.forEach((m) => {
        const q = m.userData, k = (s * q.s + q.o) % 1;
        m.visible = fire > 0.1;
        m.position.set(q.x * (1 - k * 0.4) + Math.sin(s * 3 + q.o * 20) * 0.12, -1.6 + k * 3.7, q.z);
        m.scale.setScalar(fire * 0.8 * Math.sin(k * Math.PI));
      });
      crumbs.forEach((m) => {
        const k = burst / 1.3, q = m.userData;
        m.visible = k > 0 && k < 1 && !still;
        if (!m.visible) return;
        const d = 0.9 + q.s * (1 - (1 - k) ** 3);
        m.position.set(Math.cos(q.a) * d, Math.sin(q.a) * d - k * k * 0.9, q.z * k);
        m.rotation.set(t * 4, t * 3, 0);
        m.scale.setScalar(1 - k * k);
      });
    },
    stop() { events.forEach(([n, f]) => canvas.removeEventListener(n, f)); },
  };
}

/** Calories per day as 3D bars, with a glass sheet at the limit. */
function bars({ scene, camera, canvas, pointer, on, dark }) {
  const lamps = light(scene);
  const root = new THREE.Group(), W = 7.6;
  scene.add(root);
  const floor = new THREE.Mesh(new RoundedBoxGeometry(W + 0.5, 0.14, 1.5, 4, 0.07), new THREE.MeshStandardMaterial({ roughness: 0.5 }));
  floor.position.y = -0.07;
  root.add(floor);
  const sheet = new THREE.Mesh(new RoundedBoxGeometry(W + 0.5, 0.025, 1.5, 2, 0.012), new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, depthWrite: false }));
  root.add(sheet);
  let list = [], hot = -1, t = 0, key = '', size = 1;
  // Labels keep a readable size when the camera has to move back on narrow screens.
  const fit = (b) => { if (b.tag) { b.tag.scale.set(1.28 * size, 0.32 * size, 1); b.tag.position.y = -0.3 * size; } };
  const label = (text) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.font = '500 38px "Geist Variable", sans-serif';
    x.textAlign = 'center';
    x.fillStyle = '#ffffff'; // tinted by the sprite
    x.fillText(text, 128, 44);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false }));
    s.scale.set(1.28, 0.32, 1);
    return s;
  };
  const paint = () => {
    lamps(dark);
    floor.material.color.set(dark ? '#1c2730' : '#dbe5ec');
    sheet.material.opacity = dark ? 0.28 : 0.22;
    list.forEach((b) => b.tag?.material.color.set(dark ? '#93a5b3' : '#526675'));
  };
  const ray = new THREE.Raycaster(), m = new THREE.Vector2();
  const hit = (e) => {
    const r = canvas.getBoundingClientRect();
    m.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(m, camera);
    const f = ray.intersectObjects(list.map((b) => b.zone), false)[0];
    return f ? f.object.userData.i : -1;
  };
  const hover = (e) => { const i = hit(e); if (i !== hot) { hot = i; on('hover', i); } canvas.style.cursor = i < 0 ? '' : 'pointer'; };
  const leave = () => { hot = -1; on('hover', -1); };
  const click = (e) => { const i = hit(e); if (i >= 0) on('pick', i); };
  canvas.addEventListener('pointermove', hover);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('click', click);
  return {
    set({ values, labels, limit }) {
      const k = JSON.stringify([values, labels, limit]);
      if (k === key) return;
      key = k;
      for (const b of list) { root.remove(b.g); b.g.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); }
      t = 0;
      hot = -1;
      const n = values.length, slot = W / n, w = Math.min(0.62, slot * 0.68), scale = 2.5 / Math.max(limit, ...values);
      sheet.position.y = limit * scale;
      list = values.map((v, i) => {
        const g = new THREE.Group();
        g.position.x = -W / 2 + slot * (i + 0.5);
        const mats = [];
        const box = (h, y, color) => {
          const geo = new RoundedBoxGeometry(w, h, Math.max(w, 0.34), 4, Math.min(0.08, h / 2.1, w / 2.1));
          const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), hi = new THREE.Color(color), lo = hi.clone().multiplyScalar(0.55);
          for (let q = 0; q < pos.count; q++) c.lerpColors(lo, hi, clamp((pos.getY(q) + h / 2) / top, 0, 1)).toArray(col, q * 3);
          geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
          const mat = gloss('#ffffff', { vertexColors: true, emissive: color, emissiveIntensity: 0.1 });
          const b = new THREE.Mesh(geo, mat);
          b.position.y = y + h / 2;
          mats.push(mat);
          grow.add(b);
        };
        const grow = new THREE.Group();
        const h = v * scale, top = limit * scale;
        if (v > 0) box(Math.max(0.05, Math.min(h, top)), 0, ORANGE);
        if (h > top + 0.03) box(h - top - 0.02, top + 0.02, BLUE);
        const zone = new THREE.Mesh(new THREE.BoxGeometry(slot, 2.8, 1.2), new THREE.MeshBasicMaterial({ visible: false }));
        zone.position.y = 1.4;
        zone.userData.i = i;
        g.add(grow, zone);
        let tag;
        if (labels[i]) { tag = label(labels[i]); tag.position.z = 0.95; g.add(tag); }
        root.add(g);
        return { g, grow, zone, mats, tag };
      });
      list.forEach(fit);
      paint();
    },
    theme(d) { dark = d; paint(); },
    resize() { const d = Math.max(7.9, 17.5 / camera.aspect); camera.position.set(0, d * 0.32, d); camera.lookAt(0, 0.86, 0); size = Math.max(1, d / 7.9); list.forEach(fit); },
    tick(dt) {
      t += dt;
      list.forEach((b, i) => {
        const k = clamp((t - i * (0.5 / list.length)) / 0.8, 0, 1);
        b.grow.scale.y = Math.max(0.001, 1 - (1 - k) ** 4);
        b.mats.forEach((x) => { x.emissiveIntensity = damp(x.emissiveIntensity, i === hot ? 0.55 : 0.1, 10, dt); });
        b.grow.position.z = damp(b.grow.position.z, i === hot ? 0.25 : 0, 10, dt);
      });
      root.rotation.y = damp(root.rotation.y, -0.32 + pointer.x * 0.16, 4, dt);
      root.rotation.x = damp(root.rotation.x, pointer.y * 0.05, 4, dt);
    },
    stop() {
      canvas.removeEventListener('pointermove', hover);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('click', click);
    },
  };
}
