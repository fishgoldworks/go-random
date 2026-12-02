'use strict';
const { test } = require('node:test');
const { library: R, assert } = require('./helpers/helpers.js');
// Same enumerable shape emitted for enum Status { Pending, Complete }.
const numericEnum = { 0: 'Pending', 1: 'Complete', Pending: 0, Complete: 1 };
const stringEnum = { Pending: 'pending', Complete: 'complete' };
const mixedEnum = { 0: 'Pending', Pending: 0, Complete: 'complete' };
for (const [label, collection] of [
  ['numeric', numericEnum],
  ['string', stringEnum],
  ['mixed', mixedEnum]
]) {
  test(`enum record ${label}: full shuffle preserves all forward/reverse values`, () => {
    const result = R.randShuffle(collection, () => 0);
    assert.deepEqual(result.slice().sort(), Object.values(collection).slice().sort());
    assert.deepEqual(R.randSample(collection, result.length, () => 0).sort(), Object.values(collection).sort());
  });

  test(`enum record ${label}: source-bound and reusable picker use ordinary-record semantics`, () => {
    const expected = Object.values(collection)[0];
    assert.equal(
      R.randPick(collection, undefined, () => 0),
      expected
    );
    assert.equal(R.createPicker(collection, undefined, () => 0)(), expected);
    assert.equal(R.createRandom(() => 0).randPick(collection), expected);
  });
}
for (const present of [true, false]) {
  test(`optional record iterator ${present ? 'present' : 'absent'}: selected domain matches runtime dispatch`, () => {
    const collection = { label: 'text' };
    if (present)
      collection[Symbol.iterator] = function* () {
        yield 42;
      };
    const expected = present ? 42 : 'text';
    assert.equal(
      R.randPick(collection, undefined, () => 0),
      expected
    );
    assert.equal(R.createPicker(collection, undefined, () => 0)(), expected);
    assert.deepEqual(
      R.randSample(collection, 1, () => 0),
      [expected]
    );
    assert.deepEqual(
      R.randShuffle(collection, () => 0),
      [expected]
    );
  });

  test(`optional array-like iterator ${present ? 'present' : 'absent'}: iterator wins when callable`, () => {
    const collection = { 0: 'text', length: 1 };
    if (present)
      collection[Symbol.iterator] = function* () {
        yield 42;
      };
    assert.equal(
      R.randPick(collection, undefined, () => 0),
      present ? 42 : 'text'
    );
  });
}
test('array with overridden iterator still selects indexed values', () => {
  const collection = ['text'];
  collection[Symbol.iterator] = function* () {
    yield 42;
  };
  assert.equal(
    R.randPick(collection, undefined, () => 0),
    'text'
  );
  assert.deepEqual(
    R.randSample(collection, 1, () => 0),
    ['text']
  );
});
for (const name of ['randShuffle', 'randSample', 'randShuffleInPlace'])
  test(`${name}: sparse entries are observed as undefined`, () => {
    const sparse = new Array(2);
    const result = name === 'randSample' ? R[name](sparse, 2, () => 0) : R[name](sparse, () => 0);
    assert.equal(result.length, 2);
    assert.equal(result[0], undefined);
    assert.equal(result[1], undefined);
    if (name !== 'randShuffleInPlace') assert.notEqual(result, sparse);
  });

test('union-valued length inputs can select sparse indexed positions', () => {
  assert.deepEqual(
    R.randShuffle({ length: 2 }, () => 0),
    [undefined, undefined]
  );
  assert.deepEqual(
    R.randSample({ 0: true, length: 2 }, 2, () => 0),
    [true, undefined]
  );
  assert.deepEqual(R.createRandom(() => 0).randShuffle({ length: 2 }), [undefined, undefined]);
  assert.deepEqual(
    R.randShuffle({ length: 'two', label: 'record' }, () => 0),
    ['record', 'two']
  );
});

