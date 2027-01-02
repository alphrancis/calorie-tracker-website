import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { companion } from './buddyModels.js';
import { mascot } from './mascot.js';

/* Every 3D view on the site. Loaded on demand, so pages appear before three.js does. */
const ORANGE = '#ff6c0a', BLUE = '#0a9dff';
const { damp, clamp } = THREE.MathUtils;
const gloss = (color, o) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.18, ...o });

/** Starts a view on a canvas. Throws when the browser has no WebGL. */
export function mount(canvas, kind, props, on, dark) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const custom = ['kai', 'mika', 'rice', 'avo'].includes(kind);
  const pm = !custom && new THREE.PMREMGenerator(renderer);
  const env = pm && pm.fromScene(new RoomEnvironment(), 0.04);
  if (env) scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  const camera = custom ? new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 40) : new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = { scene, camera, renderer, canvas, on, still, dark, pointer: { x: 0, y: 0 }, aspect: 1 };
  const model = custom ? companion : mascot;
  const view = kind === 'bars' ? bars(ctx) : model({ ...ctx, wake: () => wake() }, kind, props.accent);
  view.set(props);

  let raf = 0, last = 0, visible = true, slow = 0, seen = 0, before = 0;
  // At least two pixels per point, three on phones that have them, up to about three million in all.
  let ease = 1, density = 0;
  const sharpen = () => {
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    const r = Math.max(1.25, Math.min(3, Math.max(2, devicePixelRatio), Math.sqrt(3e6 / (w * h))) * ease);
    if (Math.abs(r - renderer.getPixelRatio()) > 0.01) renderer.setPixelRatio(r);
    density = devicePixelRatio;
  };
  // On slow graphics, trade sharpness and then shadows for smooth motion.
  const adapt = (ms) => {
    if (ms > 120 || ++seen < 4) return; // longer gaps are a throttled tab, not slow graphics
    slow = slow * 0.7 + ms * 0.3;
    if (seen < 12) return;
    if (before > 0 && slow > before * 0.85) { ease = 1; before = -1; sharpen(); } // less sharpness didn't help, so take it back
    else if (slow < 34) { before = Math.min(before, 0); return; }
    else if (before >= 0 && ease > 0.5) { before = slow; ease *= 0.75; sharpen(); }
    else renderer.shadowMap.autoUpdate = false;
    seen = slow = 0;
  };
  const frame = (now) => {
    raf = 0;
    const ms = last ? now - last : 16;
    const dt = still ? 9 : Math.min(0.4, ms / 1000);
    if (!still) adapt(ms);
    if (density !== devicePixelRatio) sharpen(); // zoomed, or moved to another screen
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
    sharpen();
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
      if (env) { env.dispose(); pm.dispose(); } renderer.dispose();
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

/** Calories per day as 3D bars, with a glass sheet at the limit. */
export function bars({ scene, camera, canvas, pointer, on, dark }) {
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
    list.forEach(b => {
      b.tag?.material.color.set(dark ? '#93a5b3' : '#526675');
      if (b.marker) b.marker.material.opacity = sheet.material.opacity;
    });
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
    set({ values, labels, limits }) {
      const k = JSON.stringify([values, labels, limits]);
      if (k === key) return;
      key = k;
      for (const b of list) { root.remove(b.g); b.g.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); }
      t = 0;
      hot = -1;
      const n = values.length, slot = W / n, w = Math.min(0.62, slot * 0.68), scale = 2.5 / Math.max(...limits, ...values);
      sheet.visible = limits.every(value => value === limits[0]);
      sheet.position.y = limits[0] * scale;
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
        const h = v * scale, top = limits[i] * scale;
        let marker;
        if (!sheet.visible) {
          marker = new THREE.Mesh(new THREE.BoxGeometry(slot, 0.025, 1.5), sheet.material.clone());
          marker.position.y = top;
          g.add(marker);
        }
        if (v > 0) box(Math.max(0.05, Math.min(h, top)), 0, ORANGE);
        if (v > limits[i]) box(Math.max(0.025, h - top), top, BLUE);
        const zone = new THREE.Mesh(new THREE.BoxGeometry(slot, 2.8, 1.2), new THREE.MeshBasicMaterial({ visible: false }));
        zone.position.y = 1.4;
        zone.userData.i = i;
        g.add(grow, zone);
        let tag;
        if (labels[i]) { tag = label(labels[i]); tag.position.z = 0.95; g.add(tag); }
        root.add(g);
        return { g, grow, zone, mats, tag, marker };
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
