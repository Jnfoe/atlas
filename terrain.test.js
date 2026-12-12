const test = require('node:test');
const assert = require('node:assert/strict');
require('./terrain.js');

const settings = { seed: 4271, detail: 5, bands: 32 };

test('a saved seed reproduces its contours after another map is drawn', () => {
  const original = terrain(settings);
  const other = terrain({ ...settings, seed: 4272 });
  assert.ok(original.some((path, i) => path !== other[i]));
  assert.deepEqual(terrain(settings), original);
});

test('relief changes the geometry while preserving the band count', () => {
  const low = terrain({ ...settings, detail: 1 });
  const high = terrain({ ...settings, detail: 10 });
  assert.equal(low.length, settings.bands);
  assert.equal(high.length, settings.bands);
  assert.ok(low.some((path, i) => path !== high[i]));
});

for (const options of [
  { seed: 1, detail: 1, bands: 8 },
  settings,
  { seed: 999999, detail: 10, bands: 48 },
]) {
  test(`seed ${options.seed} draws ${options.bands} levels inside the print`, () => {
    const paths = terrain(options);
    assert.equal(paths.length, options.bands);
    for (const path of paths) {
      assert.equal(typeof path, 'string');
      assert.ok(/^M[MLZ\d.,\s-]+$/.test(path), 'expected absolute SVG polylines');
      for (const line of path.split('M').slice(1)) {
        const coords = line.trim().replace(/Z$/, '').trim().split(/[L,\s]+/).map(Number);
        assert.ok(coords.length >= 4 && coords.length % 2 === 0, 'incomplete segment');
        for (let i = 0; i < coords.length; i += 2) {
          const x = coords[i];
          const y = coords[i + 1];
          assert.ok(x >= 0 && x <= 900 && y >= 0 && y <= 600, `invalid point ${x},${y}`);
        }
      }
    }
  });
}
