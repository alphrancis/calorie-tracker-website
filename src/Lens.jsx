import { useCallback, useState } from 'react';

const RIM = 20, PULL = 26; // px: how wide the bent edge is, and how far it bends

/** Colours say where each pixel looks: 128 is straight ahead, the rim looks towards the middle of the capsule. */
function draw(w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d'), img = g.createImageData(w, h), r = h / 2;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const dx = x + 0.5 - Math.min(w - r, Math.max(r, x + 0.5)), dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy) || 1, bend = Math.max(0, 1 - (r - d) / RIM) ** 2;
      img.data.set([128 - (dx / d) * bend * 127, 128 - (dy / d) * bend * 127, 128, 255], i);
    }
  g.putImageData(img, 0, 0);
  return { w, h, src: c.toDataURL() };
}

/** Bends what passes under the edge of the phone tab bar. Only Chromium draws an SVG filter behind an element.
 * Other browsers accept the value and then draw nothing, so they never get it and keep the plain blur. */
export function useLens() {
  const [map, setMap] = useState(null);
  const ref = useCallback((el) => {
    if (!navigator.userAgentData?.brands.some((b) => b.brand === 'Chromium')) return;
    const phone = matchMedia('(max-width: 860px)');
    const ro = new ResizeObserver(() => setMap(phone.matches ? draw(el.offsetWidth, el.offsetHeight) : null));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const filter = map && (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <filter id="lens" filterUnits="userSpaceOnUse" x="0" y="0" width={map.w} height={map.h} colorInterpolationFilters="sRGB">
        <feImage href={map.src} x="0" y="0" width={map.w} height={map.h} result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale={PULL * 2} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
  return [filter, { ref, style: map ? { '--lens': 'url(#lens)' } : undefined }];
}
