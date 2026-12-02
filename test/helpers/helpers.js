'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const imported = require(
  process.env.GO_RANDOM_ENTRY ? path.resolve(process.env.GO_RANDOM_ENTRY) : path.join(__dirname, '../..', 'index.js')
);
const library = imported.default || imported;

function seeded(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function sequence(values, fallback = 0) {
  let index = 0;
  return () => (index < values.length ? values[index++] : fallback);
}

function inRange(value, min, max, integer = false) {
  assert.equal(typeof value, 'number');
  assert(Number.isFinite(value), `Expected a finite number, received ${value}`);
  if (integer) assert(Number.isSafeInteger(value), `Expected a safe integer, received ${value}`);
  assert(value >= min && value <= max, `${value} is outside [${min}, ${max}]`);
}

function noRandom() {
  throw new Error('A deterministic/empty result must not draw randomness');
}

function label(value) {
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'symbol') {
    return String(value);
  }
  if (typeof value === 'bigint') {
    return value + 'n';
  }
  if (Object.is(value, -0)) {
    return '-0';
  }
  return String(value);
}

module.exports = {
  library,
  assert,
  seeded,
  sequence,
  inRange,
  noRandom,
  label,
  MAX: Number.MAX_SAFE_INTEGER,
  nearOne: 1 - Number.EPSILON / 2
};
