'use strict';

const { test } = require('node:test');
const { library: rand, assert, MAX, nearOne, seeded, inRange } = require('./helpers/helpers.js');

// Observe valid public calls rather than hard-code how many words or rejection
// attempts the sampler uses. Replay each observed later draw with invalid input.
const samplingPaths = [
  ['small non-power-of-two interval', 0, 2],
  ['large nonnegative interval', 0, 2 ** 27 - 1],
  ['full signed interval', -MAX, MAX]
];
for (const [name, min, max] of samplingPaths) {
  const trace = () => {
    const draws = [];
    const result = rand.randInt(min, max, () => {
      const value = draws.length === 0 ? nearOne : 0;
      draws.push(value);
      return value;
    });
    inRange(result, min, max, true);
    return draws;
  };

  test(`integer source: valid control completes for ${name}`, () => {
    assert(trace().length > 0);
  });
  for (const [description, value, ErrorType] of [
    ['numeric string', '0.5', TypeError],
    ['NaN', NaN, RangeError],
    ['exclusive upper endpoint', 1, RangeError]
  ]) {
    test(`integer source: ${name} validates ${description} on every later draw`, () => {
      const draws = trace();
      for (let position = 1; position < draws.length; position++) {
        let calls = 0;
        assert.throws(
          () =>
            rand.randInt(min, max, () => {
              const index = calls++;
              if (index < position) {
                return draws[index];
              }
              if (index === position) {
                return value;
              }
              throw new Error('Invalid source input was retried rather than rejected');
            }),
          ErrorType
        );
        assert.equal(calls, position + 1, 'Validation must stop at the invalid draw');
      }
    });
  }
  test(`integer source: ${name} preserves an exception from every later draw`, () => {
    const draws = trace();
    const failure = new Error('The caller source failed');
    for (let position = 1; position < draws.length; position++) {
      let calls = 0;
      assert.throws(
        () =>
          rand.randInt(min, max, () => {
            if (calls++ < position) {
              return draws[calls - 1];
            }
            throw failure;
          }),
        (error) => error === failure
      );
      assert.equal(calls, position + 1);
    }
  });
}

// Conversion hooks are user code. Check one conversion per argument and avoid
// coupling the assertions to helper names, diagnostic strings or validation order.
for (const hook of ['primitive', 'valueOf', 'toString']) {
  function input(value, counters, name) {
    const object = {};
    const convert = function (hint) {
      assert.equal(this, object);
      if (hook === 'primitive') assert.equal(hint, 'number');
      counters[name]++;
      if (counters[name] > 1) throw new Error('Unexpected repeated numeric conversion');
      return value;
    };
    if (hook === 'primitive') object[Symbol.toPrimitive] = convert;
    else if (hook === 'valueOf') object.valueOf = convert;
    else {
      object.valueOf = () => object;
      object.toString = convert;
    }
    return object;
  }

  test(`integer coercion: ${hook} converts each valid bound once before drawing`, () => {
    const counters = { min: 0, max: 0 };
    const min = input('2.1', counters, 'min');
    const max = input('5.9', counters, 'max');
    const value = rand.randInt(min, max, () => {
      assert.deepEqual(counters, { min: 1, max: 1 });
      return 0;
    });
    inRange(value, 3, 5, true);
    assert.deepEqual(counters, { min: 1, max: 1 });
  });

  test(`integer coercion: ${hook} invalid bounds are not converted again for diagnostics`, () => {
    for (const [value, ErrorType] of [
      [NaN, TypeError],
      [Infinity, RangeError],
      [-Infinity, RangeError]
    ]) {
      for (const endpoint of ['min', 'max']) {
        const counters = { bound: 0 };
        const bound = input(value, counters, 'bound');
        let draws = 0;
        const source = () => {
          draws++;
          return 0;
        };
        assert.throws(
          () => (endpoint === 'min' ? rand.randInt(bound, 7, source) : rand.randInt(0, bound, source)),
          ErrorType
        );
        assert.equal(counters.bound, 1);
        assert.equal(draws, 0);
      }
    }
  });
}

test('integer coercion: original conversion exceptions retain their identity on either bound', () => {
  for (const endpoint of ['min', 'max']) {
    const failure = { reason: 'Caller conversion failure' };
    let reads = 0;
    const bound = {
      [Symbol.toPrimitive]() {
        reads++;
        throw failure;
      }
    };
    assert.throws(
      () => (endpoint === 'min' ? rand.randInt(bound, 7) : rand.randInt(0, bound)),
      (error) => error === failure
    );
    assert.equal(reads, 1);
  }
});

test('deterministic numeric calls ignore an invalid source type', () => {
  for (const source of [null, {}, false]) {
    assert.equal(rand.randInt(7, 7, source), 7);
    assert.equal(rand.randInt(0.1, 1.2, source), 1);
    assert.equal(rand.randChance(0, source), false);
    assert.equal(rand.randChance(1, source), true);
  }
});

test('deterministic numeric calls do not resolve a missing default source', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Math, 'random');
  try {
    Object.defineProperty(Math, 'random', {
      configurable: true,
      get() {
        throw new Error('No random source should be resolved');
      }
    });
    assert.equal(rand.randInt(4, 4), 4);
    assert.equal(rand.randChance(0), false);
    assert.equal(rand.randChance(1), true);
  } finally {
    Object.defineProperty(Math, 'random', descriptor);
  }
});

for (const [name, invoke] of [
  ['randBool', (source) => rand.randBool(source)],
  ['randChance', (source) => rand.randChance(0.5, source)]
]) {
  test(`${name}: each nondeterministic result uses one validated draw`, () => {
    let calls = 0;
    const source = () => {
      calls++;
      if (calls > 1) throw new Error('Unexpected extra draw');
      return 0.25;
    };
    assert.equal(invoke(source), name === 'randChance');
    assert.equal(calls, 1);
  });
}

test('chance: strict probability validation does not invoke conversion hooks', () => {
  const probability = {
    [Symbol.toPrimitive]() {
      throw new Error('Probability must not be coerced');
    }
  };
  assert.throws(() => rand.randChance(probability), TypeError);
});

test('chance: smallest positive and largest sub-unit probabilities keep strict boundaries', () => {
  for (const probability of [Number.MIN_VALUE, Number.EPSILON, nearOne]) {
    assert.equal(
      rand.randChance(probability, () => 0),
      true
    );
    assert.equal(
      rand.randChance(probability, () => probability),
      false
    );
  }
  assert.throws(() => rand.randChance(-Number.MIN_VALUE), RangeError);
  assert.throws(() => rand.randChance(1 + Number.EPSILON), RangeError);
});

test('integer domains: every power-of-two span transition preserves signed safe endpoints', () => {
  const safe = BigInt(MAX);
  for (let bits = 1; bits <= 53; bits++) {
    for (const delta of [-1n, 0n, 1n]) {
      const span = (1n << BigInt(bits)) + delta;
      for (const min of [-safe, -(span / 2n), safe - span]) {
        const max = min + span;
        const source = seeded(bits * 71 + Number(delta) + 23);
        for (let draw = 0; draw < 32; draw++) {
          const value = rand.randInt(Number(min), Number(max), source);
          assert(Number.isSafeInteger(value));
          assert(BigInt(value) >= min && BigInt(value) <= max);
        }
      }
    }
  }
});
