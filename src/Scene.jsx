import { useEffect, useRef, useState } from 'react';
import { num } from './lib/calc.js';
import { useTheme } from './lib/theme.js';
import Face from './Face.jsx';
import { buddyFor, colors } from './lib/buddies.js';

/** A 3D view that loads on demand. Shows `fallback` when the browser has no WebGL. */
export function Scene({ kind, onHover, onPick, fallback = null, className = '', ...props }) {
  const canvas = useRef(), api = useRef(), cb = useRef({}), latest = useRef(props);
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  cb.current = { hover: onHover, pick: onPick };
  latest.current = props;
  const key = JSON.stringify(props);
  useEffect(() => {
    let gone = false;
    import('./scene.js').then(({ mount }) => {
      if (!gone) api.current = mount(canvas.current, kind, latest.current, (n, v) => cb.current[n]?.(v), document.documentElement.dataset.theme === 'dark');
    }).catch((e) => { console.warn('3D view unavailable:', e.message); if (!gone) setFailed(true); });
    return () => { gone = true; api.current?.stop(); api.current = null; };
  }, [kind]);
  // Repaint the running view, so it doesn't start over when the mode changes.
  useEffect(() => { api.current?.theme(theme === 'dark'); }, [theme]);
  useEffect(() => { api.current?.set(JSON.parse(key)); }, [key]);
  if (failed) return fallback;
  return <div className={`scene ${className}`} aria-hidden="true"><canvas ref={canvas} /></div>;
}

export function useTween(target) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setV((cur.current = target));
    const from = cur.current, t0 = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / 700));
      setV((cur.current = from + (target - from) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

/** Guests see the original duo. Signed-in views use the saved profile. */
export function Mascot({ profile, value, extra = 0, live = false }) {
  const one = ({ who, color = 'original' }) => (
    <Scene key={who + color} kind={who} className="mascot" accent={colors[color]}
      value={value} extra={extra} live={live}
      fallback={<div className="mascot"><Face who={who} color={color} value={value + extra} /></div>} />
  );
  return profile ? one(buddyFor(profile)) : <div className="duo">{one({ who: 'boy' })}{one({ who: 'girl' })}</div>;
}

/** Calories left, counting smoothly. */
export function Left({ eaten, limit, extra = 0, after }) {
  const left = Math.round(limit) - Math.round(eaten + extra);
  const shown = useTween(Math.abs(left));
  return <p className="left"><strong>{num(shown)}</strong><span>kcal {left < 0 ? 'over' : 'left'}{after ? ' after this' : ''}</span></p>;
}
