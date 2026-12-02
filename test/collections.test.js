'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, noRandom, label } = require('./helpers/helpers.js');

const fixtures = [
  ['array', () => ['a', 'b']],
  ['frozen array', () => Object.freeze(['a', 'b'])],
  ['foreign-realm array', () => vm.runInNewContext('["a", "b"]')],
  ['string', () => 'ab'],
  ['Unicode string', () => '😀b', '😀'],
  ['ordinary record', () => ({ a: 'a', b: 'b' })],
  ['null-prototype record', () => Object.assign(Object.create(null), { a: 'a', b: 'b' })],
  ['foreign-realm record', () => vm.runInNewContext('({a: "a", b: "b"})')],
  ['Set', () => new Set(['a', 'b'])],
  [
    'Map',
    () =>
      new Map([
        ['a', 1],
        ['b', 2]
      ]),
    ['a', 1],
    ['b', 2]
  ],
  [
    'generator',
    () =>
      (function* () {
        yield 'a';
        yield 'b';
      })()
  ],
  [
    'plain-object iterable',
    () => ({
      extra: 'ignored',
      *[Symbol.iterator]() {
        yield 'a';
        yield 'b';
      }
    })
  ],
  [
    'iterable function',
    () =>
      Object.assign(function () {}, {
        [Symbol.iterator]: function* () {
          yield 'a';
          yield 'b';
        }
      })
  ],
  ['array-like record', () => ({ 0: 'a', 1: 'b', length: 2 })],
  [
    'arguments object',
    () =>
      (function () {
        return arguments;
      })('a', 'b')
  ],
  ['typed array', () => new Uint8Array([11, 22]), 11, 22],
  ['boxed string', () => new String('ab')]
];
for (const [name, factory, first = 'a', second = 'b'] of fixtures) {
  test(`randIndex: ${name} exposes ordinal positions`, () => {
    assert.equal(
      R.randIndex(factory(), undefined, () => 0),
      0
    );
    assert.equal(
      R.randIndex(factory(), undefined, () => 0.75),
      1
    );
  });

  test(`randPick: ${name} exposes values in its documented order`, () => {
    assert.deepEqual(
      R.randPick(factory(), undefined, () => 0),
      first
    );
    assert.deepEqual(
      R.randPick(factory(), undefined, () => 0.75),
      second
    );
  });

  test(`weighted selection: array weights align with ${name}`, () => {
    assert.equal(
      R.randIndex(factory(), [0, 1], () => 0),
      1
    );
    assert.deepEqual(
      R.randPick(factory(), [0, 1], () => 0),
      second
    );
  });
}

for (const [name, factory] of [
  ['undefined', () => undefined],
  ['null', () => null],
  ['number', () => 12],
  ['boolean', () => true],
  ['symbol', () => Symbol('x')],
  ['bigint', () => 1n],
  ['ordinary function', () => function (a, b) {}],
  ['Date', () => new Date(0)],
  ['RegExp', () => /a/],
  [
    'class instance',
    () =>
      new (class Example {
        constructor() {
          this.a = 'a';
        }
      })()
  ],
  ['empty array', () => []],
  ['empty string', () => ''],
  ['empty record', () => ({})],
  ['empty Set', () => new Set()],
  ['empty Map', () => new Map()],
  ['empty generator', () => (function* () {})()],
  ['zero-length array-like', () => ({ 0: 'ignored', length: 0 })]
]) {
  test(`collections: ${name} has no selectable item without drawing`, () => {
    assert.equal(R.randIndex(factory(), undefined, noRandom), -1);
    assert.equal(R.randPick(factory(), undefined, noRandom), undefined);
  });
}
for (const weights of [undefined, null, []]) {
  test(`collections: empty arrays with ${label(weights)} weights retain sentinel results`, () => {
    assert.equal(R.randIndex([], weights, noRandom), -1);
    assert.equal(R.randPick([], weights, noRandom), undefined);
  });
}
test('collections: an exhausted iterator stays empty', () => {
  const iterator = (function* () {
    yield 'a';
  })();
  assert.equal(R.randPick(iterator), 'a');
  assert.equal(R.randPick(iterator, undefined, noRandom), undefined);
  assert.equal(R.randIndex(iterator, undefined, noRandom), -1);
});

