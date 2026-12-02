'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, noRandom } = require('./helpers/helpers.js');

// Exercise only public APIs. An iterator function's own properties are not
// part of the iterable protocol; receiver binding and yielded values are.
const consumers = [
  ['randIndex', (input, source) => R.randIndex(input, undefined, source), 0],
  ['randPick', (input, source) => R.randPick(input, undefined, source), 'a'],
  ['randShuffle', (input, source) => R.randShuffle(input, source), ['b', 'a']],
  ['randSample', (input, source) => R.randSample(input, 1, source), ['a']],
  ['createPicker', (input, source) => R.createPicker(input, undefined, source)(), 'a']
];

test('indexed collection reads include inherited values while preserving the input', () => {
  const items = new Array(2);
  const prototype = Object.create(Array.prototype);
  Object.defineProperty(prototype, 0, { value: 'inherited', writable: true });
  Object.setPrototypeOf(items, prototype);
  items[1] = 'own';
  assert.equal(
    R.randPick(items, null, () => 0),
    'inherited'
  );
  assert.equal(R.createPicker(items, null, () => 0)(), 'inherited');
  assert.deepEqual(
    R.randSample(items, 1, () => 0),
    ['inherited']
  );
  assert.deepEqual(
    R.randShuffle(items, () => 0),
    ['own', 'inherited']
  );
  assert.equal(Object.prototype.hasOwnProperty.call(items, 0), false);
  assert.equal(items[1], 'own');
});

for (const [shape, configure] of [
  ['ordinary', () => {}],
  ['shadowed call property', (method) => Object.defineProperty(method, 'call', { value: null })],
  ['null function prototype', (method) => Object.setPrototypeOf(method, null)]
]) {
  for (const [name, consume, expected] of consumers) {
    test(`collection protocol: ${name} accepts an iterator with ${shape}`, () => {
      let starts = 0;
      const input = { values: ['a', 'b'] };
      const method = function* () {
        starts++;
        assert.equal(this, input);
        yield* this.values;
      };
      configure(method);
      input[Symbol.iterator] = method;
      // A platform control demonstrates that the fixture is a valid iterable.
      assert.deepEqual(Array.from(input), ['a', 'b']);
      starts = 0;
      assert.deepEqual(
        consume(input, () => 0),
        expected
      );
      assert.equal(starts, 1);
      assert.equal(input[Symbol.iterator], method);
      assert.deepEqual(input.values, ['a', 'b']);
    });
  }
}

test('collection protocol: an iterator call getter is never inspected', () => {
  const method = function* () {
    yield 'a';
  };
  Object.defineProperty(method, 'call', {
    get() {
      throw new Error('The call property is not part of iteration');
    }
  });
  assert.equal(R.randPick({ [Symbol.iterator]: method }, undefined, noRandom), 'a');
});

test('collection protocol: a shadow call method cannot replace the yielded values', () => {
  const method = function* () {
    yield 'a';
  };
  method.call = function* () {
    yield 'wrong';
  };
  assert.equal(R.randPick({ [Symbol.iterator]: method }, undefined, noRandom), 'a');
});

test('collection protocol: callable proxies receive the original receiver without property reads', () => {
  let calls = 0;
  const input = {};
  input[Symbol.iterator] = new Proxy(
    function* () {
      yield 'a';
    },
    {
      get() {
        throw new Error('Iterator function properties must not be inspected');
      },
      apply(target, receiver, args) {
        calls++;
        assert.equal(receiver, input);
        assert.deepEqual(args, []);
        return Reflect.apply(target, receiver, args);
      }
    }
  );
  assert.equal(R.randPick(input, undefined, noRandom), 'a');
  assert.equal(calls, 1);
});

test('collection protocol: foreign iterator functions can shadow call', () => {
  const input = vm.runInNewContext(`(() => {
    const value = { label: 'foreign' };
    const method = function* () { yield this.label; };
    Object.defineProperty(method, 'call', { value: false });
    value[Symbol.iterator] = method;
    return value;
  })()`);
  assert.equal(R.randPick(input, undefined, noRandom), 'foreign');
});

test('collection protocol: concise source-bound consumers use the same callable contract', () => {
  const rand = R.createRandom(noRandom);
  const method = function* () {
    yield 'a';
  };
  Object.setPrototypeOf(method, null);
  const input = { [Symbol.iterator]: method };
  assert.equal(rand.index(input), 0);
  assert.equal(rand.pick(input), 'a');
  assert.deepEqual(rand.shuffle(input), ['a']);
  assert.deepEqual(rand.sample(input, 1), ['a']);
  assert.equal(rand.createPicker(input)(), 'a');
});

test('collection protocol: a real iterator exception propagates despite an overridden call', () => {
  const failure = new Error('Original iterator failure');
  const method = function () {
    throw failure;
  };
  method.call = function* () {
    yield 'wrong';
  };
  assert.throws(
    () => R.randPick({ [Symbol.iterator]: method }, undefined, noRandom),
    (error) => error === failure
  );
});

test('collection protocol: malformed iterator results cannot be hidden by a shadow call', () => {
  for (const result of [null, 42, { next: () => 1 }]) {
    const method = function () {
      return result;
    };
    method.call = function* () {
      yield 'wrong';
    };
    assert.throws(() => R.randPick({ [Symbol.iterator]: method }, undefined, noRandom), TypeError);
  }
});

