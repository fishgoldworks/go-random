'use strict';

const { test } = require('node:test');
const { library: rand, assert, noRandom } = require('./helpers/helpers.js');

// Public string contracts: native iteration/isWellFormed provide the Unicode
// oracle, not the library's private splitter or its index-selection algorithm.
test('string: converts length once before reading alphabet values or drawing', () => {
  const events = [];
  const length = {
    [Symbol.toPrimitive](hint) {
      assert.equal(hint, 'number');
      events.push('length');
      return 3;
    }
  };
  const chars = [null, null];
  for (const [index, value] of ['a', 'b'].entries()) {
    Object.defineProperty(chars, index, {
      get() {
        events.push(index);
        return value;
      }
    });
  }
  assert.equal(
    rand.randStr(length, chars, () => {
      assert.deepEqual(events, ['length', 0, 1]);
      return 0;
    }),
    'aaa'
  );
  assert.deepEqual(events, ['length', 0, 1]);
});

test('string: invalid converted lengths are not reconverted for diagnostics', () => {
  for (const [value, ErrorType] of [
    [NaN, TypeError],
    [Infinity, RangeError],
    [-1, RangeError],
    [1.5, RangeError]
  ]) {
    let conversions = 0;
    const length = {
      [Symbol.toPrimitive]() {
        assert.equal(++conversions, 1);
        return value;
      }
    };
    assert.throws(() => rand.randStr(length, null, noRandom), ErrorType);
    assert.equal(conversions, 1);
  }
});

test('string: original length-conversion exceptions propagate without reading the alphabet', () => {
  const original = new Error('length failed');
  const length = {
    [Symbol.toPrimitive]() {
      throw original;
    }
  };
  const { proxy, revoke } = Proxy.revocable([], {});
  revoke();
  assert.throws(
    () => rand.randStr(length, proxy, noRandom),
    (error) => error === original
  );
});

test('string: empty alphabets do not bypass length-domain validation', () => {
  for (const alphabet of [null, '', [], ['', '']]) {
    for (const length of [-Number.MIN_VALUE, 0.5, 1000001, Infinity]) {
      assert.throws(() => rand.randStr(length, alphabet, noRandom), RangeError);
    }
  }
});

test('string: both zero signs bypass revoked alphabet and source proxies', () => {
  const alphabet = Proxy.revocable([], {});
  const source = Proxy.revocable(() => 0, {});
  alphabet.revoke();
  source.revoke();
  assert.equal(rand.randStr(0, alphabet.proxy, source.proxy), '');
  assert.equal(rand.randStr(-0, alphabet.proxy, source.proxy), '');
});

test('string: even an unselected trailing token is validated before any draw', () => {
  let draws = 0;
  const source = () => {
    draws++;
    return 0;
  };
  for (const invalid of [42, null, undefined, '\uD800', '\uDC00', 'ok\uD800']) {
    assert.throws(() => rand.randStr(1, ['safe', invalid], source), TypeError);
  }
  assert.equal(draws, 0);
  assert.equal(rand.randStr(1, ['safe', 'valid'], source), 's');
  assert(draws > 0);
});

test('string: malformed token suffixes are rejected even when the requested prefix is valid', () => {
  for (const token of ['safe\uD800', 'safe\uDC00', 'safe\uDBFF\uD800']) {
    assert.throws(() => rand.randStr(1, [token], noRandom), TypeError);
  }
  assert.equal(rand.randStr(1, ['safe😀'], noRandom), 's');
});

test('string: unsupported alphabets and entries do not invoke coercion hooks', () => {
  const invalid = {};
  for (const key of ['valueOf', 'toString', Symbol.toPrimitive, Symbol.toStringTag, Symbol.iterator]) {
    Object.defineProperty(invalid, key, {
      get() {
        throw new Error('Coercion or protocol lookup is not permitted');
      }
    });
  }
  assert.throws(() => rand.randStr(1, invalid, noRandom), TypeError);
  assert.throws(() => rand.randStr(1, ['safe', invalid], noRandom), TypeError);
});