test('collections: sparse arrays retain indexed slots, including holes', () => {
  const values = new Array(2);
  values[1] = 'b';
  assert.equal(
    R.randIndex(values, undefined, () => 0),
    0
  );
  assert.equal(
    R.randPick(values, undefined, () => 0),
    undefined
  );
  assert.equal(
    R.randPick(values, undefined, () => 0.75),
    'b'
  );
});

test('collections: array-like gaps become undefined values', () => {
  const values = { 1: 'b', length: 2 };
  assert.equal(
    R.randPick(values, undefined, () => 0),
    undefined
  );
  assert.equal(
    R.randPick(values, undefined, () => 0.75),
    'b'
  );
});

test('collections: arrays retain indexed semantics over a custom iterator', () => {
  const values = ['a', 'b'];
  values[Symbol.iterator] = function* () {
    yield 'wrong';
  };
  assert.equal(
    R.randPick(values, undefined, () => 0),
    'a'
  );
});

test('collections: callable iterators take priority over numeric length', () => {
  const values = {
    length: 900,
    *[Symbol.iterator]() {
      yield 'a';
    }
  };
  assert.equal(R.randPick(values), 'a');
});

test('collections: record order is Object.keys order, including numeric names', () => {
  const record = { 8: 'eight', 2: 'two', z: 'zed', a: 'aye' };
  assert.equal(
    R.randPick(record, [1, 0, 0, 0], () => 0),
    'two'
  );
  assert.equal(
    R.randPick(record, { a: 1 }, () => 0),
    'aye'
  );
  assert.equal(
    R.randIndex(record, { a: 1 }, () => 0),
    3
  );
});

test('collections: record symbols and non-enumerable values are ignored', () => {
  const record = { a: 'a', [Symbol('hidden')]: 'wrong' };
  Object.defineProperty(record, 'hidden', { value: 'wrong' });
  assert.equal(R.randPick(record), 'a');
});

test('collections: a constructor property is ordinary record data', () => {
  assert.equal(R.randPick({ constructor: 'a' }), 'a');
});

test('collections: a non-numeric length property remains record data', () => {
  const record = { length: 'a' };
  assert.equal(R.randPick(record), 'a');
  assert.equal(
    R.randPick(record, { length: 1 }, () => 0),
    'a'
  );
});
for (const length of [-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, 2 ** 32]) {
  test(`collections: rejects an unmaterializable numeric length ${label(length)}`, () => {
    assert.throws(() => R.randPick({ length }), RangeError);
    assert.throws(() => R.randIndex({ length }), RangeError);
  });
}
test('collections: unweighted array indexing never reads values', () => {
  const values = new Array(2);
  Object.defineProperty(values, 0, {
    get() {
      throw new Error('Index selection read a value');
    }
  });
  Object.defineProperty(values, 1, {
    get() {
      throw new Error('Index selection read a value');
    }
  });
  assert.equal(
    R.randIndex(values, undefined, () => 0),
    0
  );
});

test('collections: array picking reads only the selected value', () => {
  const values = ['a', 'b'];
  Object.defineProperty(values, 0, {
    get() {
      throw new Error('Unselected value read');
    }
  });
  assert.equal(
    R.randPick(values, undefined, () => 0.75),
    'b'
  );
});

