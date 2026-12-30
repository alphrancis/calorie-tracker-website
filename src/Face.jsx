import { useId } from 'react';

/** Which mascot belongs to an account. */
export const WHO = { male: 'boy', female: 'girl' };

const LOOK = {
  boy: {
    skin: '#c58355', hair: '#2b1a14', cx: 50, extra: '#c58355',
    top: 'M13 56C8 26 24 9 44 10C47 3 58 3 60 9C80 10 92 30 87 56C83 50 82 45 81 40C76 39 72 35 70 30C62 41 48 45 36 44C29 49 18 47 13 56Z',
    side: 'M7 57a7.500 8.500 0 1 0 15 0a7.500 8.500 0 1 0 -15 0M78 57a7.500 8.500 0 1 0 15 0a7.500 8.500 0 1 0 -15 0',
    head: 'M14 54C14 35 29 26 50 26C71 26 86 35 86 54C86 79 72 93 50 93C28 93 14 79 14 54Z',
    full: 'M13 50C13 34 29 26 50 26C71 26 87 34 87 50C95 60 95 77 86 85C77 93 64 95 50 95C36 95 23 93 14 85C5 77 5 60 13 50Z',
  },
  girl: {
    skin: '#d08e61', hair: '#382019', cx: 44, extra: '#382019',
    top: 'M11 70C4 32 18 12 44 12C70 12 84 32 77 70C75 76 71 80 67 81C71 64 69 52 64 44C54 42 44 37 38 30C34 38 28 43 22 45C17 54 17 68 21 81C16 79 12 75 11 70Z',
    fullTop: 'M11 70C4 32 18 12 44 12C70 12 84 32 77 70C75 76 71 74 69 72C71 62 69 52 64 44C54 42 44 37 38 30C34 38 28 43 22 45C17 54 17 62 19 72C16 74 12 75 11 70Z',
    side: 'M60 20C64 4 88 3 94 22C99 40 88 52 97 72C82 72 74 60 74 46Z',
    head: 'M13 56C13 36 25 27 44 27C63 27 75 36 75 56C75 80 63 93 44 93C25 93 13 80 13 56Z',
    full: 'M11 52C11 36 25 27 44 27C63 27 77 36 77 52C87 62 87 79 77 87C68 95 57 97 44 97C31 97 20 95 11 87C1 79 1 62 11 52Z',
  },
};

/** The mascot's face: its outline rises in orange with the day, it laughs when the calories are met, and it is round with a blue outline above them. */
export default function Face({ who = 'boy', value = 0 }) {
  const id = useId(), L = LOOK[who], x = L.cx, met = value >= 1, over = value > 1;
  const head = over ? L.full : L.head, top = (over && L.fullTop) || L.top, y = 98 - Math.max(value, 0.12) * 94;
  const all = <><path d={L.side} /><path d={head} /><path d={top} /></>;
  return (
    <svg className={`face ${over ? 'over' : ''}`} viewBox="-2 -2 104 104" aria-hidden="true">
      <g transform={who === 'girl' ? 'translate(100 0) scale(-1 1)' : undefined}>
        {!met && <g className="base">{all}</g>}
        {value > 0 ? <>
          {!met && <clipPath id={id}><rect x="-5" y={y} width="110" height={105 - y} /></clipPath>}
          <g className="edge" clipPath={met ? undefined : `url(#${id})`}>{all}</g>
          <path d={L.side} fill={L.extra} /><path d={head} fill={L.skin} />
          {over && <g fill="#f0683a"><circle cx={x - 29} cy="75" r="9" /><circle cx={x + 29} cy="75" r="9" /></g>}
          <path d={top} fill={L.hair} />
          <g transform={`translate(${x - 50} -2)`}>
          <path d="M23 47Q50 42 77 47L76 53Q50 49 24 53Z" fill={ (who === 'boy' ? '#0a9dff' : '#ff6c0a')} />
          <path d="M26 51Q50 47 74 51" fill="none" stroke="#fff1d9" strokeWidth="1" />
          </g>
          <g fill="#955434">{[-1, 1].map((s) => <g key={s}>{[0, 1, 2].map((i) => <circle key={i} cx={x + s * (19 + i * 3)} cy={71 + (i % 2) * 2} r="0.9" />)}</g>)}</g>
        </> : <path className="top" d={top} />}
        {met ? <path className="ink" d={over ? `M${x - 24} 60q7 9 14 0M${x + 10} 60q7 9 14 0M${x - 9} 78q9 8 18 0` : `M${x - 22} 63q7 -10 14 0M${x + 8} 63q7 -10 14 0`} />
          : <g className={value > 0 ? 'dark' : 'eyes'}><ellipse cx={x - 15} cy="63" rx="5.5" ry="7" /><ellipse cx={x + 15} cy="63" rx="5.5" ry="7" /></g>}
        {met && !over && <path d={`M${x - 11} 73Q${x} 76 ${x + 11} 73Q${x + 9} 86 ${x} 86Q${x - 9} 86 ${x - 11} 73Z`} fill="#fff" />}
        {value > 0 && !met && <path className="ink" d={`M${x - 7} 79q7 5 14 0`} />}
      </g>
    </svg>
  );
}