test('collection protocol: named weights reject iterables before invoking the iterator', () => {
  const method = function () {
    throw new Error('Iterator must not run');
  };
  Object.defineProperty(method, 'call', {
    get() {
      throw new Error('Call must not be inspected');
    }
  });
  const input = { [Symbol.iterator]: method };
  for (const name of ['randIndex', 'randPick', 'createPicker']) {
    assert.throws(() => R[name](input, {}, noRandom), TypeError);
  }
});

test('collection protocol: iterator acquisition and next-method reads occur once', () => {
  let methodReads = 0;
  let nextReads = 0;
  let index = 0;
  const next = function () {
    assert.equal(this, iterator);
    return index < 2 ? { value: ['a', 'b'][index++], done: false } : { done: true };
  };
  Object.defineProperty(next, 'call', { value: null });
  const iterator = {
    get next() {
      if (++nextReads > 1) throw new Error('next read twice');
      return next;
    }
  };
  const input = {
    get [Symbol.iterator]() {
      if (++methodReads > 1) throw new Error('Iterator method read twice');
      return function () {
        assert.equal(this, input);
        return iterator;
      };
    },
    get length() {
      throw new Error('Iterable length must not be read');
    }
  };
  assert.equal(
    R.randPick(input, undefined, () => 0),
    'a'
  );
  assert.equal(methodReads, 1);
  assert.equal(nextReads, 1);
});

test('collection protocol: a generator is fully consumed before drawing randomness', () => {
  const trace = [];
  const failure = new Error('Source failure');
  function* values() {
    try {
      trace.push('a');
      yield 'a';
      trace.push('b');
      yield 'b';
    } finally {
      trace.push('complete');
    }
  }
  const input = values();
  assert.throws(
    () =>
      R.randPick(input, undefined, () => {
        assert.deepEqual(trace, ['a', 'b', 'complete']);
        throw failure;
      }),
    (error) => error === failure
  );
  assert.deepEqual(input.next(), { value: undefined, done: true });
});

for (const [name, expected, selectedReads] of [
  ['randIndex', 0, 0],
  ['randPick', 'a', 1]
]) {
  test(`collection access: ${name} does not inspect array metadata or unselected slots`, () => {
    let reads = 0;
    const input = new Proxy(['a', 'b'], {
      get(target, key) {
        if (key === 'length') {
          return target.length;
        }
        if (key === '0') {
          reads++;
          return target[0];
        }
        throw new Error('Unexpected array read: ' + String(key));
      },
      ownKeys() {
        throw new Error('Array keys must not be enumerated');
      },
      getOwnPropertyDescriptor() {
        throw new Error('Array descriptors must not be read');
      },
      getPrototypeOf() {
        throw new Error('Array prototype must not be read');
      },
      set() {
        throw new Error('The collection must not be mutated');
      }
    });
    assert.equal(
      R[name](input, undefined, () => 0),
      expected
    );
    assert.equal(reads, selectedReads);
  });
}

for (const [name, consume, expected] of consumers.slice(2)) {
  test(`collection copies: ${name} bypasses array iterator, species and slice overrides`, () => {
    const input = ['a', 'b'];
    let reads = 0;
    Object.defineProperty(input, '0', {
      get() {
        reads++;
        return 'a';
      }
    });
    for (const key of [Symbol.iterator, 'constructor', 'slice']) {
      Object.defineProperty(input, key, {
        get() {
          throw new Error('Unexpected array override read');
        }
      });
    }
    Object.freeze(input);
    assert.deepEqual(
      consume(input, () => 0),
      expected
    );
    assert.equal(reads, 1);
    assert.equal(input.length, 2);
    assert.equal(input[1], 'b');
  });
}

test('collection records: special own keys retain their values without coercion', () => {
  const item = Object.freeze({ id: 'kept' });
  const input = Object.create(null);
  Object.defineProperty(input, '__proto__', { value: item, enumerable: true });
  for (const key of [Symbol.toPrimitive, Symbol.toStringTag, 'hidden']) {
    Object.defineProperty(input, key, {
      get() {
        throw new Error('Hidden properties must not be read');
      }
    });
  }
  assert.equal(R.randPick(input, undefined, noRandom), item);
  assert.equal(R.randIndex(input, undefined, noRandom), 0);
});

for (const [label, replacement] of [
  ['missing constructor', undefined],
  ['null constructor', null],
  ['missing iterator member', function Symbol() {}]
]) {
  test('collection protocol: retains an acquired iterator through a ' + label, () => {
    const original = global.Symbol;
    const key = original.iterator;
    const item = { id: 'retained' };
    function input() {
      const collection = {};
      Object.defineProperty(collection, key, {
        get() {
          global.Symbol = replacement;
          return function () {
            assert.equal(this, collection);
            let done = false;
            return {
              next() {
                if (done) {
                  return { done: true };
                }
                done = true;
                return { value: item, done: false };
              }
            };
          };
        }
      });
      return collection;
    }
    let control;
    try {
      control = Array.from(input());
    } finally {
      global.Symbol = original;
    }
    assert.equal(control.length, 1);
    assert.equal(control[0], item);
    for (const consume of [
      (value) => R.randPick(value, undefined, noRandom),
      (value) => R.createPicker(value, undefined, noRandom)(),
      (value) => R.randShuffle(value, noRandom)[0],
      (value) => R.randSample(value, 1, noRandom)[0]
    ]) {
      let result;
      try {
        result = consume(input());
        assert.equal(global.Symbol, replacement);
      } finally {
        global.Symbol = original;
      }
      assert.equal(result, item);
    }
  });
}
