'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: rand, assert, seeded, nearOne, noRandom } = require('./helpers/helpers.js');

// The assertions use public results, documented conversions and caller-visible
// effects. They do not import private validators or copy the tick-bound search.
for (const hook of ['primitive', 'valueOf', 'toString']) {
  test(`float conversion: ${hook} converts both bounds and precision once before drawing`, () => {
    const calls = { min: 0, max: 0, precision: 0 };
    function input(name, value) {
      const object = {};
      function convert(hint) {
        assert.equal(this, object);
        if (hook === 'primitive') assert.equal(hint, 'number');
        calls[name]++;
        assert.equal(calls[name], 1);
        return value;
      }
      if (hook === 'primitive') object[Symbol.toPrimitive] = convert;
      else if (hook === 'valueOf') object.valueOf = convert;
      else {
        object.valueOf = () => object;
        object.toString = convert;
      }
      return object;
    }
    const value = rand.randFloat(input('min', '0.31'), input('max', '0.29'), input('precision', '2'), () => {
      assert.deepEqual(calls, { min: 1, max: 1, precision: 1 });
      return 0;
    });
    assert.equal(value, 0.29);
    assert.deepEqual(calls, { min: 1, max: 1, precision: 1 });
  });
}
for (const [value, ErrorType] of [
  [NaN, TypeError],
  [Infinity, RangeError],
  [-1, RangeError],
  [1.5, RangeError]
]) {
  test(`float conversion: invalid precision ${value} is not reconverted or bypassed on a singleton`, () => {
    let calls = 0;
    const precision = {
      [Symbol.toPrimitive](hint) {
        assert.equal(hint, 'number');
        if (++calls > 1) throw new Error('Unexpected repeated precision conversion');
        return value;
      }
    };
    assert.throws(() => rand.randFloat(0, 0, precision, noRandom), ErrorType);
    assert.equal(calls, 1);
  });
}
test('float conversion: original precision-conversion exceptions retain their identity', () => {
  const failure = new Error('Precision conversion failed');
  let calls = 0;
  const precision = {
    valueOf() {
      calls++;
      throw failure;
    }
  };
  assert.throws(
    () => rand.randFloat(0, 1, precision, noRandom),
    (error) => error === failure
  );
  assert.equal(calls, 1);
});

test('unformatted floats: exact dyadic interpolation holds across binary scales', () => {
  // Every expected result is an exactly representable dyadic rational, including
  // the chosen subnormal and overflow-span intervals. No epsilon is needed.
  for (const exponent of [-1070, -1022, -500, -1, 0, 500, 1020, 1022]) {
    for (const [first, last] of [
      [-3, 3],
      [-3, -1],
      [1, 3]
    ]) {
      const min = first * 2 ** exponent;
      const max = last * 2 ** exponent;
      for (let numerator = 0; numerator < 8; numerator++) {
        const source = () => numerator / 8;
        const expected = ((8 - numerator) * first + numerator * last) * 2 ** (exponent - 3);
        assert.equal(rand.randFloat(min, max, null, source), expected);
        assert.equal(rand.createRandom(source).float(max, min), expected);
      }
    }
  }
});

test('decimal floats: adjacent representable bounds preserve independently enumerated tick membership', () => {
  const view = new DataView(new ArrayBuffer(8));
  function adjacent(value, up) {
    if (value === 0) {
      return up ? Number.MIN_VALUE : -Number.MIN_VALUE;
    }
    view.setFloat64(0, value);
    view.setBigUint64(0, view.getBigUint64(0) + (value > 0 === up ? 1n : -1n));
    return view.getFloat64(0);
  }
  const source = seeded(3471);
  for (let places = 0; places <= 100; places++) {
    for (const centre of [29, 2 ** 26, 2 ** 52, Number.MAX_SAFE_INTEGER - 32]) {
      for (const sign of [-1, 1]) {
        const tick = sign * centre;
        const value = (offset) => Number(`${BigInt(tick) + BigInt(offset)}e-${places}`);
        for (const bounds of [
          [value(0), value(0)],
          [adjacent(value(-2), true), adjacent(value(3), false)],
          [adjacent(value(0), false), adjacent(value(0), true)]
        ]) {
          const min = Math.min(...bounds),
            max = Math.max(...bounds);
          const allowed = new Set();
          // Enumerate a finite window wider than these small boundary intervals;
          // do not reimplement the production scaled-endpoint adjustment loops.
          for (let offset = -8; offset <= 8; offset++) {
            const candidate = value(offset);
            if (candidate >= min && candidate <= max) allowed.add(candidate);
          }
          assert(allowed.size > 0, 'This fixture must include a tick');
          for (let draw = 0; draw < 8; draw++) {
            assert(allowed.has(rand.randFloat(...bounds, places, source)), `Unexpected tick at precision ${places}`);
          }
        }
      }
    }
  }
});