test('string: array alphabets ignore iterator, constructor and copying-method overrides', () => {
  const chars = ['a', 'b'];
  for (const key of [Symbol.iterator, 'constructor', 'slice', 'map', 'filter', 'join']) {
    Object.defineProperty(chars, key, {
      get() {
        throw new Error('Only indexed alphabet values are used');
      }
    });
  }
  assert.equal(
    rand.randStr(3, chars, () => 0.75),
    'bbb'
  );
});

test('string: snapshots the length and every indexed token exactly once before sampling', () => {
  const reads = [];
  const chars = new Proxy(['😀a', 'b'], {
    get(target, key, receiver) {
      reads.push(key);
      return Reflect.get(target, key, receiver);
    },
    set() {
      throw new Error('The caller alphabet must not be written');
    }
  });
  assert.equal(
    rand.randStr(5, chars, () => {
      assert.deepEqual(reads, ['length', '0', '1']);
      return 0;
    }),
    '😀a😀a😀'
  );
});

test('string: generation continues from its snapshot after the alphabet proxy is revoked', () => {
  const { proxy, revoke } = Proxy.revocable(['😀a', 'b'], {});
  assert.equal(
    rand.randStr(5, proxy, () => {
      revoke();
      return 0;
    }),
    '😀a😀a😀'
  );
});

test('string: reusing a changed alphabet takes a new snapshot on each call', () => {
  const chars = ['a', 'bc'];
  assert.equal(
    rand.randStr(3, chars, () => 0.75),
    'bcb'
  );
  chars[0] = 'x';
  chars[1] = 'y';
  assert.equal(
    rand.randStr(3, chars, () => 0.75),
    'yyy'
  );
});

test('string: recursive generation uses separate token and output state', () => {
  const chars = Object.freeze(['😀a', 'b']);
  assert.equal(
    rand.randStr(5, chars, () => {
      assert.equal(
        rand.string(2, 'XY', () => 0.75),
        'YY'
      );
      assert.equal(rand.randStr(3, ['pq'], noRandom), 'pqp');
      return 0;
    }),
    '😀a😀a😀'
  );
  assert.deepEqual(chars, ['😀a', 'b']);
});

test('string: deterministic single-token paths do not inspect a revoked source', () => {
  const { proxy, revoke } = Proxy.revocable(() => 0, {});
  revoke();
  for (const [alphabet, expected] of [
    ['😀', '😀😀😀'],
    [['😀a'], '😀a😀'],
    [['', 'ab', ''], 'aba']
  ]) {
    assert.equal(rand.randStr(3, alphabet, proxy), expected);
  }
});

test('string: single-token repetitions cover every code-point remainder without normalisation', () => {
  const tokens = ['😀a', 'a😀b', '👩\u200d💻', 'e\u0301', '\r\n', '\0😀\uFFFF', '🇳🇿', 'é'];
  for (const token of tokens) {
    const points = Array.from(token);
    for (let length = 1; length <= points.length * 3 + 1; length++) {
      const expected = Array.from({ length }, (_, index) => points[index % points.length]).join('');
      const output = rand.randStr(length, [token], noRandom);
      assert.equal(output, expected);
      assert.equal(Array.from(output).length, length);
      assert(output.isWellFormed());
    }
  }
});

test('string: truncation follows code points rather than grapheme clusters or UTF-16 units', () => {
  for (const [token, count, expected] of [
    ['👩\u200d💻', 2, '👩\u200d'],
    ['🇳🇿', 1, '🇳'],
    ['e\u0301', 1, 'e'],
    ['é', 1, 'é'],
    ['\r\n', 1, '\r'],
    ['😀a', 1, '😀']
  ]) {
    assert.equal(rand.randStr(count, [token], noRandom), expected);
  }
});

