'use strict';
const { test } = require('node:test');
const { library: rand, assert, sequence } = require('./helpers/helpers.js');
const aliases = {
  int: 'randInt',
  float: 'randFloat',
  bool: 'randBool',
  string: 'randStr',
  date: 'randDate',
  index: 'randIndex',
  pick: 'randPick',
  chance: 'randChance',
  shuffle: 'randShuffle',
  shuffleInPlace: 'randShuffleInPlace',
  sample: 'randSample'
};
const cases = {
  int: () => [[1, 6], 1],
  float: () => [[1, 2, undefined], 1],
  bool: () => [[], false],
  string: () => [[3, 'ab'], 'aaa'],
  date: () => [[100, 107], new Date(100)],
  index: () => [[['a', 'b'], null], 0],
  pick: () => [[['a', 'b'], null], 'a'],
  chance: () => [[0.5], true],
  shuffle: () => [[['a', 'b']], ['b', 'a']],
  shuffleInPlace: () => [[['a', 'b']], ['b', 'a']],
  sample: () => [[['a', 'b'], 1], ['a']]
};

for (const [alias, original] of Object.entries(aliases)) {
  test(`namespace alias ${alias} is a direct, detachable reference to ${original}`, () => {
    assert.equal(typeof rand[alias], 'function');
    assert.equal(rand[alias], rand[original]);
    const property = Object.getOwnPropertyDescriptor(rand, alias);
    assert.equal(property.value, rand[original]);
    assert.equal(property.get, undefined);
    const [args, expected] = cases[alias]();
    const detached = rand[alias];
    const result = detached(...args, () => 0);
    assert.deepEqual(result, expected);
    if (alias === 'shuffleInPlace') assert.equal(result, args[0]);
  });

  test(`bound alias ${alias} reuses the existing ${original} method`, () => {
    let calls = 0;
    const bound = rand.createRandom(() => {
      calls++;
      return 0;
    });
    assert.equal(typeof bound[alias], 'function');
    assert.equal(bound[alias], bound[original]);
    assert.notEqual(bound[alias], rand[original]);
    assert.equal(Object.getOwnPropertyDescriptor(bound, alias).value, bound[original]);
    assert.equal(calls, 0, 'Constructing aliases must not draw from the source');
    const [args, expected] = cases[alias]();
    const detached = bound[alias];
    const result = detached(...args);
    assert.deepEqual(result, expected);
    if (alias === 'shuffleInPlace') assert.equal(result, args[0]);
    assert.ok(calls > 0);
  });
}

test("string alias preserves the original function's attached constants", () => {
  const { string } = rand;
  assert.equal(typeof string, 'function');
  for (const name of ['DEFAULT_STRING_LENGTH', 'DEFAULT_STRING_CHARS', 'MAX_STRING_LENGTH']) {
    assert.equal(string[name], rand.randStr[name]);
    assert.equal(string[name], rand[name]);
  }
});

test('namespace aliases resolve the default source per call while bound aliases capture it', () => {
  const original = Math.random;
  try {
    Math.random = () => 0;
    const bound = rand.createRandom();
    Math.random = () => 0.75;
    assert.equal(rand.bool(), true);
    assert.equal(bound.bool(), false);
    assert.equal(rand.int(0, 7), 6);
    assert.equal(bound.int(0, 7), 0);
    assert.equal(
      rand.int(0, 7, () => 0.5),
      4
    );
  } finally {
    Math.random = original;
  }
});

test("bound aliases share only their own instance's source and preserve detached overloads", () => {
  const first = rand.createRandom(sequence([0, 0.75, 0.5]));
  const second = rand.createRandom(() => 0);
  assert.notEqual(first.int, second.int);
  const { int, bool } = first;
  assert.equal(int(7), 0);
  assert.equal(first.randInt(0, 7), 6);
  assert.equal(second.int(0, 7), 0);
  assert.equal(bool(), true);
  assert.equal(second.bool(), false);
  assert.equal(second.createPicker(['a', 'b'])(), 'a');
  const { float, date } = second;
  assert.equal(float(7), 0);
  assert.equal(date(7).getTime(), 0);
});

test('bound namespace has exactly the existing methods and the eleven requested aliases', () => {
  const original = [...Object.values(aliases), 'createPicker'];
  assert.deepEqual(Object.keys(rand.createRandom(() => 0)).sort(), [...original, ...Object.keys(aliases)].sort());
});
