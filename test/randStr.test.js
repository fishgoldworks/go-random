'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, noRandom, seeded, label } = require('./helpers/helpers.js');

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
test('randStr: exported defaults contain the full 62-symbol alphabet', () => {
  assert.equal(R.DEFAULT_STRING_LENGTH, 8);
  assert.equal(R.randStr.DEFAULT_STRING_LENGTH, 8);
  assert.equal(R.DEFAULT_STRING_CHARS, ALPHABET);
  assert.equal(R.randStr.DEFAULT_STRING_CHARS, ALPHABET);
});

test('randStr: exposes its output cap on the function and package', () => {
  assert.equal(R.randStr.MAX_STRING_LENGTH, 1000000);
  assert.equal(R.MAX_STRING_LENGTH, 1000000);
});
for (const call of [() => R.randStr(), () => R.randStr(undefined), () => R.randStr(undefined, undefined)]) {
  test('randStr: omitted length and alphabet use the defaults', () => {
    const result = call();
    assert.equal(result.length, 8);
    assert([...result].every((value) => ALPHABET.includes(value)));
  });
}
for (const length of [0, -0, null, false, '', ' ']) {
  test(`randStr: zero-like length ${label(length)} gives an empty string without reading its alphabet`, () => {
    assert.equal(R.randStr(length, [42], noRandom), '');
  });
}
for (const length of [-1, 0.5, Infinity, -Infinity, 1000001, Number.MAX_SAFE_INTEGER]) {
  test(`randStr: rejects invalid or excessive length ${label(length)}`, () => {
    assert.throws(() => R.randStr(length, 'a', noRandom), RangeError);
  });
}
for (const length of [NaN, 'bad', {}, Symbol('length')]) {
  test(`randStr: rejects non-numeric length ${label(length)}`, () => assert.throws(() => R.randStr(length), TypeError));
}
for (const length of [
  '3',
  new Number(3),
  3n,
  {
    valueOf() {
      return 3;
    }
  }
]) {
  test(`randStr: retains numeric length coercion for ${label(length)}`, () =>
    assert.equal(R.randStr(length, 'a', noRandom), 'aaa'));
}
for (const chars of [null, '', [], [''], ['', '']]) {
  test(`randStr: empty alphabet ${label(chars)} returns without sampling`, () => {
    assert.equal(R.randStr(3, chars, noRandom), '');
  });
}
for (const chars of [42, true, {}, new Set(['a']), new String('a'), { 0: 'a', length: 1 }]) {
  test(`randStr: rejects unsupported alphabet ${label(chars)}`, () =>
    assert.throws(() => R.randStr(2, chars), TypeError));
}
for (const chars of [[1], [null], [undefined], [new String('a')], new Array(1), ['a', {}]]) {
  test(`randStr: rejects non-string token ${label(chars)}`, () => assert.throws(() => R.randStr(2, chars), TypeError));
}
for (const text of ['\uD800', '\uDC00', 'a\uD800b', '\uD800\uD800', '\uDC00\uDC00']) {
  test(`randStr: rejects malformed Unicode ${JSON.stringify(text)} in strings and token arrays`, () => {
    assert.throws(() => R.randStr(2, text), TypeError);
    assert.throws(() => R.randStr(2, [text]), TypeError);
    assert.throws(() => R.randPick(text), TypeError);
    assert.throws(() => R.randIndex(text), TypeError);
  });
}
for (const [length, chars, expected] of [
  [3, '😀', '😀😀😀'],
  [3, ['😀a'], '😀a😀'],
  [4, ['abc'], 'abca'],
  [3, ['', 'a'], 'aaa'],
  [2, ['abcd'], 'ab'],
  [3, ['e\u0301'], 'e\u0301e'],
  [3, '\u0000', '\u0000\u0000\u0000']
]) {
  test(`randStr: ${length} code points from ${JSON.stringify(chars)} preserve token boundaries`, () => {
    assert.equal(R.randStr(length, chars, noRandom), expected);
  });
}
test('randStr: string array entries are equally likely tokens, not flattened characters', () => {
  assert.equal(
    R.randStr(4, ['a', 'xyz'], () => 0.75),
    'xyzx'
  );
  assert.equal(
    R.randStr(4, ['a', 'xyz'], () => 0),
    'aaaa'
  );
});

test('randStr: repeated symbols preserve their multiplicity in the alphabet', () => {
  const output = Array.from({ length: 4 }, (_, i) => R.randStr(1, 'aaab', () => (i + 0.5) / 4)).join('');
  assert.equal(output, 'aaab');
});

test('randStr: every default symbol including uppercase H is reachable', () => {
  const found = new Set(),
    random = seeded(748);
  for (let i = 0; i < 4000; i++) found.add(R.randStr(1, undefined, random));
  assert.deepEqual([...found].sort(), [...ALPHABET].sort());
});

test('randStr: foreign-realm string arrays and frozen alphabets are supported', () => {
  assert.equal(R.randStr(3, vm.runInNewContext('["a"]'), noRandom), 'aaa');
  assert.equal(R.randStr(3, Object.freeze(['a']), noRandom), 'aaa');
});

test('randStr: each token getter is read only once before generation', () => {
  let reads = 0;
  const chars = ['a'];
  Object.defineProperty(chars, 0, {
    get() {
      if (++reads > 1) throw new Error('Token read twice');
      return 'a';
    }
  });
  assert.equal(R.randStr(5, chars, noRandom), 'aaaaa');
  assert.equal(reads, 1);
});

test('randStr: alphabets are snapshotted before the source is called', () => {
  const chars = ['a', 'b'];
  assert.equal(
    R.randStr(3, chars, () => {
      chars[0] = 'x';
      return 0;
    }),
    'aaa'
  );
});

test('randStr: token getter exceptions propagate unchanged', () => {
  const error = new Error('token failed'),
    chars = ['a'];
  Object.defineProperty(chars, 0, {
    get() {
      throw error;
    }
  });
  assert.throws(
    () => R.randStr(1, chars),
    (actual) => actual === error
  );
});

test('randStr: values at the documented output cap remain supported', () => {
  const result = R.randStr(1000000, 'a', noRandom);
  assert.equal(result.length, 1000000);
  assert.equal(result, 'a'.repeat(1000000));
});

test('randStr: changing published constant properties does not reconfigure generation', (t) => {
  const old = R.randStr.DEFAULT_STRING_CHARS;
  const cap = R.randStr.MAX_STRING_LENGTH;
  t.after(() => {
    R.randStr.DEFAULT_STRING_CHARS = old;
    R.randStr.MAX_STRING_LENGTH = cap;
  });
  R.randStr.DEFAULT_STRING_CHARS = '!';
  R.randStr.MAX_STRING_LENGTH = 0;
  assert.equal(
    R.randStr(1, undefined, () => 0),
    '0'
  );
  assert.equal(R.randStr(1, 'a', noRandom), 'a');
});