for (const [label, collection, key, expected] of [
  ['numeric', numericEnum, '0', 'Pending'],
  ['mixed', mixedEnum, '0', 'Pending'],
  ['negative', { '-2': 'Negative', Negative: -2 }, '-2', 'Negative'],
  ['fractional', { 0.5: 'Fraction', Fraction: 0.5 }, '0.5', 'Fraction'],
  ['leading-zero name', { 5: '01', 6: 'Other', '01': 5, Other: 6 }, '5', '01'],
  ['leading-zero other member', { 5: '01', 6: 'Other', '01': 5, Other: 6 }, '6', 'Other'],
  ['decimal name', { 7: '1.0', 8: 'Other', '1.0': 7, Other: 8 }, '7', '1.0'],
  ['decimal other member', { 7: '1.0', 8: 'Other', '1.0': 7, Other: 8 }, '8', 'Other'],
  ['exponent name', { 9: '1e2', 10: 'Other', '1e2': 9, Other: 10 }, '9', '1e2'],
  ['exponent other member', { 9: '1e2', 10: 'Other', '1e2': 9, Other: 10 }, '10', 'Other']
]) {
  test(`enum weights ${label}: reverse keys use ordinary-record selection`, () => {
    const weights = Object.freeze({ [key]: 1 });
    const bound = R.createRandom(() => 0);
    const position = Object.keys(collection).indexOf(key);
    assert.equal(
      R.randIndex(collection, weights, () => 0),
      position
    );
    assert.equal(
      R.index(collection, weights, () => 0),
      position
    );
    assert.equal(
      R.randPick(collection, weights, () => 0),
      expected
    );
    assert.equal(
      R.pick(collection, weights, () => 0),
      expected
    );
    assert.equal(R.createPicker(collection, weights, () => 0)(), expected);
    assert.equal(bound.index(collection, weights), position);
    assert.equal(bound.pick(collection, weights), expected);
    assert.equal(bound.createPicker(collection, weights)(), expected);
  });
}

test('enum weights: forward and reverse keys can be combined without changing the selected domain', () => {
  const weights = { 0: 1, Complete: 1 };
  assert.equal(
    R.pick(numericEnum, weights, () => 0),
    'Pending'
  );
  assert.equal(
    R.pick(numericEnum, weights, () => 0.5),
    1
  );
  assert.equal(R.createRandom(() => 0.5).createPicker(numericEnum, weights)(), 1);
});

test('enum weights: nonexistent reverse keys and values-as-keys still reject before a draw', () => {
  const unused = () => assert.fail('An invalid weight key must be rejected before sampling');
  for (const [collection, weights] of [
    [numericEnum, { 99: 1 }],
    [stringEnum, { 0: 1 }],
    [mixedEnum, { complete: 1 }],
    [{ Pending: 0, Complete: 1 }, { 0: 1 }],
    [{ 0: 5, 1: 6 }, { 5: 1 }]
  ]) {
    assert.throws(() => R.randIndex(collection, weights, unused), RangeError);
    assert.throws(() => R.randPick(collection, weights, unused), RangeError);
    assert.throws(() => R.createPicker(collection, weights, unused), RangeError);
  }
});

test('inline collection methods and generators retain their runtime item types', () => {
  const bound = R.createRandom(() => 0);
  const record = {
    handler() {
      return 'ok';
    }
  };
  assert.equal(R.randPick(record, { handler: 1 }), record.handler);
  assert.equal(R.createPicker(record, { handler: 1 })(), record.handler);
  assert.equal(bound.pick(record, { handler: 1 }), record.handler);
  assert.deepEqual(
    R.randSample(
      {
        *[Symbol.iterator]() {
          yield 1;
        }
      },
      1
    ),
    [1]
  );
  assert.deepEqual(
    bound.shuffle({
      *[Symbol.iterator]() {
        yield 1;
      }
    }),
    [1]
  );
});

test('empty and symbol-only records reject primitive weight containers', () => {
  const bound = R.createRandom(() => 0);
  for (const collection of [{}, { [Symbol('hidden')]: 1 }]) {
    for (const weights of [42, 'invalid', false]) {
      assert.throws(() => R.randPick(collection, weights), TypeError);
      assert.throws(() => R.randIndex(collection, weights), TypeError);
      assert.throws(() => R.createPicker(collection, weights), TypeError);
      assert.throws(() => bound.pick(collection, weights), TypeError);
    }
  }
});
