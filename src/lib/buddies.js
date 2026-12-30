export const buddies = {
  boy: 'Original boy', girl: 'Original girl', rice: 'Rice', avo: 'Avo', kai: 'Kai', mika: 'Mika',
};
export const colors = {
  original: null, coral: '#f05a38', ocean: '#148be1', mint: '#16a17c', violet: '#8b61e5',
};

export function buddyFor(profile) {
  const { mascot, mascotColor, sex } = profile;
  return {
    who: Object.hasOwn(buddies, mascot) ? mascot : sex === 'female' ? 'girl' : 'boy',
    color: Object.hasOwn(colors, mascotColor) ? mascotColor : 'original',
  };
}
