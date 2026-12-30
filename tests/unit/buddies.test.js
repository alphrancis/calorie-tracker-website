import { expect, test, vi } from 'vitest';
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

test.each(Object.keys(buddies))('%s animates through workout, goal, and over goal', who => {
  const ctx = new Proxy({}, {get:()=>()=>ctx});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const scene=new T.Scene(), original=['boy','girl'].includes(who);
  const camera=original?new T.PerspectiveCamera():new T.OrthographicCamera();
  camera.aspect=1;
  const canvas=new EventTarget();
  try {
    const view=(original?mascot:companion)({scene,camera,canvas,renderer:{shadowMap:{}},pointer:{x:0,y:0},still:false,dark:false,wake:()=>{}},who,colors.mint);
    view.resize();
    for(const value of [.65,1,1.2,.8]){
      view.set({value,extra:value === .8 ? .15 : 0});
      for(let i=0;i<32;i++)view.tick(.05);
      scene.updateMatrixWorld();
      let finite=true;
      scene.traverseVisible(node=>{if(!node.matrixWorld.elements.every(Number.isFinite))finite=false});
      expect(finite).toBe(true);
    }
    view.stop();
  } finally { vi.unstubAllGlobals(); }
});
