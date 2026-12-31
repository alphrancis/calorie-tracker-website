import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OUTLINE } from './lib/drumstick.js';

/*
 * The 3D mascots, "boy" and "girl". They work out up to the day's limit, and turn chubby with a hand on the tummy above it.
 * A ring on the floor fills with the day: orange for eaten, blue for food about to be logged.
 
 */
const ORANGE = '#ff6c0a', BLUE = '#0a9dff';
const { damp, clamp, lerp } = THREE.MathUtils, smoothstep = (x, a, b) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const PI = Math.PI, RAD = PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const LOOK = {
  boy: { skin: '#c58355', hair: '#2b1a14', top: ORANGE, legs: '#252e3b', trim: BLUE, shoe: '#f7f4ed', band: '#232831', hand: 1 },
  girl: { skin: '#d08e61', hair: '#382019', top: BLUE, legs: '#252e3b', trim: ORANGE, shoe: '#f7f4ed', band: ORANGE, hand: -1 },
};

/* ---------- Shapes ---------- */

/** A smooth skin through f(u, v), closed around u. The faces are turned outwards. */
function skinOf(nu, nv, f, open) {
  const p = [], uv = [], ix = [], row = open ? nu + 1 : nu;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < row; i++) { const q = f(i / nu, j / nv); p.push(q.x, q.y, q.z); uv.push(i / nu, 1 - j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * row + i, b = j * row + ((i + 1) % row), c = a + row, d = b + row;
    ix.push(a, c, b, b, c, d);
  }
  const P = (i) => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  let sum = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [P(ix[i]), P(ix[i + 1]), P(ix[i + 2])];
    sum += open ? b.sub(a).cross(c.sub(a)).z : a.dot(b.cross(c));
  }
  if (sum < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

const pw = (x, p) => Math.abs(x) ** p;
/** Rounded box / egg: p = 2 is an ellipsoid, higher is boxier. `lo` cuts the bottom flat. */
const blob = (a, b, c, p = 2, lo = -9, n = 18) => skinOf(n, Math.round(n * 0.67), (u, v) => {
  const th = v * PI, ph = u * 2 * PI, d = V(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
  const t = (pw(d.x / a, p) + pw(d.y / b, p) + pw(d.z / c, p)) ** (-1 / p);
  d.multiplyScalar(t); d.y = Math.max(lo, d.y);
  return d;
});
/** Round body from [radius, y] points, squashed front to back. */
const turned = (pts, deep = 1, n = 30) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), false, 'centripetal');
  return skinOf(36, n, (u, v) => { const q = c.getPoint(v), r = Math.max(0.001, q.x); return V(Math.sin(u * 2 * PI) * r, q.y, Math.cos(u * 2 * PI) * r * deep); });
};
const capsule = (r, len, r2 = r) => { // hangs down from the origin
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI / 2; pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI / 2; pts.push([Math.cos(a) * r2, -len - Math.sin(a) * r2]); }
  return skinOf(20, pts.length - 1, (u, v) => { const [x, y] = pts[Math.round(v * (pts.length - 1))]; return V(Math.sin(u * 2 * PI) * Math.max(x, 0.0005), y, Math.cos(u * 2 * PI) * Math.max(x, 0.0005)); });
};

/* The head, as a formula, so eyes and hair can sit exactly on it. */
const HA = 0.95, HB = 0.91, HC = 0.91, HP = 2.36;
const cheek = (y) => HA * (1 - 0.065 * smoothstep(-y, 0.2, 0.9));
const headAt = (d) => { let t = 1; for (let i = 0; i < 6; i++) t = (pw(d.x / cheek(d.y * t), HP) + pw(d.y / HB, HP) + pw(d.z / HC, HP)) ** (-1 / HP); return d.clone().multiplyScalar(t); };
const face = (x, y) => HC * Math.max(0, 1 - pw(x / cheek(y), HP) - pw(y / HB, HP)) ** (1 / HP);
/** A point over the head: angle down from the top, angle around (0 is the nose, 90 is +x), height above the skin. */
const at = (th, ph, h = 0) => { const d = V(Math.sin(th * RAD) * Math.sin(ph * RAD), Math.cos(th * RAD), Math.sin(th * RAD) * Math.cos(ph * RAD)); return headAt(d).addScaledVector(d, h); };

/** Hair that hugs the head down to a hairline. */
const cap = (line, thick) => skinOf(64, 24, (u, v) => {
  const ph = u * 360, s = 1 - (1 - v) ** 1.7;
  return at(Math.max(0.05, s * line(ph > 180 ? ph - 360 : ph)), ph, (thick + 0.05) * Math.sqrt(Math.max(0, 1 - s ** 7)) - 0.05);
});
/** One chunky lock of hair through points, wide and flat against the head, ending in a soft tip. */
const lock = (pts, w, h, tip = 2.2) => {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return skinOf(12, 20, (u, v) => {
    const q = c.getPoint(v), T = c.getTangent(v), O = q.clone().normalize(), a = u * 2 * PI;
    O.addScaledVector(T, -O.dot(T)).normalize();
    const S = T.clone().cross(O), f = Math.max(0.002, Math.min(1, Math.sqrt(v / 0.16)) * Math.max(0, 1 - v ** tip) ** 0.72);
    return q.addScaledVector(S, Math.cos(a) * w * f).addScaledVector(O, Math.sin(a) * h * f);
  });
};
/** A filled shape on the face between two edges, around its own centre. */
const patch = (cx, cy, w, top, bot, lift, dome = 0) => {
  const z0 = face(cx, cy);
  const g = skinOf(28, 14, (u, v) => {
    const k = -Math.cos(u * PI), y = top(k) + (bot(k) - top(k)) * v;
    return V(k * w, y, face(cx + k * w, cy + y) - z0 + lift + dome * Math.sqrt(Math.max(0, (1 - k * k) * Math.sin(v * PI))));
  }, true);
  const m = new THREE.Object3D(); m.position.set(cx, cy, z0);
  return [g, m.position];
};
const oval = (h) => [(k) => h * Math.sqrt(Math.max(0, 1 - k * k)), (k) => -h * Math.sqrt(Math.max(0, 1 - k * k))];
/** A rounded line drawn on the face. */
const stroke = (pts, r, lift = 0.004) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), false, 'catmullrom', 0.5), n = 26;
  const p = (t) => { const q = c.getPoint(clamp(t, 0, 1)); q.z = face(q.x, q.y) + lift; return q; };
  return skinOf(12, n + 8, (u, v) => {
    const t = clamp((v * (n + 8) - 4) / n, 0, 1), over = Math.max(0, 4 - v * (n + 8), v * (n + 8) - n - 4) / 4;
    const q = p(t), T = p(t + 0.01).sub(p(t - 0.01)).normalize(), N = V(0, 0, 1).addScaledVector(T, -T.z).normalize(), S = T.clone().cross(N), a = u * 2 * PI;
    const f = Math.max(0.01, Math.cos(over * PI / 2)) * r;
    return q.addScaledVector(T, Math.sin(over * PI / 2) * r * (v < 0.5 ? -1 : 1)).addScaledVector(S, Math.cos(a) * f).addScaledVector(N, Math.sin(a) * f * 0.7);
  });
};

/* ---------- Badge ---------- */
function badge() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill();
  c.translate(128, 128); c.rotate(0.55); c.scale(44, -44); c.translate(0, -0.42);
  const pts = OUTLINE, n = pts.length;
  c.beginPath();
  pts.forEach((p, i) => { const q = pts[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (!i) { const o = pts[n - 1]; c.moveTo((p[0] + o[0]) / 2, (p[1] + o[1]) / 2); } c.quadraticCurveTo(p[0], p[1], m[0], m[1]); });
  c.fillStyle = ORANGE; c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/* ---------- One smooth body, bent in code ----------
 * Torso, hips, arms, legs, socks and trims share one mesh. Each part is a grid of points written every frame,
 * so elbows, knees and the tummy bend without seams and the hands can rest exactly on the shirt. */
class Skin {
  constructor() { this.parts = []; this.n = 0; }
  part(nu, nv, colour, open) { const p = { nu, nv, open, at: this.n, colour: new THREE.Color(colour), sign: 0 }; this.n += nu * nv; this.parts.push(p); return p; }
  build() {
    this.pos = new Float32Array(this.n * 3); this.nor = new Float32Array(this.n * 3);
    const col = new Float32Array(this.n * 3);
    this.parts.forEach((p) => { for (let i = p.at; i < p.at + p.nu * p.nv; i++) p.colour.toArray(col, i * 3); });
    const g = this.geo = new THREE.BufferGeometry(), way = new Float32Array(this.n * 3);
    this.parts.forEach((p) => { for (let i = 0; i < p.nu * p.nv; i++) { const a = ((i % p.nu) / p.nu) * 2 * PI; way.set([Math.sin(a), Math.cos(a), p.kind === 1 ? 1 + 0.4 * Math.floor(i / p.nu) / (p.nv - 1) : p.kind || 0], (p.at + i) * 3); } }); g.setAttribute('way', new THREE.BufferAttribute(way, 3));
    for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', col]]) g.setAttribute(k, new THREE.BufferAttribute(a, 3));
    g.attributes.position.usage = g.attributes.normal.usage = THREE.DynamicDrawUsage;
    g.boundingSphere = new THREE.Sphere(V(0, 2, 0), 4);
    return g;
  }
  put(p, i, j, x, y, z) { const k = (p.at + j * p.nu + i) * 3; this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; }
  /** Normals from the grid itself. The first call also works out which side is out. */
  finish() {
    const { pos: P, nor: N } = this, first = !this.geo.index, ix = [];
    for (const p of this.parts) {
      const { nu, nv, at: o, open } = p;
      for (let pass = p.sign ? 1 : 0; pass < 2; pass++) {
        let vote = 0;
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
          const k = (o + j * nu + i) * 3, l = (o + j * nu + (open ? Math.max(0, i - 1) : (i + nu - 1) % nu)) * 3, r = (o + j * nu + (open ? Math.min(nu - 1, i + 1) : (i + 1) % nu)) * 3, a = (o + Math.max(0, j - 1) * nu + i) * 3, b = (o + Math.min(nv - 1, j + 1) * nu + i) * 3;
          const ux = P[r] - P[l], uy = P[r + 1] - P[l + 1], uz = P[r + 2] - P[l + 2], vx = P[b] - P[a], vy = P[b + 1] - P[a + 1], vz = P[b + 2] - P[a + 2];
          let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const q = (p.sign || 1) / (Math.hypot(x, y, z) || 1);
          x *= q; y *= q; z *= q; N[k] = x; N[k + 1] = y; N[k + 2] = z;
          if (!pass) { if (open) vote += z; else { const m = (o + j * nu + ((i + (nu >> 1)) % nu)) * 3; vote += (P[k] - P[m]) * x + (P[k + 1] - P[m + 1]) * y + (P[k + 2] - P[m + 2]) * z; } }
        }
        if (!pass) p.sign = vote < 0 ? -1 : 1;
      }
      if (first) for (let j = 0; j < nv - 1; j++) for (let i = 0; i < (open ? nu - 1 : nu); i++) {
        const a = o + j * nu + i, b = o + j * nu + ((i + 1) % nu), c = a + nu, d = b + nu;
        if (p.sign > 0) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d);
      }
    }
    if (first) this.geo.setIndex(ix);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}

