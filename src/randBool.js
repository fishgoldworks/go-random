var randomUnit = require('./utils/randomUnit.js');

/**
 * Generates a random boolean value.
 *
 * A draw below `0.5` produces `false`; a draw of `0.5` or greater produces `true`. Each
 * call draws once from the source.
 *
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {boolean} `true` for a draw of at least `0.5`; otherwise `false`.
 * @throws {TypeError} For a non-function source or a non-number source result.
 * @throws {RangeError} For a non-finite source result or a draw outside `[0, 1)`.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randboolrandom
 * @example
 * randBool();                              // => true or false
 * randBool(function () { return 0; });     // => false
 * randBool(function () { return 0.49; });  // => false
 * randBool(function () { return 0.5; });   // => true
 * randBool(function () { return 0.99; });  // => true
 * randBool(function () { return 1; });     // => throws RangeError
 * randBool(null);                          // => throws TypeError
 * @since 1.0.0
 * @static
 */
module.exports = function (random) {
  // Validate and propagate the same per-call source used by other
  // helpers. The default remains non-cryptographic Math.random.
  return randomUnit(random) >= 0.5;
};
