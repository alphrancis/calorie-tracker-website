// The drumstick shape, shared by the 3D counter, the week view and the logo. y points up, the bone is on top.
const RIGHT = [[0, -1.44], [0.55, -1.36], [0.98, -1.06], [1.18, -0.6], [1.17, -0.12], [1.0, 0.36], [0.73, 0.8], [0.5, 1.14], [0.33, 1.44], [0.29, 1.72], [0.42, 1.88], [0.46, 2.12], [0.28, 2.3]];
/** Outline points, clockwise from the bottom. */
export const OUTLINE = [...RIGHT.map(([x, y]) => [-x, y]), [0, 2.2], ...RIGHT.slice(1).reverse()];

/** Smooth closed SVG path in a 100 by 100 box, tilted like the 3D one. */
export const DRUM_PATH = (() => {
  const a = -0.55, n = OUTLINE.length;
  const p = OUTLINE.map(([x, y]) => [x * Math.cos(a) - (y - 0.42) * Math.sin(a), x * Math.sin(a) + (y - 0.42) * Math.cos(a)]).map(([x, y]) => [50 + x * 23.5, 50 - y * 23.5]);
  const at = (i) => p[(i + n) % n], f = (v) => v.map((c) => c.toFixed(1)).join(' ');
  return `M${f(p[0])}${p.map((q, i) => {
    const [o, r, s] = [at(i - 1), at(i + 1), at(i + 2)];
    return `C${f([q[0] + (r[0] - o[0]) / 6, q[1] + (r[1] - o[1]) / 6])} ${f([r[0] - (s[0] - q[0]) / 6, r[1] - (s[1] - q[1]) / 6])} ${f(r)}`;
  }).join('')}Z`;
})();