/* Torso rows from collar to hem: height, half width, depth in front, depth behind. Fit, then chubby. */
const TORSO = {
  boy: [[2.53, 0.15, 0.15, 0.15], [2.475, 0.22, 0.185, 0.19], [2.4, 0.345, 0.235, 0.24], [2.27, 0.415, 0.285, 0.275], [2.07, 0.425, 0.305, 0.285], [1.83, 0.41, 0.3, 0.275], [1.58, 0.405, 0.295, 0.275], [1.4, 0.412, 0.295, 0.285], [1.2, 0.428, 0.3, 0.31]],
  girl: [[2.53, 0.14, 0.14, 0.145], [2.475, 0.2, 0.175, 0.185], [2.4, 0.31, 0.215, 0.22], [2.27, 0.37, 0.265, 0.25], [2.07, 0.375, 0.285, 0.26], [1.83, 0.35, 0.27, 0.245], [1.58, 0.35, 0.265, 0.245], [1.4, 0.38, 0.275, 0.27], [1.22, 0.41, 0.29, 0.3]],
  chub: [[2.53, 0.2, 0.185, 0.185], [2.475, 0.3, 0.245, 0.245], [2.4, 0.554, 0.363, 0.363], [2.27, 0.689, 0.462, 0.44], [2.07, 0.746, 0.522, 0.484], [1.83, 0.768, 0.539, 0.501], [1.57, 0.802, 0.578, 0.522], [1.32, 0.819, 0.594, 0.533], [1.1, 0.791, 0.55, 0.522]],
};
const spline = (keys, n) => Array.from({ length: n }, (_, j) => {
  const t = (j / (n - 1)) * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(t)), f = t - i, K = (k) => keys[clamp(k, 0, keys.length - 1)];
  return keys[0].map((_, c) => { const [a, b, d, e] = [K(i - 1)[c], K(i)[c], K(i + 1)[c], K(i + 2)[c]]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); });
});

const HS = 1.055, DROP = 0, ROWS = 34, HIP = 1.2; // the spine bends from here up

