'use strict';

const { test } = require('node:test');
const { library: R, assert, noRandom } = require('./helpers/helpers.js');

for (const source of [null, false, 0, 'source', {}, []]) {
  test(`picker: invalid source ${JSON.stringify(source)} fails before reading the collection`, () => {
    const collection = {
      get length() {
        throw new Error('Unexpected collection read');
      }
    };
    assert.throws(() => R.createPicker(collection, undefined, source), TypeError);
  });
}

test('factory: detached date sampler preserves zero, undefined, reversed and equal bounds', () => {
  const { randDate } = R.createRandom(() => 0);
  assert.equal(randDate().getTime(), 0);
  assert.equal(randDate(undefined).getTime(), 0);
  assert.equal(randDate(107, 100).getTime(), 100);
  assert.equal(randDate(undefined, 7).getTime(), 0);
  assert.equal(R.createRandom(noRandom).randDate(7, 7).getTime(), 7);
});

for (const collection of [false, 0, 1n, Symbol('collection'), new Date(0)]) {
  test(`named weights reject non-record ${String(collection)} collections`, () => {
    for (const name of ['randIndex', 'randPick', 'createPicker']) {
      assert.throws(() => R[name](collection, {}, noRandom), TypeError);
    }
  });
}

for (const unavailable of [undefined, null])
  test('collections: records and array-likes remain usable when Symbol is ' + unavailable, () => {
    const originalSymbol = global.Symbol;
    try {
      global.Symbol = unavailable;
      assert.equal(R.randPick({ item: 'a' }, undefined, noRandom), 'a');
      assert.equal(R.randIndex({ 0: 'a', length: 1 }, undefined, noRandom), 0);
      assert.deepEqual(R.randShuffle({ 0: 'a', length: 1 }, noRandom), ['a']);
      assert.equal(R.createPicker({ item: 'a' }, { item: 1 }, () => 0)(), 'a');
    } finally {
      global.Symbol = originalSymbol;
    }
  });
