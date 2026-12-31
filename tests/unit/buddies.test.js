import { expect, test, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Face from '../../src/Face.jsx';
import { share } from '../../src/lib/calc.js';
import * as T from 'three';
import { buddyFor, buddies, colors } from '../../src/lib/buddies.js';
import { companion } from '../../src/buddyModels.js';
import { mascot } from '../../src/mascot.js';

test('legacy profiles keep their original character until a choice is saved', () => {
  expect(buddyFor({sex:'female'})).toEqual({who:'girl',color:'original'});
  expect(buddyFor({sex:'male',mascot:'unknown',mascotColor:'invalid'})).toEqual({who:'boy',color:'original'});
  for(const mascot of Object.keys(buddies)) for(const mascotColor of Object.keys(colors)) {
    expect(buddyFor({sex:'female',mascot,mascotColor})).toEqual({who:mascot,color:mascotColor});
  }
});

test.each(Object.keys(buddies))('%s fallback shows each color and marks only over-goal totals', who => {
  for (const [color, accent] of Object.entries(colors)) {
    for (const kcal of [1990, 2000, 2010]) {
      const svg = renderToStaticMarkup(createElement(Face, { who, color, value: share(kcal, 2000) }));
      expect(svg.includes('class="face over"')).toBe(kcal > 2000);
      expect(svg).not.toMatch(/NaN|Infinity/);
      if (kcal >= 2000 && !['boy', 'girl'].includes(who)) expect(svg).toMatch(/<ellipse cx="50" cy="11"/); // the open mouth sits in the middle
      if (accent) expect(svg).toContain(accent);
    }
  }
});

const modes = Object.keys(buddies).flatMap(who => [[who, false], [who, true]]);
test.each(modes)('%s handles goal changes with reduced motion set to %s', (who, still) => {
  const ctx = new Proxy({}, {get:()=>()=>ctx});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const scene=new T.Scene(), original=['boy','girl'].includes(who);
  const camera=original?new T.PerspectiveCamera():new T.OrthographicCamera();
  camera.aspect=1;
  const canvas=new EventTarget();
  try {
    const view=(original?mascot:companion)({scene,camera,canvas,renderer:{shadowMap:{}},pointer:{x:0,y:0},still,dark:still,wake:()=>{}},who,colors.mint);
    view.resize();
    for (const [kcal, pending, mood] of [
      [1990, 0, 'fit'], [2000, 0, 'met'], [2010, 0, 'over'],
      [0, 2000, 'met'], [2001, 0, 'over'], [1990, 10, 'met'], [1990, 20, 'over'], [1990, 0, 'fit'],
    ]) {
      const value = share(kcal, 2000);
      view.set({ value, extra: share(kcal + pending, 2000) - value });
      for (let i = 0; i < (still ? 1 : 32); i++) view.tick(.05);
      expect(view.mood).toBe(mood);
      scene.updateMatrixWorld();
      let finite=true;
      scene.traverseVisible(node=>{if(!node.matrixWorld.elements.every(Number.isFinite))finite=false});
      expect(finite).toBe(true);
    }
    view.stop();
  } finally { vi.unstubAllGlobals(); }
});