export function mascot({ scene, camera, renderer, canvas, pointer, still, dark, wake }, who, accent) {
  const L = accent ? { ...LOOK[who], top: accent, trim: accent } : LOOK[who], boy = who === 'boy', H = L.hand;
  renderer.toneMapping = THREE.NoToneMapping; // keeps the shirt at the site's own orange and blue
  renderer.shadowMap.enabled = true;
  const world = new THREE.Group(), fig = new THREE.Group(); world.position.y = -2.5; world.add(fig); scene.add(world);
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight('#fffaf5'); key.position.set(-2.4, 4.4, 6.2); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.035; key.shadow.radius = 7;
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -2.9, near: 2, far: 13 });
  const sky = new THREE.HemisphereLight('#ffffff', '#ffe9dc'), rim = new THREE.DirectionalLight('#ffffff'); rim.position.set(3, 3, -4);
  scene.add(key, sky, rim);

  const vinyl = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, clearcoat: 0.18, clearcoatRoughness: 0.45, ...o });
  const uBlush = { value: 0 };
  const M = {
    body: vinyl(), hair: vinyl({ roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.4, specularIntensity: 0.6 }), skin: vinyl({ roughness: 0.52 }),
    metal: new THREE.MeshPhysicalMaterial({ color: '#b4bcc6', metalness: 0.8, roughness: 0.22, clearcoat: 1 }),
    eye: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.22 }),
    flat: new THREE.MeshBasicMaterial({ vertexColors: true }), line: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
  };
  M.body.onBeforeCompile = (sh) => {
    sh.uniforms.uTrim = { value: new THREE.Color(L.trim) }; sh.uniforms.uDark = { value: new THREE.Color(L.legs) }; sh.uniforms.uSkin = { value: new THREE.Color(L.skin) };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec3 way; varying vec3 vWay;\nvoid main() {\nvWay = way;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vWay; uniform vec3 uTrim, uDark, uSkin;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
      float w = fwidth(vWay.y) + .002, u = fwidth(vWay.x) + .002, q = abs(vWay.y);
      if (vWay.z > .9 && vWay.z < 1.5) { float v = (vWay.z - 1.) / .4, fr = vWay.y, cut = mix(.17, ${boy ? '.335' : '.3'}, smoothstep(.45, 1., fr)); cut = mix(cut, .27, smoothstep(.5, 1., -fr)); float e = fwidth(v) + .002; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), 1. - smoothstep(cut + .028 - e, cut + .028 + e, v)); diffuseColor.rgb = mix(diffuseColor.rgb, uSkin, 1. - smoothstep(cut - e, cut + e, v)); }
      if (vWay.z > 1.5) { float o = vWay.z > 2.5 ? vWay.y : -vWay.y; if (o > 0.) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), 1. - smoothstep(.01, .02, 1. + 0. * abs(vWay.x))); diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, 1. - smoothstep(.17 - u, .17 + u, abs(vWay.x))); } }`);
  };
  M.skin.onBeforeCompile = (sh) => {
    sh.uniforms.uBlush = uBlush;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vHead;\nvoid main() {\nvHead = position;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vHead; uniform float uBlush;\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 cheek = vec2((abs(vHead.x) - .57) / .19, (vHead.y + .3) / .135); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .13, .045), uBlush * exp(-dot(cheek, cheek)) * step(0., vHead.z));');
  };
  const tint = (g, colour) => { const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const move = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
  const mesh = (to, list, mat, shade = true) => { const m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], mat); m.castShadow = m.receiveShadow = shade; to.add(m); return m; };
  /** Fuller cheeks, as a morph target. */
  const plump = (m) => {
    const g = m.geometry, p = g.attributes.position.array.slice();
    for (let i = 0; i < p.length; i += 3) { const [x, y, z] = [p[i], p[i + 1], p[i + 2]], k = Math.exp(-(((y + 0.42) / 0.42) ** 2)); p[i] = x * (1 + 0.22 * k); p[i + 2] = z * (1 + 0.05 * k * smoothstep(Math.abs(x), 0.25, 0.6)); p[i + 1] = y - 0.05 * smoothstep(-y, 0.45, 0.95); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setIndex(g.index); q.computeVertexNormals();
    g.morphAttributes.position = [q.attributes.position]; g.morphAttributes.normal = [q.attributes.normal]; m.updateMorphTargets(); return m;
  };

  /* Head */
  const head = new THREE.Group(), skull = new THREE.Group(); skull.position.y = 0.9; head.scale.setScalar(HS); head.add(skull); fig.add(head);
  const skins = [tint(skinOf(46, 32, (a, b) => at(clamp(b * 180, 0.05, 179.95), a * 360)), L.skin), tint(move(blob(boy ? 0.075 : 0.062, 0.056, 0.075), 0, -0.23, face(0, -0.23) + 0.022), L.skin), tint(move(blob(0.035, 0.1, 0.03), 0, -0.13, face(0, -0.13) - 0.004, -0.12), L.skin)];
  for (const s of [-1, 1]) skins.push(tint(move(blob(0.085, 0.16, 0.09, 2.2), s * (HA + 0.02), -0.12, -0.02, 0, s * 0.35, -s * 0.12), L.skin), tint(move(blob(0.04, 0.09, 0.03), s * (HA + 0.055), -0.12, 0.062, 0, s * 0.35, -s * 0.12), L.skin));
  const skin = plump(mesh(skull, skins, M.skin));
  const hairs = [], tail = new THREE.Group(), put = (keys, w, h, tip) => hairs.push(tint(lock(keys.map((k) => at(...k)), w, h, tip), L.hair));
  if (boy) {
    // medium and messy: a fringe swept to one side, tufts that stick out
    hairs.push(tint(cap((p) => { const a = Math.abs(p); return a < 55 ? 47 + a * 0.18 : a < 78 ? 57 + (a - 55) * 1.6 : a < 104 ? 94 - Math.min(8, (a - 78) * 0.8) : 86 + smoothstep(a, 104, 150) * 32; }, 0.15), L.hair));
    const L3 = (keys, w, h) => put(keys, w, h, 2);
    L3([[8, 70, 0.1], [24, 52, 0.27], [42, 30, 0.24], [60, 14, 0.13], [70, 2, 0.1]], 0.19, 0.1);
    L3([[8, 50, 0.12], [24, 28, 0.29], [42, 4, 0.26], [58, -14, 0.15], [68, -27, 0.12]], 0.19, 0.1);
    L3([[8, 30, 0.13], [24, 2, 0.3], [41, -22, 0.27], [58, -38, 0.17], [70, -48, 0.13]], 0.19, 0.1);
    L3([[8, 0, 0.12], [25, -30, 0.28], [44, -48, 0.24], [64, -60, 0.15], [80, -66, 0.12]], 0.19, 0.1);
    L3([[10, 90, 0.1], [28, 74, 0.25], [48, 58, 0.21], [66, 46, 0.12], [76, 38, 0.1]], 0.18, 0.09);
    for (const s of [-1, 1]) { L3([[16, s * 95, 0.1], [40, s * 86, 0.23], [66, s * 80, 0.19], [88, s * 76, 0.1]], 0.19, 0.09); L3([[20, s * 120, 0.1], [46, s * 112, 0.24], [72, s * 108, 0.2], [90, s * 118, 0.2]], 0.2, 0.09); }
    for (const [a, q] of [[180, 112], [150, 106], [-150, 106], [165, 84], [-165, 84], [128, 100], [-128, 100]]) L3([[14, a, 0.1], [40, a, 0.23], [q - 28, a + 5, 0.21], [q, a + 12, 0.2]], 0.24, 0.1);
    for (const [a, d] of [[-150, 20], [120, -14], [30, 16], [-70, 12], [175, -18]]) L3([[4, a + 180, 0.1], [12, a, 0.24], [27, a + d, 0.3], [40, a + d * 2, 0.33]], 0.17, 0.09);
  } else {
    hairs.push(tint(cap((p) => { const a = Math.abs(p); return a < 60 ? 45 + a * 0.28 : a < 100 ? 61.8 + (a - 60) * 0.85 : 95.8 + smoothstep(a, 100, 150) * 14; }, 0.1), L.hair));
    // combed back into the tie
    for (const p of [-52, -31, -10, 11, 32, 53]) put([[47 + Math.abs(p) * 0.2, p, 0], [36, p, 0.085], [16, p * 1.2, 0.1], [10, 180 - p, 0.1], [30, 180, 0.1]], 0.17, 0.05, 6);
    for (const s of [-1, 1]) for (const [a, p] of [[68, 72], [88, 92], [100, 116], [108, 142]]) put([[a, s * p, 0], [a * 0.8, s * (p + 8), 0.075], [48, s * 150, 0.09], [33, 180, 0.1]], 0.17, 0.05, 6);
    for (const s of [-1, 1]) put([[52, s * 60, 0.04], [70, s * 66, 0.075], [92, s * 68, 0.06], [112, s * 62, 0.03]], 0.05, 0.045, 2.4);
    for (const [a, b, c] of [[-1, 52, 0.05], [1, 57, 0.055]]) put([[34, a * 40, 0.1], [58, a * b, 0.15], [84, a * 64, 0.14], [106, a * 60, 0.09], [120, a * 50, 0.12]], c, 0.04, 2.2);
    put([[16, -40, 0.06], [32, 2, 0.16], [50, 34, 0.15], [72, 58, 0.07], [90, 68, 0.03]], 0.17, 0.07); put([[18, -44, 0.06], [34, -44, 0.13], [52, -54, 0.12], [74, -66, 0.03]], 0.16, 0.07);
    const base = at(37, -149, 0.12), dir = base.clone().normalize(), tie = tint(new THREE.TorusGeometry(0.15, 0.06, 12, 24), L.band);
    tie.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir)); tie.translate(dir.x * 0.05, dir.y * 0.05, dir.z * 0.05);
    const sweep = (pts, w, h, tip) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); return tint(skinOf(14, 24, (a, b) => {
      const q = c.getPoint(b), t = c.getTangent(b), O = V(-0.35, 0.1, -1); O.addScaledVector(t, -O.dot(t)).normalize(); const S = t.clone().cross(O), k = a * 2 * PI, f = Math.max(0.002, (0.42 + 0.58 * smoothstep(b, 0, 0.3)) * Math.max(0, 1 - b ** tip) ** 0.75);
      return q.addScaledVector(S, Math.cos(k) * w * f).addScaledVector(O, Math.sin(k) * h * f); }), L.hair); };
    tail.position.copy(base); tail.scale.setScalar(0.94);
    mesh(tail, [tie, sweep([V(0, 0, 0), V(-0.1, 0.34, -0.2), V(-0.48, 0.42, -0.4), V(-0.98, 0.06, -0.44), V(-1.12, -0.7, -0.36), V(-1.08, -1.4, -0.24), V(-1.34, -2.0, -0.1)], 0.34, 0.28, 2.8), sweep([V(0, 0, -0.04), V(0, 0.22, -0.3), V(-0.3, 0.2, -0.58), V(-0.66, -0.3, -0.62), V(-0.78, -1.0, -0.52), V(-0.86, -1.75, -0.34)], 0.27, 0.22, 2.6), sweep([V(0, 0, 0), V(-0.2, 0.36, -0.1), V(-0.7, 0.36, -0.26), V(-1.2, -0.1, -0.26), V(-1.3, -0.75, -0.16), V(-1.5, -1.25, 0)], 0.16, 0.13, 2.4)], M.hair);
    skull.add(tail);
  }
  // Follow the temple contour so the band stays fitted in profile.
  const ribbon = (center, width, lift, color) => tint(skinOf(80, 8, (u, v) => {
    const angle = u * 360;
    const theta = center + 10 * (1 - Math.cos(angle * RAD)) + width * (v - 0.5);
    const depth = 0.052 + 0.113 * smoothstep(Math.abs(Math.sin(angle * RAD / 2)), 0.26, 0.66);
    return at(theta, angle, depth + lift + 0.012 * Math.sin(v * PI));
  }), color);
  hairs.push(ribbon(61, 10, 0, L.trim), ribbon(63, 1.6, 0.014, '#fff5e4'));
  const hair = plump(mesh(skull, hairs, M.hair));

  /* Face */
  const mug = new THREE.Group(); skull.add(mug);
  const EX = 0.36, EY = -0.065, MY = -0.435, INK = '#2a140c';
  const on = ([g, p], colour, dy = 0) => tint(g.translate(p.x, p.y + dy, p.z), colour), two = (f) => [-1, 1].flatMap(f), sx = (s, l) => l.map(([x, y]) => [s * x, y]);
  mesh(mug, two((s) => [[0.46, -0.25, 0.023], [0.54, -0.29, 0.018], [0.39, -0.30, 0.016], [0.49, -0.35, 0.014]].map(([x, y, r]) =>
    on(patch(s * x, y, r, ...oval(r * 0.8), 0.008), '#955434'))), M.line, false);
  const eyes = new THREE.Group(); mug.add(eyes); eyes.position.y = EY;
  const eyeAt = (g) => g.translate(0, -EY, 0);
  // white, iris, pupil, light and a lid line
  const lid = (k) => 0.186 * Math.sqrt(Math.max(0, 1 - k * k)) ** 0.9, low = (k) => -0.158 * Math.sqrt(Math.max(0, 1 - k * k));
  mesh(eyes, two((s) => [eyeAt(on(patch(s * EX, EY, 0.188, lid, low, 0.004, 0.02), '#ffffff'))]), M.line, false);
  mesh(eyes, two((s) => [eyeAt(on(patch(s * (EX - 0.004), EY + 0.012, 0.155, ...oval(0.165), 0.026, 0.008), '#64341f'))]), M.eye, false);
  mesh(eyes, two((s) => [eyeAt(on(patch(s * (EX - 0.004), EY + 0.02, 0.107, ...oval(0.124), 0.037, 0.001), '#120805')), eyeAt(on(patch(s * EX + 0.042, EY + 0.085, 0.046, ...oval(0.05), 0.041, 0.001), '#ffffff')), eyeAt(on(patch(s * EX - 0.05, EY - 0.07, 0.02, ...oval(0.022), 0.041, 0.001), '#ffffff'))]), M.flat, false);
  const lash = [-1, -0.75, -0.4, 0, 0.4, 0.75, 1];
  mesh(eyes, two((s) => [eyeAt(tint(stroke(lash.map((k) => [s * (EX + k * 0.192), EY + lid(k * 0.97) + 0.004]), boy ? 0.021 : 0.028, 0.02), INK)), ...(boy ? [] : [eyeAt(tint(stroke([[s * (EX + 0.165), EY + 0.09], [s * (EX + 0.215), EY + 0.13], [s * (EX + 0.245), EY + 0.19]], 0.014, 0.016), INK))])]), M.line, false);
  const drawn = (lines, r = 0.032) => mesh(mug, lines.map((l) => tint(stroke(l, r), INK)), M.line, false);
  const shut = {
    happy: drawn(two((s) => [sx(s, [[EX - 0.17, EY - 0.05], [EX - 0.1, EY + 0.06], [EX, EY + 0.1], [EX + 0.1, EY + 0.06], [EX + 0.17, EY - 0.05]])])),
    calm: drawn(two((s) => [sx(s, [[EX - 0.14, EY + 0.02], [EX - 0.075, EY - 0.055], [EX, EY - 0.08], [EX + 0.075, EY - 0.055], [EX + 0.14, EY + 0.02]])])),
  };
  const brows = drawn(two((s) => [sx(s, [[EX - 0.14, EY + 0.325], [EX - 0.02, EY + 0.362], [EX + 0.1, EY + 0.345], [EX + 0.18, EY + 0.285]])]), boy ? 0.036 : 0.025);
  const open = (w, up, down, teeth) => {
    const l = [on(patch(0, 0, w, (k) => up * k * k, (k) => up * k * k - down * Math.sqrt(1 - k * k), 0.006), '#6b1a12')].slice(1);
    l.push(on(patch(0, MY, w, (k) => up * k * k, (k) => up * k * k - down * Math.sqrt(1 - k * k), 0.006), '#6b1a12'), on(patch(0, MY - down * 0.62, w * 0.55, (k) => 0.05 * Math.sqrt(1 - k * k), (k) => -down * 0.3 * Math.sqrt(1 - k * k), 0.01, 0.012), '#f07a55'));
    if (teeth) l.push(on(patch(0, MY, w * 0.78, (k) => up * k * k * 0.6 - 0.002, (k) => up * k * k * 0.6 - 0.05 * Math.sqrt(1 - k ** 4), 0.012, 0.004), '#ffffff'));
    return mesh(mug, l, M.line, false);
  };
  const curve = (w, d) => [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((k) => [k * w, MY + d * (1.35 * k * k - 0.75)]);
  const mouths = { smile: drawn([curve(0.19, 0.075)], 0.028), grin: open(0.21, 0.03, 0.21, true), wide: open(0.13, 0.01, 0.19, false), chew: drawn([curve(0.075, 0.03)], 0.026), full: drawn([curve(0.165, 0.08)], 0.024), oh: open(0.055, 0, 0.085, false) };
  // pivots, so a mouth can open and close around its own middle
  for (const k in mouths) { const m = mouths[k]; m.geometry.translate(0, -MY, 0); m.position.y = MY; m.userData.w = 0; m.visible = false; }

  /* Hands: open, and closed as a morph target. Fingers point along +y, the palm faces +z. */
  const handGeo = (side, curl) => {
    const G = '#2b313b', l = [tint(move(blob(0.122, 0.118, 0.068, 2.3), 0, 0.055, 0), G)], t = -side;
    [-0.078, -0.026, 0.026, 0.078].forEach((x, i) => {
      const len = [0.1, 0.125, 0.125, 0.095][t > 0 ? 3 - i : i], r = 0.034;
      const c = new THREE.QuadraticBezierCurve3(V(x, 0.12, 0), V(x * 1.02, 0.12 + len * (1 - curl * 0.25), curl * 0.05), V(x, 0.12 + len * (1.25 - curl * 1.45), curl * 0.15 + 0.012));
      l.push(tint(skinOf(10, 12, (u, v) => { const k = clamp((v * 12 - 3) / 6, 0, 1), over = Math.max(0, 3 - v * 12, v * 12 - 9) / 3, q = c.getPoint(k), T = c.getTangent(k), S = V(1, 0, 0), N = T.clone().cross(S).normalize(), f = r * Math.max(0.02, Math.cos(over * PI / 2)); return q.addScaledVector(T, Math.sin(over * PI / 2) * r * (v < 0.5 ? -1 : 1)).addScaledVector(S, Math.cos(u * 2 * PI) * f).addScaledVector(N, Math.sin(u * 2 * PI) * f); }), L.skin));
    });
    l.push(tint(move(capsule(0.036, 0.085, 0.033), t * 0.085, 0.045, 0.01 + curl * 0.035, curl * -0.7, 0, t * lerp(2.3, 2.75, curl)), L.skin));
    l.push(tint(move(blob(0.094, 0.08, 0.072), 0, -0.012, 0), G));
    return mergeGeometries(l);
  };
  const hands = [1, -1].map((side) => {
    const g = handGeo(side, 0.12), f = handGeo(side, 1), m = mesh(fig, [g], M.body);
    g.morphAttributes.position = [f.attributes.position]; g.morphAttributes.normal = [f.attributes.normal]; m.updateMorphTargets(); m.frustumCulled = false; return m;
  });
  const tools = [0, 1].map((i) => {
    const g = new THREE.Group(), end = (y, d) => { const c = new THREE.CylinderGeometry(d, d, 0.115, 6, 1), q = c.toNonIndexed(); q.computeVertexNormals(); q.deleteAttribute('uv'); return tint(q.translate(0, y, 0), '#2b313b'); }, ring = (y) => { const q = new THREE.CylinderGeometry(0.062, 0.062, 0.13, 20).toNonIndexed(); q.deleteAttribute('uv'); return tint(q.translate(0, y, 0), L.trim); };
    mesh(g, [end(0.2, 0.125), end(-0.2, 0.125), ring(0.202), ring(-0.202)], M.body); mesh(g, [capsule(0.032, 0.3).translate(0, 0.15, 0)], M.metal); fig.add(g); return g;
  });

  /* Treadmill: comes up under the feet for a run */
  const gym = new THREE.Group(), DECK = 0.17, beltTex = (() => { const cv = document.createElement('canvas'); cv.width = 8; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#23272e'; c.fillRect(0, 0, 8, 64); c.fillStyle = '#4a525e'; c.fillRect(0, 0, 8, 7); const q = new THREE.CanvasTexture(cv); q.colorSpace = THREE.SRGBColorSpace; q.wrapS = q.wrapT = THREE.RepeatWrapping; q.repeat.set(1, 6); return q; })();
  const box = (a, b, c, x, y, z) => new RoundedBoxGeometry(a * 2, b * 2, c * 2, 4, Math.min(a, b, c) * 0.7).translate(x, y, z), pole = (x) => { const c = new THREE.CatmullRomCurve3([V(x, 0.1, 0.9), V(x, 0.9, 1.0), V(x, 1.42, 1.08)]); return skinOf(12, 14, (u, v) => { const q = c.getPoint(v), a = u * 2 * PI; return q.add(V(Math.cos(a) * 0.045, 0, Math.sin(a) * 0.045)); }); };
  mesh(gym, [tint(box(0.54, 0.08, 1.12, 0, 0.075, 0), '#e9ebef'), tint(box(0.065, 0.045, 1.06, -0.465, 0.15, 0), '#343b46'), tint(box(0.065, 0.045, 1.06, 0.465, 0.15, 0), '#343b46'), tint(box(0.42, 0.03, 0.97, 0, 0.128, -0.06), '#23272e'), tint(box(0.54, 0.11, 0.16, 0, 0.13, 0.98), L.trim), tint(pole(-0.47), '#c9ced6'), tint(pole(0.47), '#c9ced6'), tint(box(0.52, 0.045, 0.045, 0, 1.4, 1.07), '#343b46'), tint(move(blob(0.27, 0.15, 0.04, 5, -9, 28), 0, 1.5, 1.09, -0.35), L.trim)].map((g) => (g.index ? g.toNonIndexed() : g)), M.body);
  const beltMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.86).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.8 })); beltMesh.position.set(0, DECK - 0.004, -0.08); beltMesh.receiveShadow = true; gym.add(beltMesh); gym.visible = false; world.add(gym);

  /* Shoes */
  const shoes = [1, -1].map(() => mesh(fig, [
    tint(move(blob(0.182, 0.157, 0.285, 2.35, -0.09, 26), 0, 0.15, 0.075), L.shoe), tint(move(blob(0.193, 0.058, 0.305, 2.7, -9, 26), 0, 0.05, 0.08), L.trim),
    tint(move(blob(0.108, 0.07, 0.1, 2.2), 0, 0.27, -0.03), L.legs), ...[[0.302, 0.115, 0.55], [0.282, 0.175, 0.65], [0.25, 0.235, 0.78]].map(([y, z, a]) => tint(move(blob(0.095, 0.016, 0.02, 2, -9, 10), 0, y, z, a), L.trim))], M.body)); shoes.forEach((m) => { m.castShadow = false; });

  /* The bending body */
  const S = new Skin(), P = { torso: S.part(40, ROWS + 3, L.top), hips: S.part(28, 12, L.legs), neck: S.part(18, 5, L.skin) };
  const limb = (nu, rows, colour) => ({ p: S.part(nu, rows.length, colour), rows });
  // rows: how far down the limb, thickness when fit, thickness when chubby
  const cuffed = (t, a, b, c, d) => [[t, a, b], [t + 0.012, a * 0.97, b * 0.97], [t + 0.004, c + 0.012, d + 0.012], [t - 0.05, c, d]];
  const armRows = [
    [[[-0.12, 0.02, 0.03], [-0.1, 0.085, 0.12], [-0.055, 0.122, 0.165], [0.01, 0.136, 0.19], [0.1, 0.136, 0.2], [0.22, 0.128, 0.198], [0.35, 0.12, 0.19], [0.5, 0.112, 0.178], [0.65, 0.108, 0.168], [0.8, 0.1, 0.15], [0.95, 0.086, 0.115], [1, 0.08, 0.096], [1.03, 0.05, 0.06]].map(([t, a, b]) => [t, a * (boy ? 1 : 0.93), b]), L.skin],
    [[[-0.14, 0.015, 0.02], [-0.09, 0.125, 0.17], [0, 0.161, 0.22], [0.18, 0.154, 0.22], [0.26, 0.147, 0.215]], L.top],
    [cuffed(0.28, 0.148, 0.216, 0.125, 0.196), '#fff5e4'],
  ];
  const sock = [[[0.7, 0.09, 0.14], [0.7, 0.122, 0.17], [0.73, 0.13, 0.178], [0.79, 0.127, 0.17], [0.86, 0.115, 0.15], [1.02, 0.1, 0.13]], '#ffffff'];
  const legRows = [[(boy
    ? [[-0.12, 0.17, 0.25], [0, 0.205, 0.29], [0.15, 0.206, 0.29], [0.3, 0.194, 0.274], [0.45, 0.182, 0.258], [0.58, 0.172, 0.24], [0.66, 0.16, 0.222], [0.68, 0.142, 0.2], [0.75, 0.138, 0.19], [0.755, 0.11, 0.16]]
    : [[-0.12, 0.17, 0.25], [0, 0.198, 0.285], [0.15, 0.192, 0.28], [0.3, 0.176, 0.262], [0.45, 0.158, 0.238], [0.58, 0.146, 0.22], [0.7, 0.136, 0.198], [0.75, 0.128, 0.184], [0.755, 0.11, 0.16]]), L.legs], sock];
  const arms = [1, -1].map((side) => ({ side, l1: 0.55, l2: 0.52, segs: [...armRows, ...(true ? [[[[0.855, 0.09, 0.125], [0.86, 0.112, 0.146], [0.875, 0.117, 0.151], [0.93, 0.112, 0.145], [0.945, 0.107, 0.139], [0.95, 0.08, 0.11]], L.trim]] : [])].map(([r, c]) => limb(16, r, c)) }));
  const legs = [1, -1].map((side) => ({ side, l1: 0.485, l2: 0.485, segs: legRows.map(([r, c], i) => { const q = limb(18, r, c); if (!i) q.p.kind = side > 0 ? 2 : 3; return q; }) }));
  P.torso.kind = 1; P.collar = S.part(28, 7, L.skin); if (!boy) P.hem = S.part(40, 7, L.trim);
  const body = new THREE.Mesh(S.build(), M.body); body.castShadow = body.receiveShadow = true; fig.add(body);
  const BN = 13, patchGeo = new THREE.PlaneGeometry(1, 1, BN - 1, BN - 1), chip = new THREE.Mesh(patchGeo, new THREE.MeshPhysicalMaterial({ map: badge(), roughness: 0.5, alphaTest: 0.5 })); chip.receiveShadow = true; chip.frustumCulled = false; fig.add(chip);

  /* Floor: progress ring, contact shadow, glow */
  const RR = 1.36, RW = 0.105, ringU = { uHot: { value: 0 }, uSoon: { value: 0 }, uGlow: { value: 0 }, uTrack: { value: new THREE.Color() } };
  const ringMat = new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.35, clearcoatRoughness: 0.15, envMapIntensity: 0.4, specularIntensity: 0.4 });
  ringMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ringU);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vR;\nvoid main() {\nvR = position;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vR; uniform float uHot, uSoon, uGlow; uniform vec3 uTrack;
      float arc(float end, float s, float q) { float L = 6.28318 * ${RR.toFixed(2)}; if (end <= .001) return 0.; if (end >= .999) return 1.; float e = end * L; float d = s <= e ? 0. : s - e; if (s > e + .2) d = L - s; float w = ${RW.toFixed(3)};
        float inside = (s <= e) ? 1. : 1. - smoothstep(w * .92, w, length(vec2(d, q))); return inside; }
      void main() {`)
      .replace('#include <emissivemap_fragment>', `float ang = atan(vR.x, -vR.z); if (ang < 0.) ang += 6.28318; float rad = length(vR.xz), along = ang * ${RR.toFixed(2)};
        float a = arc(uHot, along, rad - ${RR.toFixed(2)}), b = arc(min(1., uHot + uSoon), along, rad - ${RR.toFixed(2)}) * step(.001, uSoon) * (1. - a);
        vec3 hue = vec3(1., .15, .003) * a + vec3(.003, .337, 1.) * b; diffuseColor.rgb = mix(uTrack, hue * .12, a + b); totalEmissiveRadiance += hue * (.82 + uGlow * .1);`);
  };
  const ring = new THREE.Mesh(skinOf(96, 12, (u, v) => { const a = u * 2 * PI, k = v * 2 * PI, r = RR + Math.sign(Math.cos(k)) * Math.abs(Math.cos(k)) ** 0.8 * RW; return V(Math.sin(a) * r, 0.035 + Math.sin(k) * 0.04, Math.cos(a) * r); }), ringMat); ring.position.y = -DROP; world.add(ring);
  // a closed ring is not star shaped around the origin, so check the side that faces up
  if (ring.geometry.attributes.normal.getY(3 * 96) < 0) { const i = ring.geometry.index.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; ring.geometry.computeVertexNormals(); }
  const floorU = { uFeet: { value: [V(0, 0, 0), V(0, 0, 0)] }, uShade: { value: 0.3 }, uGlow: { value: 0 }, uBody: { value: 1 } };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.ShaderMaterial({ uniforms: floorU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main() { p = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 p; uniform vec3 uFeet[2]; uniform float uShade, uGlow, uBody; void main() {
      float s = 0.; for (int i = 0; i < 2; i++) { vec2 d = (p - uFeet[i].xy - vec2(0., .06)) / vec2(.27, .4); s = max(s, exp(-dot(d, d) * 1.1) * uFeet[i].z); }
      float wide = exp(-dot(p / vec2(.85, .7), p / vec2(.85, .7))) * uBody; float r = (length(p) - ${RR.toFixed(2)});
      float under = exp(-pow((r + .02) / .16, 2.)) * .35; float shade = clamp(s * .8 + wide * .55 + under * .5, 0., 1.) * uShade;
      float glow = exp(-pow(r / .21, 2.)) * uGlow * .5; float a = max(shade, glow); gl_FragColor = vec4(mix(vec3(0.), vec3(1., .15, .003), glow / max(.0001, shade + glow)), a);
      #include <colorspace_fragment>
      }` }));
  floor.rotation.x = -PI / 2; floor.position.y = 0.002 - DROP; floor.renderOrder = -5; world.add(floor);

  /* Confetti */
  const BITS = 46, bits = new THREE.InstancedMesh(new RoundedBoxGeometry(0.1, 0.1, 0.03, 1, 0.012), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 1 }), BITS), bit = new THREE.Object3D();
  for (let i = 0; i < BITS; i++) bits.setColorAt(i, new THREE.Color(i % 2 ? ORANGE : BLUE));
  bits.visible = false; bits.frustumCulled = false; world.add(bits);

  const theme = (d) => {
    key.intensity = d ? 1.75 : 1.85; sky.intensity = d ? 0.62 : 0.85; rim.intensity = d ? 1.5 : 0.7;
    ringU.uTrack.value.set(d ? '#4a4a50' : '#c2c2ca'); floorU.uShade.value = d ? 0.55 : 0.3;
  };
  theme(dark);

  /* ---------- Bones ---------- */
  const fitRows = spline(TORSO[who], ROWS), fatRows = spline(TORSO.chub, ROWS), R = fitRows.map((r) => [...r]);
  if (!boy) fitRows.forEach((r) => { const k = 1 - 0.055 * smoothstep(r[0], 1.9, 2.25) - 0.05 * Math.exp(-(((r[0] - 1.6) / 0.2) ** 2)) + 0.03; r[1] *= k; r[2] *= 1.05; r[3] *= 1.03; });
  const st = { c: 0, jx: 0, jy: 0, jz: 0, hip: V(0, 0, 0), roll: 0, hipRoll: 0, pitch: 0, yaw: 0, breath: 0 };
  const eul = new THREE.Euler(), rotM = new THREE.Matrix4();
  /** Bends a resting point with the spine. */
  const spine = (p, full) => {
    const s = full ? 1 : smoothstep(p.y, HIP, 2.2), q = 1 - s; eul.set(st.pitch * s, st.yaw * s, st.roll * s + st.hipRoll * q); rotM.makeRotationFromEuler(eul);
    p.y -= HIP; p.applyMatrix4(rotM); p.y += HIP; return p.add(st.hip);
  };
  const pecs = (p) => { if (false && p.z > 0) p.z += 0.06 * Math.max(0, 1 - st.c) * Math.exp(-(((p.y - 2.1) / 0.14) ** 2) - ((Math.abs(p.x) - 0.21) / 0.14) ** 2); return p; };
  const wob = (p, front) => { const g = Math.exp(-(((p.y - 1.5) / 0.36) ** 2)) * (0.25 + 0.75 * Math.max(0, front)) * st.c; p.x += st.jx * g; p.y += st.jy * g; p.z += st.jz * g; return p; };
  const PX = 2.25;
  const shell = (row, a, k = 1) => { const s = Math.sin(a), c = Math.cos(a), e = 2 / (PX - 0.2 * st.c); return pecs(wob(V(Math.sign(s) * Math.abs(s) ** e * row[1] * k, row[0], Math.sign(c) * Math.abs(c) ** e * (c > 0 ? row[2] : row[3]) * k), c)); };
  const rowAt = (y) => { let i = 0; while (i < ROWS - 2 && R[i + 1][0] > y) i++; const f = clamp((R[i][0] - y) / (R[i][0] - R[i + 1][0]), 0, 1); return R[i].map((v, k) => lerp(v, R[i + 1][k], f)); };
  /** A point on the front of the shirt, bent with the body. */
  const onShirt = (x, y, lift = 0) => {
    const row = rowAt(y), e = 2 / (PX - 0.2 * st.c), g = (dx, dy) => { const r = dy ? rowAt(y + dy) : row, a = Math.asin(clamp(Math.abs((x + dx) / r[1]) ** (1 / e), 0, 0.999)) * Math.sign(x + dx || 1); return shell(r, a); };
    const p = g(0, 0), n = g(0.02, 0).sub(g(-0.02, 0)).cross(g(0, 0.02).sub(g(0, -0.02))).normalize();
    p.addScaledVector(n, lift); const q = spine(p.clone()), m = spine(p.clone().addScaledVector(n, 0.05)).sub(q).normalize(); return { p: q, n: m };
  };
  const reach = (A, C, l1, l2, pole) => {
    const d = C.clone().sub(A); let D = d.length(); const max = (l1 + l2) * 0.996;
    if (D > max * 1.07) { d.multiplyScalar(max * 1.07 / D); D = max * 1.07; C = A.clone().add(d); }
    const k = Math.max(1, D / max); l1 *= k; l2 *= k; d.divideScalar(D);
    const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return { A, B: A.clone().addScaledVector(d, a).addScaledVector(n, h), C, side: d.clone().cross(n).normalize() };
  };
  const q1 = V(0, 0, 0), q2 = V(0, 0, 0);
  /** Point and direction along a bent limb, rounded at the joint. */
  const along = ({ A, B, C }, t, P, T) => {
    const m = 0.5, r = 0.2;
    if (t < m - r) { T.copy(B).sub(A); P.copy(A).addScaledVector(T, t / m); }
    else if (t > m + r) { T.copy(C).sub(B); P.copy(B).addScaledVector(T, (t - m) / m); }
    else { q1.copy(A).lerp(B, (m - r) / m); q2.copy(B).lerp(C, r / m); const k = (t - m + r) / (2 * r); P.set(0, 0, 0).addScaledVector(q1, (1 - k) * (1 - k)).addScaledVector(B, 2 * k * (1 - k)).addScaledVector(q2, k * k); T.copy(B).sub(q1).multiplyScalar(1 - k).addScaledVector(q2.clone().sub(B), k); }
    T.normalize();
  };
  const cP = V(0, 0, 0), cT = V(0, 0, 0), cN = V(0, 0, 0);
  const tube = (seg, bone) => seg.rows.forEach(([t, a, b], j) => {
    along(bone, t, cP, cT); cN.copy(bone.side).cross(cT).normalize(); const r = lerp(a, b, clamp(st.c, 0, 1.1)), { nu } = seg.p;
    for (let i = 0; i < nu; i++) { const k = (i / nu) * 2 * PI, s = Math.sin(k) * r, c = Math.cos(k) * r; S.put(seg.p, i, j, cP.x + bone.side.x * c + cN.x * s, cP.y + bone.side.y * c + cN.y * s, cP.z + bone.side.z * c + cN.z * s); }
  });

  const flesh = (pose) => {
    const c = st.c, put = (p, i, j, v) => S.put(p, i, j, v.x, v.y, v.z);
    for (let j = 0; j < ROWS; j++) { const a = fitRows[j], b = fatRows[j], up = Math.exp(-(((a[0] - 2.02) / 0.28) ** 2)) * st.breath; for (let k = 0; k < 4; k++) R[j][k] = lerp(a[k], b[k], c); R[j][1] += up * 0.012; R[j][2] += up * 0.022 + st.breath * 0.018 * c * Math.exp(-(((a[0] - 1.55) / 0.3) ** 2)); }
    const last = R[ROWS - 1], hem = [[-0.018, 0.985], [-0.012, 0.93], [0.06, 0.86]];
    for (let j = 0; j < ROWS + 3; j++) { const e = j - ROWS, row = e < 0 ? R[j] : [last[0] + hem[e][0], last[1], last[2], last[3]], k = e < 0 ? 1 : hem[e][1]; for (let i = 0; i < 40; i++) put(P.torso, i, j, spine(shell(row, (i / 40) * 2 * PI, k))); }
    for (let j = 0; j < 12; j++) { const t = (j / 11) * PI, y = 1.2 + Math.cos(t) * lerp(0.24, 0.27, c), r = Math.max(0.004, Math.sin(t) ** 0.8); for (let i = 0; i < 28; i++) { const a = (i / 28) * 2 * PI, z = Math.cos(a); put(P.hips, i, j, spine(V(Math.sin(a) * r * lerp(0.375, 0.7, c), y, z * r * (z > 0 ? lerp(0.25, 0.41, c) : lerp(0.285, 0.41, c))))); } }
    const top = spine(V(0, 2.42, 0)), nk = head.position;
    for (let j = 0; j < 5; j++) { const f = j / 4, r = lerp(boy ? 0.155 : 0.12, 0.19, c) * (1 + 0.12 * (1 - f) ** 2), y = lerp(top.y, nk.y + 0.16, f), x = lerp(top.x, nk.x, f), z = lerp(top.z, nk.z, f) - 0.01; for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * PI; S.put(P.neck, i, j, x + Math.sin(a) * r, y, z + Math.cos(a) * r); } }
    { const n = 7, w = 0.09; for (let j = 0; j < n; j++) { const k = (j / (n - 1)) * PI * 1.5 - PI * 0.35, r = w + Math.cos(k) * 0.026, y = 2.485 + Math.sin(k) * 0.024; for (let i = 0; i < 28; i++) { const a = (i / 28) * 2 * PI; put(P.collar, i, j, spine(V(Math.sin(a) * r * 1.02, y - Math.cos(a) * 0.028, Math.cos(a) * r * 0.97 + 0.006))); } } }
    if (!boy) {
      [[0.02, 0.97], [0.01, 1.012], [-0.01, 1.02], [-0.085, 1.01], [-0.105, 0.985], [-0.105, 0.93], [-0.04, 0.86]].forEach(([dy, k], j) => { const row = [last[0] + dy, last[1], last[2], last[3]]; for (let i = 0; i < 40; i++) put(P.hem, i, j, spine(shell(row, (i / 40) * 2 * PI, k))); });
    }
    arms.forEach((a, i) => { const A = spine(V(a.side * lerp(boy ? 0.4 : 0.35, 0.62, c), lerp(2.2, 2.165, c), 0), true), h = pose.hand[i], b = reach(A, h.p, a.l1, a.l2, h.pole); a.segs.forEach((s) => tube(s, b)); const m = hands[i]; m.position.copy(b.C); m.quaternion.copy(h.q); m.morphTargetInfluences[0] = h.curl; m.scale.setScalar(lerp(boy ? 1.02 : 0.96, 1.12, c)); });
    legs.forEach((l, i) => { const f = pose.foot[i], A = spine(V(l.side * lerp(0.18, 0.34, c), 1.2, 0)), C = V(f.x, f.y + 0.27 - DROP, f.z).add(V(0, 0, 0)), b = reach(A, C, l.l1, l.l2, V(l.side * 0.18 + f.turn, 0, 1)); l.segs.forEach((s) => tube(s, b)); const m = shoes[i]; m.rotation.set(f.pitch, l.side * lerp(0.16, 0.3, c), 0); m.position.set(b.C.x, b.C.y - 0.27, b.C.z).add(V(0, 0.27, 0).sub(V(0, 0.27, 0).applyEuler(m.rotation))); m.scale.setScalar(lerp(boy ? 1.16 : 1.08, 1.18, c)); });
    S.finish();
    { const p = patchGeo.attributes.position, n = patchGeo.attributes.normal, y0 = boy ? 1.985 : 1.9, r = 0.135; for (let j = 0; j < BN; j++) for (let i = 0; i < BN; i++) { const o = onShirt(((i / (BN - 1)) * 2 - 1) * r, y0 - ((j / (BN - 1)) * 2 - 1) * r, 0.006), k = j * BN + i; p.setXYZ(k, o.p.x, o.p.y, o.p.z); n.setXYZ(k, o.n.x, o.n.y, o.n.z); } p.needsUpdate = n.needsUpdate = true; }
  };

  /* ---------- Poses. Written for a figure that holds its spoon on +x, mirrored with H. ---------- */
  const quat = (F, D, P) => { // fingers, then where the thumb or the palm points
    const f = F.clone().normalize(), s = H * F.side; let p;
    if (P) p = P.clone().addScaledVector(f, -P.dot(f)).normalize(); else { const d = D.clone().addScaledVector(f, -D.dot(f)).normalize(); p = d.cross(f).multiplyScalar(-s); }
    return new THREE.Quaternion().setFromRotationMatrix(rotM.makeBasis(f.clone().cross(p), f, p));
  };
  /** side 1 is the holding hand, -1 the free one. */
  const grip = (side, x, y, z, F, { D, P, pole = [0.7, -0.6, -0.6], curl = 0.3 }) => {
    const m = H * side, v = ([a, b, c]) => V(a * m, b, c), f = v(F); f.side = side;
    return { p: v([x, y, z]), q: quat(f, D && v(D), P && v(P)), pole: v(pole).normalize(), curl };
  };
  const mixHand = (a, b, w) => ({ p: a.p.clone().lerp(b.p, w), q: a.q.clone().slerp(b.q, w), pole: a.pole.clone().lerp(b.pole, w).normalize(), curl: lerp(a.curl, b.curl, w) });
  const both = (f) => [f(1), f(-1)], W = boy ? 0.6 : 0.55;
  const [HOLD, REST] = both((q) => grip(q, W, 1.27, 0.1, [0.05, -1, 0.14], { D: [-0.12, 0, 1], curl: 1, pole: [0.5, -0.1, -1] }));
  const TOP = both((q) => grip(q, W - 0.02, 2.02, 0.42, [-0.05, 1, 0.12], { D: [-0.1, 0.12, -1], curl: 1, pole: [0.4, -1, -0.5] }));
  const PROUD = both((q) => grip(q, W + 0.32, 2.36, 0.24, [-0.12, 1, 0.05], { D: [0.15, 0, -1], curl: 1, pole: [0.9, -0.8, 0] }));
  const UP = both((q) => grip(q, 1.2, 2.82, 0.1, [0.3, 1, 0], { D: [-1, 0.3, -0.2], curl: 1, pole: [0.6, -1, -0.1] })), WIDE = PROUD;
  /** One dumbbell on its way from the hip to the shoulder. */
  const lift = (h, i, k) => { const q = mixHand(h, TOP[i], k); q.p.z += Math.sin(k * PI) * 0.2; return q; };
  const rep = (t, n, len) => { const u = (t % len) / len; return t > n * len ? 0 : smoothstep(u, 0, 0.42) * (1 - smoothstep(u, 0.52, 0.98)); };

  const env = (t, len, a = 0.35, b = 0.4) => smoothstep(t, 0, a) * (1 - smoothstep(t, len - b, len));
  // Each move changes the pose for a while. k is 0 to 1 and fades it in and out.
  const MOVES = {
    wave: { len: 2.7, run(t, p) { const k = env(t, 2.7), w = Math.sin((t - 0.3) * 13) * smoothstep(t, 0.3, 0.6); p.hand[1] = mixHand(p.hand[1], grip(-1, 0.98 + w * 0.09, 2.74, 0.34, [0.2 + w * 0.42, 1, 0.1], { P: [0, 0, 1], curl: 0.02, pole: [0.8, -1, -0.1] }), k); p.roll += 0.06 * H * k; p.head.z += -0.1 * H * k; p.hip.x += 0.03 * H * k; p.happy = Math.max(p.happy, k > 0.5 ? 1 : 0); p.grin = k > 0.4; } },
    jog: { len: 3.2, run(t, p) {
      const k = env(t, 3.2, 0.4, 0.5), w = t * 2 * PI * 1.75, s = Math.sin(w);
      p.foot.forEach((f, i) => { const u = Math.max(0, i ? -s : s); f.y += k * u * 0.36; f.z += k * u * 0.1; f.pitch += k * u * 0.5; });
      p.hip.y += k * (Math.abs(Math.cos(w)) ** 1.5 * 0.055 - 0.045); p.hip.x += k * -s * 0.02; p.pitch += k * 0.05; p.yaw += k * s * 0.09; p.hipRoll += k * s * 0.03;
      p.hand = p.hand.map((h, i) => { const side = i ? -1 : 1, f = (side * H > 0 ? -s : s); return mixHand(h, grip(side, 0.62 - 0.05 * f, 1.8 + 0.13 * f, 0.36 + 0.24 * f, [-0.3, 0.45 + 0.25 * f, 1], { D: [0.2, 1, -0.35], curl: 1, pole: [0.45, -0.7, -1] }), k); });
      p.grin = k > 0.5;
    } },
    stretch: { len: 3.6, run(t, p) { const k = env(t, 3.6, 0.6, 0.6), l = Math.sin((t - 0.3) * 2.1) * k; p.hand = p.hand.map((h, i) => mixHand(h, WIDE[i], k)); p.roll += l * 0.24 * H; p.hipRoll -= l * 0.05 * H; p.hip.x -= l * 0.07 * H; p.head.z += l * 0.1 * H; p.pitch -= 0.07 * k; p.shut = k > 0.7 && t < 2.6 ? 1 : 0; } },
    hop: { len: 1.5, run(t, p) { jump(t, p, 0.14); const k = env(t, 1.3, 0.25, 0.5); p.hand = p.hand.map((h, i) => mixHand(h, WIDE[i], k * 0.4 * (1 - proud))); p.grin = t > 0.2 && t < 1.2; } },
    bite: { len: 1.5, run(t, p) { const k = rep(t, 1, 1.5) * (1 - proud); p.hand = p.hand.map((h, i) => lift(h, i, k)); p.happy = env(t, 1.5) > 0.5 ? 1 : 0; p.grin = t > 0.2; } },
    cheer: { len: 2.1, run(t, p) { jump(t, p, 0.26, 0.52); const k = env(t, 2.1, 0.3, 0.6); p.hand = p.hand.map((h, i) => mixHand(h, UP[i], k)); p.happy = 1; p.grin = true; p.head.x -= 0.1 * k; } },
    // workout
    squat: { len: 6, run(t, p) {
      const k = env(t, 6, 0.6, 0.5), q = rep(clamp(t - 0.6, 0, 5), 3, 1.6);
      p.foot.forEach((f) => { f.x *= 1 + 0.55 * k; f.y += Math.sin(k * PI) * 0.05; f.turn *= 1 + k; });
      p.hip.y -= 0.36 * q; p.hip.z -= 0.17 * q; p.pitch += 0.26 * q; p.head.x -= 0.2 * q;
      p.hand = p.hand.map((h, i) => mixHand(h, grip(i ? -1 : 1, 0.3, 2.0 + 0.16 * q, 0.92, [-0.12, 0.12, 1], { P: [0, -1, 0], curl: 0.12, pole: [0.8, -1, 0] }), k * (0.35 + 0.65 * Math.max(q, 0.25)))); p.grin = q < 0.3 && k > 0.8;
    } },
    jacks: { len: 5.2, run(t, p) {
      const k = env(t, 5.2, 0.35, 0.4), w = Math.max(0, t - 0.2) * 2 * PI / 0.96, q = (1 - Math.cos(w)) / 2, a = lerp(0.2, 2.32, q), up = Math.abs(Math.sin(w / 2 + PI / 4) * Math.cos(w / 2 + PI / 4)) * 2;
      p.foot.forEach((f, i) => { f.x += (i ? -1 : 1) * 0.3 * q * k; f.y += up * 0.05 * k; }); p.air += up * 0.12 * k; p.hip.y -= (0.03 + 0.05 * q) * k;
      p.hand = p.hand.map((h, i) => mixHand(h, grip(i ? -1 : 1, 0.36 + 0.98 * Math.sin(a), 2.2 - 0.98 * Math.cos(a), 0.12, [Math.sin(a), -Math.cos(a), 0.05], { P: [0, 0, 1], curl: 0.05, pole: [0.3, -0.4, -1] }), k)); p.grin = true; p.happy = k > 0.8 && Math.floor(t / 1.92) % 2 ? 1 : 0;
    } },
    run: { len: 7, run(t, p) {
      const k = env(t, 6.6, 0.9, 0.8), w = t * 2 * PI * 1.7, s = Math.sin(w), c = Math.cos(w);
      p.foot.forEach((f, i) => { const g = i ? -1 : 1, z = g * c, up = Math.max(0, -g * s); f.z += k * (0.32 * z - 0.03); f.y += k * up * 0.3; f.x *= 1 - 0.3 * k; f.pitch += k * (up * 0.75 - 0.2 * Math.max(0, z)); });
      p.hip.y += k * (Math.abs(s) * 0.07 - 0.1); p.pitch += k * 0.1; p.head.x -= 0.06 * k; p.yaw += k * c * 0.1; p.roll += k * c * 0.02; p.head.z += k * c * 0.025;
      p.hand = p.hand.map((h, i) => { const f = (i ? -1 : 1) * -c * H; return mixHand(h, grip(i ? -1 : 1, 0.5 - 0.06 * f, 1.8 + 0.12 * f, 0.3 + 0.3 * f, [-0.25, 0.4 + 0.3 * f, 1], { D: [0.2, 1, -0.35], curl: 1, pole: [0.4, -0.6, -1] }), k); });
      p.grin = k > 0.5;
    } },
    curl: { len: 5.1, run(t, p) { const k = rep(t, 3, 1.7) * (1 - proud); p.hand = p.hand.map((h, i) => lift(h, i, k)); p.pitch -= 0.05 * k; p.head.x += 0.03 * k; p.hip.y -= 0.012 * k; p.grin = k > 0.6; } },
    alt: { len: 5.6, run(t, p) { p.hand = p.hand.map((h, i) => lift(h, i, rep(Math.max(0, t - i * 0.7), i ? 3 : 4, 1.4) * (1 - proud))); const w = Math.sin(t * PI / 0.7) * env(t, 5.6); p.roll += 0.035 * w * H; p.yaw += 0.06 * w * H; p.head.z -= 0.03 * w * H; p.grin = env(t, 5.6) > 0.8; } },
    press: { len: 4.6, run(t, p) { const k = env(t, 4.6, 0.7, 0.7), u = clamp(t - 0.7, 0, 3.2), q = t < 3.9 ? rep(u, 2, 1.6) : 0; p.hand = p.hand.map((h, i) => mixHand(lift(h, i, 0), mixHand(PROUD[i], UP[i], q), k)); p.pitch -= 0.03 * q; p.grin = q > 0.4; } },
    // chubby
    pat: { len: 2.4, run(t, p) { const f = (o) => Math.max(0, Math.sin((t - o) * 2 * PI * 1.25)) * env(t, 2.4, 0.2, 0.3); p.off = [f(0), f(0.4)]; p.shut = 1; p.head.x += 0.05 * env(t, 2.4); } },
    puff: { len: 2.2, run(t, p) { const k = env(t, 1.7, 0.4, 0.5); p.say = t > 0.35 && t < 1.25 ? 'oh' : p.say; p.head.x -= 0.07 * k; p.lift = 0.05 * k; p.swell = Math.sin(clamp(t / 0.5, 0, 1) * PI) * 0.8; } },
    peek: { len: 2.6, run(t, p) { const k = env(t, 2.6, 0.45, 0.5); p.head.x += 0.2 * k; p.gaze.y += 0.05 * k; p.head.z += 0.06 * H * k; p.lift = 0.05 * k; } },
  };
  /** Crouch, fly, land soft. */
  const jump = (t, p, high, air = 0.44) => {
    const a = 0.24, b = a + air, down = t < a ? smoothstep(t, 0, a * 0.7) * (1 - smoothstep(t, a * 0.75, a)) : t > b ? Math.exp(-(t - b) * 6) * Math.sin(Math.min(PI, (t - b) * 9)) : 0, f = clamp((t - a) / air, 0, 1), up = 4 * f * (1 - f);
    p.hip.y -= down * 0.17; p.pitch += down * 0.12; p.air += up * high; p.foot.forEach((q) => { q.pitch += up * 0.35; q.y += up * 0.06; }); p.hip.z -= down * 0.03;
  };

  /* ---------- Time ---------- */
  let seed = boy ? 7 : 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ORDER = boy ? ['curl', 'jacks', 'run', 'squat', 'press', 'run', 'alt'] : ['squat', 'run', 'press', 'jacks', 'alt', 'run', 'curl'], BARE = ['squat', 'jacks', 'run'], SOFT = boy ? ['pat', 'puff', 'peek'] : ['peek', 'pat', 'puff'];
  let want = { value: 0, extra: 0 }, age = 0, v = 0, x = 0, t = boy ? 0 : 5.3, mood = '', turn = 0, vel = 0, grab = null, idle = 9, cv = 0, over = 0, proud = 0, act = null, actT = 0, next = boy ? 1.6 : 3.1, turnNo = 0, fed = 9, burst = 9, first = true, tail1 = 0, tail1v = 0, lastY = 0, lastYv = 0, blinkAt = 1.4, look = { x: 0, y: 0 }, lookAtT = 0, ptr = { x: 0, y: 0, t: 9 }, step = [0, 0], still0 = still, toolS = 1, mill = 0, belt = 0;
  const gaze = { x: 0, y: 0 }, headR = V(0, 0, 0), jv = V(0, 0, 0);
  const play = (n) => { act = n; actT = 0; };
  const down = (e) => { grab = e.clientX; canvas.setPointerCapture?.(e.pointerId); };
  const drag = (e) => { if (grab !== null) { const d = e.clientX - grab; turn += d * 0.011; vel = d * 0.2; grab = e.clientX; idle = 0; wake?.(); } };
  const up = () => { grab = null; };
  const events = [['pointerdown', down], ['pointermove', drag], ['pointerup', up], ['pointercancel', up]];
  events.forEach(([n, f]) => canvas.addEventListener(n, f));
  const sm = (a, b, k, dt) => (still0 ? b : damp(a, b, k, dt));

  const tick = (dt) => {
    t += dt; age += dt; idle += dt; fed += dt; burst += dt; const s = still0 ? 0.6 : t, raise = v;
    v = sm(v, Math.min(1, want.value), want.live ? 12 : 3.4, dt); if (Math.abs(v - Math.min(1, want.value)) < 0.002) v = Math.min(1, want.value);
    x = sm(x, Math.min(want.extra, Math.max(0, 1 - want.value)), 8, dt);
    const total = want.value + want.extra;
    const now = total > 1 + 1e-8 ? 'over' : total >= 1 - 1e-8 && v + x > 0.985 ? 'met' : 'fit';
    if (now !== mood) { if (now === 'met' && mood !== 'over' && !still0) { play('cheer'); burst = -0.34; } else if (mood && now !== 'met') { act = act === 'bite' ? act : null; if (act) actT = Math.max(actT, 0.9); } next = 2.2; mood = now; }
    // Chubby: a soft spring, clear at 101% and a little rounder up to 130%
    const goal = mood === 'over' ? lerp(0.8, 1, clamp((total - 1.01) / 0.29, 0, 1)) : 0;
    if (still0) { st.c = goal; cv = 0; } else for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n--;) { cv += ((goal - st.c) * 24 - cv * 6) * h; st.c += cv * h; if (st.c < 0) { st.c = 0; cv *= -0.2; } }
    over = sm(over, mood === 'over' ? 1 : 0, 5, dt); proud = sm(proud, mood === 'met' ? 1 : 0, 4, dt);

    // Next small move
    if (!still0) { if (act) { actT += dt; if (actT >= MOVES[act].len) { act = null; next = 0.7 + rnd() * 0.9; } } else if ((next -= dt) <= 0 && over < 0.2 === (mood !== 'over')) { const list = mood === 'over' ? SOFT : mood === 'met' ? ['jacks', 'press', 'hop'] : ORDER; play(list[turnNo++ % list.length]); } }

    // Resting pose
    const slow = Math.sin(s * 0.62) * 0.7 + Math.sin(s * 0.37 + 1) * 0.4, breath = Math.sin(s * 1.9), sway = Math.sin(s * 1.5);
    st.breath = still0 ? 0 : breath;
    const p = { hip: V(slow * 0.035 * (1 - over) + sway * 0.055 * over, -0.012 + breath * 0.004 - 0.01 * over, 0), roll: -slow * 0.03 * (1 - over) - sway * 0.05 * over, hipRoll: slow * 0.022 * (1 - over) + sway * 0.028 * over, pitch: -0.02 - 0.03 * proud, yaw: Math.sin(s * 0.5) * 0.04, air: 0,
      head: V(-0.02 - 0.05 * proud + 0.05 * over, 0, slow * 0.03 + sway * 0.035 * over), gaze: { x: 0, y: 0 }, world: [0, 0], happy: 0, shut: 0, off: [0, 0], lift: 0, swell: 0, chew: 0, say: null, grin: false, mouth: V(0, 0, 0),
      hand: [0, 1].map((i) => mixHand([HOLD, REST][i], PROUD[i], proud)) };
    const bob = i => Math.sin(s * 1.9 + i * 1.3 - 0.6) * 0.012; p.hand.forEach((h, i) => { h.p.y += bob(i); h.p.z += Math.sin(s * 0.8 + i * 2) * 0.012; });
    // Feet stay planted. They lift, one after the other, only to change the stance.
    const wide = mood === 'over' ? 1 : 0; step = step.map((q, i) => { const g = i && !still0 && Math.abs(step[0] - wide) > 0.35 ? q : wide; return still0 ? wide : q + clamp(g - q, -dt * 3.6, dt * 3.6); });
    p.foot = [1, -1].map((side, i) => { const e = smoothstep(step[i], 0, 1); return { x: side * lerp(0.2, 0.38, e), y: Math.sin(e * PI) * 0.1, z: 0, pitch: Math.sin(e * PI) * 0.15, turn: side * lerp(0.1, 0.25, e) }; });
    p.hip.x += (Math.sin(smoothstep(step[1], 0, 1) * PI) - Math.sin(smoothstep(step[0], 0, 1) * PI)) * 0.06;
    p.mouth.copy(head.position).add(V(0, (0.9 + MY) * HS, 0.8 * HS));
    if (act && !still0) MOVES[act].run(actT, p);
    p.hip.multiply(V(1, 1, 1)); ['roll', 'hipRoll', 'pitch', 'yaw'].forEach((k) => { st[k] = p[k]; }); st.hip.copy(p.hip);

    // Tummy: follows the body with a delay
    const Y = p.hip.y + p.air, Yv = dt ? (Y - lastY) / dt : 0; if (!still0 && dt < 0.2) { const push = clamp((Yv - lastYv) * 0.35, -0.6, 0.6) + clamp(cv, -3, 3) * 0.02; for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n--;) { jv.y += (-st.jy * 190 - jv.y * 8) * h; jv.z += (-st.jz * 170 - jv.z * 8) * h; jv.x += ((-p.hip.x * 0.55 - st.jx) * 90 - jv.x * 7) * h; st.jy += jv.y * h; st.jz += jv.z * h; st.jx += jv.x * h; } jv.y -= push; } lastY = Y; lastYv = Yv;
    st.jy = clamp(st.jy, -0.09, 0.09); st.jz = clamp(st.jz, -0.06, 0.09);

    // Where the hands rest on the shirt
    for (let j = 0; j < ROWS; j++) for (let k = 0; k < 4; k++) R[j][k] = lerp(fitRows[j][k], fatRows[j][k], st.c);
    if (over > 0.003) [1, -1].forEach((side, i) => {
      const w = s * 1.7 + (side < 0 ? 0.5 : 0), rub = still0 ? 0 : 1 - Math.max(...p.off), hx = side * (0.4 + Math.cos(w) * 0.05 * rub), hy = 1.66 + Math.sin(w) * 0.06 * rub, o = onShirt(hx, hy, lerp(0.045, 0.052, st.c) + p.off[i] * 0.13), F = V(-side * 1, -0.42, 0); F.addScaledVector(o.n, -F.dot(o.n)).normalize(); F.side = H * side;
      if (side === H) { const e = smoothstep(over, 0, 1), k = still0 ? 0 : Math.sin(s * 9) * smoothstep(Math.sin(s * 0.9), 0.1, 0.5) * 0.035; p.hand[0] = mixHand(p.hand[0], grip(1, 0.98, 2.78 + k, 0.3, [-0.3, 1, -0.12], { P: [-1, -0.4, -0.15], curl: 0.2, pole: [1, -0.25, -0.15] }), act === 'bite' ? e * (1 - p.world[0]) : e); return; }
      const tip = onShirt(hx - side * 0.15, hy - 0.02, 0.045 + p.off[i] * 0.16).p.sub(o.p).normalize(); tip.side = H * side; const palm = o.n.clone().negate(), b = { p: o.p.clone().addScaledVector(tip, -0.07), q: quat(tip, null, palm), pole: V(side * 1, -0.35, -0.35).normalize(), curl: 0.1 }, idx = side === H ? 0 : 1, e = smoothstep(over, 0, 1);
      if (p.off[i] < 0.12 && offWas[i] > 0.12) { jv.z -= 0.55; jv.y += 0.25; } offWas[i] = p.off[i];
      p.hand[idx] = mixHand(p.hand[idx], b, idx === 0 && act === 'bite' ? e * (1 - p.world[0]) : e); if (!(idx === 0 && act === 'bite' && e < 1)) p.world[idx] = Math.max(p.world[idx], e); else p.world[idx] = 1;
    });
    p.hand.forEach((h, i) => { if (p.world[i] < 1) h.p.lerp(spine(h.p.clone()), 1 - p.world[i]); });
    // never through the shirt
    p.hand.forEach((h) => { const y = h.p.y - st.hip.y; if (y > 2.3 || y < 1.05) return; const r = rowAt(y), X = h.p.x - st.hip.x, Z = h.p.z - st.hip.z, k = Math.hypot(X / (r[1] + 0.03), Z / ((Z > 0 ? r[2] : r[3]) + 0.03)); if (k < 1) { h.p.x = st.hip.x + X / k; h.p.z = st.hip.z + Z / k; } });
    const byside = H > 0 ? p.hand : [p.hand[1], p.hand[0]];

    // Head: glances around, or follows the pointer when it moves
    if (Math.hypot(pointer.x - ptr.x, pointer.y - ptr.y) > 0.004) { ptr = { x: pointer.x, y: pointer.y, t: 0 }; } else ptr.t += dt;
    if ((lookAtT -= dt) < 0) { lookAtT = 1.4 + rnd() * 2.6; look = rnd() < 0.4 ? { x: 0, y: 0 } : { x: (rnd() - 0.5) * 1.3, y: (rnd() - 0.6) * 0.6 }; }
    const g = still0 ? { x: 0, y: 0 } : ptr.t < 3 ? pointer : act === 'cheer' || act === 'bite' ? { x: 0, y: 0 } : look;
    gaze.x = sm(gaze.x, g.x, 5, dt); gaze.y = sm(gaze.y, g.y, 5, dt);
    const nk = spine(V(0, 2.575, 0.02), true); head.position.copy(nk).add(V(0, 0.02 * st.c + breath * 0.004, 0.01 + 0.03 * st.c));
    headR.set(p.head.x + gaze.y * 0.2 + st.pitch * 0.5, gaze.x * 0.42 + st.yaw * 0.4, p.head.z + st.roll * 0.4); head.rotation.set(sm(head.rotation.x, headR.x, 14, dt), sm(head.rotation.y, headR.y, 14, dt), sm(head.rotation.z, headR.z, 14, dt));
    skin.morphTargetInfluences[0] = hair.morphTargetInfluences[0] = clamp(st.c + p.swell * 0.35, 0, 1.4); mug.position.z = 0.014 * st.c;
    uBlush.value = 0.29 + proud * 0.08 + over * 0.3;
    if (!boy) { if (!still0) for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n--;) { tail1v += ((-(head.rotation.z * 0.6 + p.hip.x * 1.4) + clamp(Yv * 0.09, -0.3, 0.3) - tail1) * 60 - tail1v * 6) * h; tail1 += tail1v * h; } tail.rotation.set(clamp(-Yv * 0.03, -0.2, 0.2), 0, clamp(tail1, -0.4, 0.4)); }

    // Face
    blinkAt -= dt; if (blinkAt < -0.16) blinkAt = 1.8 + rnd() * 2.8; const blink = still0 || blinkAt > 0 ? 1 : Math.max(0.07, Math.abs(blinkAt / 0.08 + 1));
    const eye = p.happy ? 'happy' : p.shut ? 'calm' : 'open'; eyes.visible = eye === 'open'; shut.happy.visible = eye === 'happy'; shut.calm.visible = eye === 'calm';
    eyes.scale.y = blink; eyes.rotation.set(clamp(gaze.y * 0.05 + p.gaze.y, -0.05, 0.06), gaze.x * 0.06, 0);
    brows.position.y = sm(brows.position.y, (p.happy ? 0.025 : 0) + (p.say === 'wide' || p.say === 'oh' ? 0.04 : 0) + p.lift + 0.012 * over, 12, dt); brows.position.z = brows.position.y * -0.25;
    const say = p.say || (p.grin ? 'grin' : mood === 'over' && over > 0.5 ? 'full' : proud > 0.5 ? 'grin' : 'smile');
    for (const k in mouths) { const m = mouths[k], q = m.userData; q.w = sm(q.w, k === say ? 1 : 0, 26, dt); m.visible = k === say; if (k !== say) q.w = 0; else q.w = Math.max(q.w, 0.5); m.scale.set(0.8 + 0.2 * q.w + (k === 'chew' ? p.chew * 0.12 : 0), Math.max(0.15, q.w) * (k === 'chew' ? 1 + p.chew * 0.25 : 1), 1); }

    // Whole figure
    toolS = sm(toolS, mood === 'over' || BARE.includes(act) ? 0 : 1, 12, dt);
    vel = damp(vel, 0, 2.4, dt); if (!still0) turn += vel * Math.min(dt, 0.05);
    if (grab === null && idle > 2.4 && Math.abs(vel) < 1.2) turn = sm(turn, Math.round(turn / (2 * PI)) * 2 * PI, 2, dt);
    mill = sm(mill, act === 'run' && actT < 6.1 && mood !== 'over' ? 1 : 0, 5, dt); if (mill < 0.004) mill = 0; belt += dt * mill * 2.1;
    const side = turn + 0.95 * mill * H; fig.rotation.y = side; fig.position.y = p.air + DECK * mill; gym.visible = mill > 0; gym.rotation.y = side; gym.scale.set(lerp(0.6, 1, mill), Math.max(0.01, mill), lerp(0.6, 1, mill)); beltTex.offset.y = belt % 1;
    flesh({ hand: byside, foot: p.foot });
    tools.forEach((g, i) => { const h = hands[i]; g.visible = toolS > 0.03; g.position.set(0, 0.1, 0.05).multiplyScalar(h.scale.x).applyQuaternion(h.quaternion).add(h.position); g.quaternion.copy(h.quaternion).multiply(toolQ[i]); g.scale.setScalar(toolS); });

    // Ring, shadow, extras
    ringU.uHot.value = v; ringU.uSoon.value = x < 0.002 ? 0 : x; const lit = v > 0.985 ? 1 : 0; ringU.uGlow.value = sm(ringU.uGlow.value, lit * (0.75 + 0.25 * Math.sin(s * 2)), 4, dt); floorU.uGlow.value = ringU.uGlow.value;
    const cs = Math.cos(turn), sn = Math.sin(turn); p.foot.forEach((f, i) => floorU.uFeet.value[i].set(f.x * cs + f.z * sn, -f.x * sn + f.z * cs, clamp(1 - (f.y + p.air) * 2.4, 0.15, 1))); floorU.uBody.value = 1 - clamp(p.air, 0, 0.6) * 0.8;
    bits.visible = burst > 0 && burst < 1.9 && !still0;
    if (bits.visible) { for (let i = 0; i < BITS; i++) { const a = i * 2.39996, r = 0.5 + 1.0 * ((i * 0.618) % 1), k = 1 - Math.exp(-burst * 3.4), f = Math.max(0, burst - 0.25); bit.position.set(Math.cos(a) * r * k * 1.6, 3.5 + Math.sin(a) * r * k * 1.25 + 0.35 * k - f * f * 1.5, Math.sin(i * 4.1) * 0.7 * k - 0.35); bit.rotation.set(burst * 5 + i, burst * 3.7 + i * 2, i); bit.scale.setScalar(Math.max(0.001, (0.7 + 0.6 * ((i * 0.37) % 1)) * Math.min(1, burst * 9) * (1 - smoothstep(burst, 1.2, 1.85)))); bit.updateMatrix(); bits.setMatrixAt(i, bit.matrix); } bits.instanceMatrix.needsUpdate = true; }
    first = false;
  };
  const offWas = [0, 0], toolQ = [1, -1].map((h) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -h), V(-h, 0, 0), V(0, 1, 0))));

  return {
    theme, play,
    /** Looks straight ahead for a while. */
    ahead(sec) { look = { x: 0, y: 0 }; lookAtT = sec; },
    /** For still pictures. */
    face(a) { turn = a; idle = -99; },
    get mood() { return mood; },
    set(p) { const n = { extra: 0, ...p }; if (n.value > want.value + 0.004 && age > 2.5 && fed > 1.6 && !still0 && mood !== 'over' && act !== 'cheer' && n.value + n.extra <= 1 + 1e-8) { play('bite'); fed = 0; } want = n; },
    resize() { camera.fov = 24; const D = 14.4 / Math.min(1, camera.aspect * 1.75), a = 0.25; camera.position.set(0, -0.03 + Math.sin(a) * D, Math.cos(a) * D); camera.lookAt(0, -0.03, 0); },
    tick,
    setDark(d) { dark = d; theme(d); },
    stop() { events.forEach(([n, f]) => canvas.removeEventListener(n, f)); },
  };
}