test('collections: weighted array indexing also avoids value reads', () => {
  const values = new Array(2);
  Object.defineProperty(values, 1, {
    get() {
      throw new Error('Index selection read a value');
    }
  });
  assert.equal(
    R.randIndex(values, [0, 1], () => 0),
    1
  );
});
for (const weighted of [false, true]) {
  test(`collections: generators are traversed once (${weighted ? 'weighted' : 'unweighted'})`, () => {
    let yielded = 0;
    function* values() {
      yielded++;
      yield 'a';
      yielded++;
      yield 'b';
    }
    assert.equal(
      R.randPick(values(), weighted ? [1, 1] : undefined, () => 0),
      'a'
    );
    assert.equal(yielded, 2);
  });

  test(`collections: iterator method getter is read once (${weighted ? 'weighted' : 'unweighted'})`, () => {
    let reads = 0;
    const values = {
      get [Symbol.iterator]() {
        if (++reads > 1) throw new Error('Iterator getter read twice');
        return function* () {
          assert.equal(this, values);
          yield 'a';
        };
      }
    };
    assert.equal(
      R.randPick(values, weighted ? [1] : undefined, () => 0),
      'a'
    );
    assert.equal(reads, 1);
  });

  test(`collections: array-like length is read once (${weighted ? 'weighted' : 'unweighted'})`, () => {
    let reads = 0;
    const values = {
      0: 'a',
      get length() {
        if (++reads > 1) throw new Error('Length read twice');
        return 1;
      }
    };
    assert.equal(
      R.randPick(values, weighted ? [1] : undefined, () => 0),
      'a'
    );
    assert.equal(reads, 1);
  });
}
test('collections: a non-numeric record length getter is read once with named weights', () => {
  let reads = 0;
  const values = {
    get length() {
      if (++reads > 1) throw new Error('Length read twice');
      return 'a';
    }
  };
  assert.equal(
    R.randPick(values, { length: 1 }, () => 0),
    'a'
  );
  assert.equal(reads, 1);
});

test('collections: each record value getter is read once', () => {
  let reads = 0;
  const values = {
    get a() {
      reads++;
      return 'a';
    }
  };
  assert.equal(R.randPick(values), 'a');
  assert.equal(reads, 1);
});

test('collections: named weights use the same key snapshot as record values', () => {
  const values = {
    get 0() {
      this[1] = 'inserted';
      return 'a';
    },
    2: 'b'
  };
  assert.equal(
    R.randPick(values, { 2: 1 }, () => 0),
    'b'
  );
});

test('collections: changing the original record from a weight getter does not shift its values', () => {
  const values = { a: 'a', b: 'b' };
  const weights = {
    get a() {
      delete values.b;
      return 0;
    },
    b: 1
  };
  assert.equal(
    R.randPick(values, weights, () => 0),
    'b'
  );
});

test('collections: iterator completion follows truthiness and does not read a finished value', () => {
  const values = {
    [Symbol.iterator]() {
      return {
        next() {
          return {
            done: 1,
            get value() {
              throw new Error('Read completed iterator value');
            }
          };
        }
      };
    }
  };
  assert.equal(R.randIndex(values), -1);
});

test('collections: malformed iterators throw rather than silently becoming records', () => {
  assert.throws(
    () =>
      R.randPick({
        [Symbol.iterator]() {
          return 1;
        }
      }),
    TypeError
  );
  assert.throws(
    () =>
      R.randPick({
        [Symbol.iterator]() {
          return {
            next() {
              return 1;
            }
          };
        }
      }),
    TypeError
  );
});

test('collections: iterator and accessor exceptions propagate unchanged', () => {
  const error = new Error('input failed');
  for (const value of [
    {
      get [Symbol.iterator]() {
        throw error;
      }
    },
    {
      [Symbol.iterator]() {
        throw error;
      }
    },
    {
      [Symbol.iterator]() {
        return {
          next() {
            throw error;
          }
        };
      }
    },
    {
      get a() {
        throw error;
      }
    },
    {
      get length() {
        throw error;
      }
    }
  ])
    assert.throws(
      () => R.randPick(value),
      (actual) => actual === error
    );
});

test('collections: inputs and contained object identities are preserved', () => {
  const item = Object.freeze({ a: 1 });
  const array = Object.freeze([item, 'b']),
    weights = Object.freeze([1, 0]);
  assert.equal(
    R.randPick(array, weights, () => 0),
    item
  );
  assert.deepEqual(array, [item, 'b']);
  assert.deepEqual(weights, [1, 0]);
});