test('decimal floats: an empty interior tick interval rejects at every supported precision', () => {
  for (let places = 0; places <= 100; places++) {
    for (const sign of [-1, 1]) {
      const min = sign * Number(`11e-${places + 1}`);
      const max = sign * Number(`19e-${places + 1}`);
      assert.throws(() => rand.randFloat(min, max, places, noRandom), RangeError);
    }
  }
});

for (const [min, max, expected] of [
  [-2.9, -1.1, [-2, -1]],
  [2.9, 1.1, [1, 2]],
  [-0.9, 0.9, [0, 0]],
  [-Number.MIN_VALUE, Number.MIN_VALUE, [0, 0]]
]) {
  test(`dates: fractional interval ${min}..${max} uses clipped timestamp endpoints`, () => {
    assert.equal(rand.randDate(min, max, () => 0).getTime(), expected[0]);
    assert.equal(
      rand
        .createRandom(() => nearOne)
        .date(min, max)
        .getTime(),
      expected[1]
    );
  });
}
for (const [name, make] of [
  ['local Date', (time) => new Date(time)],
  ['foreign Date', (time) => vm.runInNewContext(`new Date(${time})`)],
  ['Date subclass', (time) => new (class EventDate extends Date {})(time)]
]) {
  test(`dates: ${name} copies its timestamp without consulting instance overrides`, () => {
    const date = make(123);
    for (const key of ['getTime', 'valueOf', 'toString', Symbol.toPrimitive, Symbol.toStringTag]) {
      Object.defineProperty(date, key, {
        get() {
          throw new Error('Unexpected Date override read');
        }
      });
    }
    Object.freeze(date);
    const first = rand.randDate(date, date, noRandom);
    const second = rand.createRandom(noRandom).date(date, date);
    assert.equal(first.getTime(), 123);
    assert.equal(second.getTime(), 123);
    assert.notEqual(first, date);
    assert.notEqual(first, second);
    first.setTime(456);
    assert.equal(second.getTime(), 123);
    assert.equal(Date.prototype.getTime.call(date), 123);
  });

  test(`dates: invalid ${name} cannot supply a valid timestamp through overrides`, () => {
    const date = make(NaN);
    let calls = 0;
    for (const key of ['getTime', 'valueOf', Symbol.toPrimitive]) {
      Object.defineProperty(date, key, {
        value() {
          calls++;
          return 123;
        }
      });
    }
    assert.throws(() => rand.randDate(date, 123, noRandom), TypeError);
    assert.throws(() => rand.createRandom(noRandom).date(123, date), TypeError);
    assert.equal(calls, 0);
  });
}

test('dates: successful object conversion uses the default hint once per argument', () => {
  const calls = [];
  const input = (name, value) => ({
    [Symbol.toPrimitive](hint) {
      calls.push([name, hint]);
      return value;
    }
  });
  const value = rand.randDate(input('min', 3.9), input('max', 1.9), () => {
    assert.equal(calls.length, 2);
    const hints = new Map(calls);
    assert.equal(hints.get('min'), 'default');
    assert.equal(hints.get('max'), 'default');
    return 0;
  });
  assert.equal(value.getTime(), 1);
  assert.equal(calls.length, 2);
});

test('dates: explicit offsets represent the same epoch independently of the host timezone', () => {
  for (const text of ['1970-01-01T00:00:00.000Z', '1970-01-01T13:00:00.000+13:00', '1969-12-31T19:00:00.000-05:00']) {
    assert.equal(rand.randDate(text, 0, noRandom).getTime(), 0);
  }
});

for (const [min, max] of [
  [-8640000000000000, -8639999999999993],
  [8639999999999993, 8640000000000000]
]) {
  test(`dates: both inclusive endpoints remain reachable at the Date limit ${min}..${max}`, () => {
    assert.equal(rand.randDate(min, max, () => 0).getTime(), min);
    assert.equal(rand.randDate(max, min, () => nearOne).getTime(), max);
    const outside = min < 0 ? min - 1 : max + 1;
    assert.throws(() => rand.randDate(outside, max, noRandom), TypeError);
  });
}

test('dates: default clock is evaluated at each call, not when the source is bound', (t) => {
  let now = 7,
    reads = 0;
  t.mock.method(Date, 'now', () => {
    reads++;
    return now;
  });
  const bound = rand.createRandom(() => nearOne);
  assert.equal(reads, 0);
  assert.equal(bound.date().getTime(), 7);
  now = 15;
  assert.equal(bound.randDate(undefined).getTime(), 15);
  assert.equal(reads, 2);
  assert.equal(rand.randDate(0, 0, noRandom).getTime(), 0);
  assert.equal(reads, 2, 'Explicit bounds must not read the clock');
});
