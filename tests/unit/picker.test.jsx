import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test, expect } from 'vitest';
import BuddyPicker from '../../src/BuddyPicker.jsx';
import Face from '../../src/Face.jsx';
import { buddies } from '../../src/lib/buddies.js';

test.each(Object.keys(buddies))('picker and calendar display %s', mascot => {
  const profile = { mascot, mascotColor: 'ocean', sex: 'female' };
  const html = renderToStaticMarkup(createElement(BuddyPicker, { profile }));
  expect(html.match(/name="mascot"/g)).toHaveLength(6);
  expect(html.match(/name="mascotColor"/g)).toHaveLength(5);
  expect(html.match(/checked=""/g)).toHaveLength(2);
  expect(html).toContain('checked="" value="' + mascot + '"');
  expect(html).toContain('checked="" value="ocean"');
  for (const value of [0, .45, 1, 1.25]) {
    const svg = renderToStaticMarkup(createElement(Face, { who: mascot, color: 'ocean', value }));
    expect(svg.includes('face over')).toBe(value > 1);
    expect(svg).not.toMatch(/NaN|undefined/);
  }
});
