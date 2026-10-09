var randomUnit = require('./utils/randomUnit.js');

/**
 * Generates a random boolean with the supplied probability of `true`.
 *
 * For a uniform source, `0.2` gives a 20% chance of `true`. `probability` must be a finite
 * primitive number from `0` to `1`; it is not coerced. At `0` or `1`, the result is
 * deterministic and the source is neither inspected nor called. Other probabilities
 * compare one draw with the threshold.
 *
 * @param {number} probability The required probability in `[0, 1]`.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {boolean} `true` for probability `1` or a draw below `probability`; otherwise
 * `false`.
 * @throws {TypeError} For a non-number probability or invalid source types/results.
 * @throws {RangeError} For a probability outside `[0, 1]`, `NaN`, infinities or invalid
 * source draws.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randchanceprobability-random
 * @example
 * randChance(0.2);                                 // => true with approximately 20% probability
 * randChance(0);                                   // => false
 * randChance(1);                                   // => true
 * randChance(0.5, function () { return 0.25; });   // => true
 * randChance(0.5, function () { return 0.5; });    // => false
 * randChance(-0.1);                                // => throws RangeError
 * randChance(NaN);                                 // => throws RangeError
 * randChance("0.5");                               // => throws TypeError
 * @since 2.0.0
 * @static
 */
module.exports = function (probability, random) {
  if (typeof probability !== 'number') throw new TypeError('Expected probability to be a number');
  if (!(probability >= 0 && probability <= 1)) {
    throw new RangeError('Expected probability in [0, 1]');
  }
  if (probability === 0) return false;
  if (probability === 1) return true;
  return randomUnit(random) < probability;
};
