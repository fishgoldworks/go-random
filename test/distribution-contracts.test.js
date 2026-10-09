'use strict';
const { test } = require('node:test');
const { library: R, assert } = require('./helpers/helpers.js');

// Explore a finite independent uniform source tree through the public callback.
// A partial prefix throws a private test signal at its next draw; extend that
// prefix, not an implementation-specific model of how bits/indices are built.
// Completed paths carry exact integer probability mass at one common depth.
function distribution(draw, base, depth) {
  const pending = {},
    frequencies = new Map();
  let unfinished = 0,
    completed = 0;
  function visit(prefix) {
    let offset = 0;
    try {
      const result = draw(() => {
        if (offset === prefix.length) throw pending;
        return prefix[offset++] / base;
      });
      const mass = base ** (depth - offset);
      const key = JSON.stringify(result);
      frequencies.set(key, (frequencies.get(key) || 0) + mass);
      completed += mass;
    } catch (error) {
      if (error !== pending) throw error;
      if (prefix.length === depth) {
        unfinished++;
        return;
      }
      for (let i = 0; i < base; i++) visit([...prefix, i]);
    }
  }
  visit([]);
  assert.equal(completed + unfinished, base ** depth);
  return { frequencies, completed, unfinished };
}
function uniform(result, outcomes) {
  assert.equal(result.frequencies.size, outcomes);
  const masses = [...result.frequencies.values()];
  assert(
    masses.every((n) => n === masses[0]),
    'Every outcome must have the same completed probability mass'
  );
  assert(
    result.unfinished < (result.completed + result.unfinished) / 100,
    'More than 99% of this finite independent source tree must complete'
  );
}
for (const operation of ['randShuffle', 'randShuffleInPlace']) {
  test(`${operation}: equal probability mass for every permutation of four positions`, () => {
    const result = distribution(
      (source) => {
        const items = [0, 1, 2, 3];
        const values = R[operation](items, source);
        assert.deepEqual([...values].sort(), [0, 1, 2, 3]);
        if (operation === 'randShuffle') assert.deepEqual(items, [0, 1, 2, 3]);
        return values;
      },
      4,
      7
    );
    uniform(result, 24);
  });
}
for (const count of [1, 2, 3, 4]) {
  test(`sample: equal probability mass for ordered selections of ${count} from four`, () => {
    const result = distribution(
      (source) => {
        const values = R.randSample([0, 1, 2, 3], count, source);
        assert.equal(values.length, count);
        assert.equal(new Set(values).size, count);
        assert(values.every((value) => value >= 0 && value < 4));
        return values;
      },
      4,
      7
    );
    uniform(result, [1, 4, 12, 24, 24][count]);
  });
}
test('integer: rejection does not favour any of six outcomes', () => {
  const result = distribution((source) => R.randInt(0, 5, source), 8, 5);
  uniform(result, 6);
  assert.deepEqual([...result.frequencies.keys()].sort(), ['0', '1', '2', '3', '4', '5']);
});
for (const usePicker of [false, true]) {
  test(`weighted selection: exact dyadic ratios and zero exclusion (${usePicker ? 'snapshot' : 'one-shot'})`, () => {
    const result = distribution(
      (source) => {
        const items = ['excluded', 'one', 'two', 'three'],
          weights = [0, 1, 2, 1];
        return usePicker ? R.createPicker(items, weights, source)() : R.randPick(items, weights, source);
      },
      4,
      3
    );
    assert.equal(result.unfinished, 0);
    assert.deepEqual(
      [...result.frequencies.entries()],
      [
        ['"one"', 16],
        ['"two"', 32],
        ['"three"', 16]
      ]
    );
  });
}
test('chance: exact dyadic probability mass', () => {
  const result = distribution((source) => R.randChance(0.25, source), 4, 3);
  assert.equal(result.unfinished, 0);
  assert.equal(result.frequencies.get('true'), 16);
  assert.equal(result.frequencies.get('false'), 48);
});

for (const sign of [-1, 1]) {
  test(`decimal floats: rounded outputs retain their tick multiplicity for sign ${sign}`, () => {
    // Four safe decimal ticks: 9007199254740957..9007199254740960 at
    // one decimal place. The first two ticks round to the same Number.
    // This is a 2:1:1 output distribution, not uniform over distinct Numbers.
    // Reversing the sign exercises both lower and upper boundary inclusion.
    const first = sign * 900719925474095.8;
    const middle = sign * 900719925474095.9;
    const last = sign * 900719925474096;
    const result = distribution((source) => R.randFloat(first, last, 1, source), 4, 3);
    assert.equal(result.unfinished, 0);
    assert.equal(result.frequencies.size, 3);
    assert.equal(result.frequencies.get(JSON.stringify(first)), 32);
    assert.equal(result.frequencies.get(JSON.stringify(middle)), 16);
    assert.equal(result.frequencies.get(JSON.stringify(last)), 16);
  });
}

// String probabilities are calculated from equally weighted input positions,
// including distinct token choices whose truncated output is identical.
test('string: independent character draws retain duplicate-symbol probability mass', () => {
  const result = distribution((source) => R.randStr(2, 'aaab', source), 4, 3);
  assert.equal(result.unfinished, 0);
  assert.deepEqual([...result.frequencies.entries()].sort(), [
    ['"aa"', 36],
    ['"ab"', 12],
    ['"ba"', 12],
    ['"bb"', 4]
  ]);
});

test('string: unequal token lengths do not become character or length weights', () => {
  const result = distribution((source) => R.randStr(2, ['aa', 'b'], source), 2, 4);
  assert.equal(result.unfinished, 0);
  assert.deepEqual([...result.frequencies.entries()].sort(), [
    ['"aa"', 8],
    ['"ba"', 4],
    ['"bb"', 4]
  ]);
});

test('string: empty tokens are excluded and equal truncated prefixes retain combined mass', () => {
  const result = distribution((source) => R.randStr(1, ['ab', 'ac', 'zz', ''], source), 4, 7);
  assert.deepEqual([...result.frequencies.keys()].sort(), ['"a"', '"z"']);
  assert.equal(result.frequencies.get('"a"'), 2 * result.frequencies.get('"z"'));
  assert(result.unfinished < (result.completed + result.unfinished) / 100);
});

test('string: mixed Unicode tokens retain probabilities after code-point truncation', () => {
  const result = distribution((source) => R.randStr(3, ['😀a', 'b'], source), 2, 4);
  assert.equal(result.unfinished, 0);
  const expected = new Map([
    ['😀ab', 4],
    ['😀a😀', 4],
    ['b😀a', 4],
    ['bb😀', 2],
    ['bbb', 2]
  ]);
  assert.equal(result.frequencies.size, expected.size);
  for (const [value, mass] of expected) assert.equal(result.frequencies.get(JSON.stringify(value)), mass);
});
