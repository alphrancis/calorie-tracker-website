import { expect, test } from 'vitest';
import { Scene, PerspectiveCamera } from 'three';
import { bars } from '../../src/scene.js';

test('history uses daily thresholds, including one calorie over, and resets on period change', () => {
  const scene = new Scene();
  const view = bars({ scene, camera: new PerspectiveCamera(), canvas: new EventTarget(), pointer: { x: 0, y: 0 } });
  const root = scene.children.find(obj => obj.isGroup);
  const groups = () => root.children.filter(obj => obj.isGroup);
  const segments = () => groups().map(g => g.children.find(c => c.isGroup).children.length);
  view.set({ values: [1800, 1800, 1800], limits: [2000, 1800, 1799], labels: [] });
  view.resize();
  view.tick(1);
  expect(segments()).toEqual([1, 1, 2]);
  view.theme(true);
  const markers = groups().map(g => g.children.find(c => c.material?.transparent));
  expect(markers[0].position.y).toBeGreaterThan(markers[1].position.y);
  expect(markers[2].material.opacity).toBeCloseTo(0.28);
  view.set({ values: [0, 2001], limits: [2000, 2000], labels: [] });
  expect(segments()).toEqual([0, 2]);
  view.stop();
});