test('string: valid Unicode scalar boundaries remain usable characters and token suffixes', () => {
  for (const codePoint of [0, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x103ff, 0x10400, 0x10fffe, 0x10ffff]) {
    const point = String.fromCodePoint(codePoint);
    assert.equal(rand.randStr(3, point, noRandom), point.repeat(3));
    assert.equal(rand.randStr(3, [point + 'a'], noRandom), point + 'a' + point);
  }
});

test('string: supplementary characters are accepted at the code-point cap on the sampled path', () => {
  const output = rand.randStr(1000000, '😀b', () => 0);
  assert.equal(output, '😀'.repeat(1000000));
  assert.equal(output.length, 2000000);
  assert(output.isWellFormed());
});

test('string: large sampled tokens preserve a final partial token near the cap', () => {
  const output = rand.randStr(999999, ['😀a', 'bc'], () => 0);
  assert.equal(output, '😀a'.repeat(499999) + '😀');
  assert(output.isWellFormed());
});

for (const [shape, alphabet] of [
  ['character alphabet', 'ab'],
  ['token alphabet', ['ab', '😀']]
]) {
  // Observe a valid trace first; do not fix a private draw-count or bucket algorithm.
  function trace() {
    const values = [];
    rand.randStr(5, alphabet, () => {
      values.push(0);
      return 0;
    });
    assert(values.length >= 2, 'The exercised case must require multiple independent draws');
    return values;
  }
  test(`string: ${shape} validates source results after partial generation`, () => {
    const values = trace();
    for (const [invalid, ErrorType] of [
      [NaN, RangeError],
      [1, RangeError],
      ['0', TypeError],
      [null, TypeError]
    ]) {
      for (let position = 1; position < values.length; position++) {
        let draws = 0;
        assert.throws(() => rand.randStr(5, alphabet, () => (draws++ === position ? invalid : 0)), ErrorType);
        assert.equal(draws, position + 1);
      }
    }
  });

  test(`string: ${shape} propagates late source exceptions without further draws`, () => {
    const values = trace();
    for (let position = 1; position < values.length; position++) {
      const original = new Error('source stopped');
      let draws = 0;
      assert.throws(
        () =>
          rand.randStr(5, alphabet, () => {
            if (draws++ === position) throw original;
            return 0;
          }),
        (error) => error === original
      );
      assert.equal(draws, position + 1);
    }
  });
}

test('string: a source-bound generator recovers after a failed call without retaining partial output', () => {
  let fail = false;
  let draws = 0;
  const original = new Error('source failed');
  const bound = rand.createRandom(() => {
    if (fail && ++draws === 2) throw original;
    return 0;
  });
  const chars = Object.freeze(['😀a', 'b']);
  fail = true;
  assert.throws(
    () => bound.string(5, chars),
    (error) => error === original
  );
  fail = false;
  assert.equal(bound.string(5, chars), '😀a😀a😀');
  assert.deepEqual(chars, ['😀a', 'b']);
});

test('string: all published default and limit properties remain informational', (t) => {
  const keys = ['DEFAULT_STRING_LENGTH', 'DEFAULT_STRING_CHARS', 'MAX_STRING_LENGTH'];
  const descriptors = [rand, rand.randStr].map((object) =>
    keys.map((key) => Object.getOwnPropertyDescriptor(object, key))
  );
  t.after(() => {
    [rand, rand.randStr].forEach((object, i) =>
      keys.forEach((key, j) => Object.defineProperty(object, key, descriptors[i][j]))
    );
  });
  for (const object of [rand, rand.randStr]) {
    object.DEFAULT_STRING_LENGTH = 0;
    object.DEFAULT_STRING_CHARS = '!';
    object.MAX_STRING_LENGTH = 0;
  }
  assert.equal(
    rand.randStr(undefined, undefined, () => 0),
    '00000000'
  );
  assert.equal(rand.randStr(1000000, 'x', noRandom).length, 1000000);
  assert.throws(() => rand.randStr(1000001, 'x', noRandom), RangeError);
});
