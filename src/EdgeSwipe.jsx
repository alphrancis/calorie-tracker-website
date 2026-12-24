import { useRef } from 'react';
import { back } from './lib/router.js';

/**
 * Phones: swipe in from the left edge to go back. The page follows the finger, and a short swipe springs back.
 * iPhones already do this in every browser, so phone.css hides it there.
 */
export default function EdgeSwipe() {
  const drag = useRef(null), sliding = useRef(false);
  const moved = (e) => Math.max(0, e.clientX - drag.current.x);
  function end(e) {
    if (!drag.current) return;
    const { page, at } = drag.current, x = moved(e);
    const far = e.type === 'pointerup' && (x > innerWidth * 0.3 || (x > 40 && x / (e.timeStamp - at) > 0.4));
    drag.current = null;
    page.style.translate = '';
    if (!x) return;
    sliding.current = true;
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;
    const slide = page.animate([{ translate: `${x}px` }, { translate: far ? '100vw' : '0px' }], { duration, easing: 'ease-out', fill: 'forwards' });
    let late;
    const done = () => { clearTimeout(late); removeEventListener('popstate', done); slide.cancel(); sliding.current = false; };
    slide.onfinish = () => {
      if (!far) return done();
      // Keep the old page away until the previous one is showing.
      addEventListener('popstate', done);
      late = setTimeout(done, 400);
      back();
    };
  }
  return (
    <div
      className="edge phone-only" aria-hidden="true"
      onPointerDown={(e) => {
        const page = document.querySelector('.page');
        if (!e.isPrimary || !page || sliding.current) return;
        drag.current = { page, x: e.clientX, at: e.timeStamp };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => { if (drag.current) drag.current.page.style.translate = `${moved(e)}px`; }}
      onPointerUp={end} onPointerCancel={end}
    />
  );
}
