/**
 * One validated draw, with per-call injection instead of mutable global
 * configuration. A supplied source must produce numeric values in [0, 1).
 * Math.random is the non-cryptographic default; this helper does not improve
 * the entropy, independence or security of a supplied source.
 * @example
 * randomUnit(function () { return 0.25; }); // => 0.25
 */
module.exports = function (random) {
  random = random === undefined ? Math.random : random;
  if (typeof random !== 'function') {
    throw new TypeError('Expected random to be a function');
  }

  var value = random();
  if (typeof value !== 'number') {
    throw new TypeError('Expected random() to return a number');
  }
  if (!(value >= 0 && value < 1)) {
    throw new RangeError('Expected random() to return a value in [0, 1)');
  }
  return value;
};
