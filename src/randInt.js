var expectValidNumber = require('./utils/expectValidNumber.js');
var sampleInteger = require('./utils/sampleInteger.js');

var MAX_SAFE_INTEGER = 9007199254740991;

/**
 * Generates a random safe integer within inclusive bounds.
 *
 * One argument sets the bound opposite zero; with no arguments, the bounds are `0` and
 * `Number.MAX_SAFE_INTEGER`. Numeric inputs are coerced, reversed bounds are swapped and
 * fractional bounds are rounded inward. The resulting endpoints must be safe integers,
 * with at least one integer in the interval.
 *
 * A single-value interval returns without inspecting the source. Rejection sampling may
 * use multiple draws; exact sequences and draw counts are not stable guarantees. Uniform
 * mapping assumes independent, uniform power-of-two source buckets.
 *
 * @param {*} [min=0] The numerically coercible inclusive lower bound.
 * @param {*} [max=Number.MAX_SAFE_INTEGER] The numerically coercible inclusive upper
 * bound.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {number} A randomly selected safe integer within the inclusive interval.
 * @throws {TypeError} For `NaN`, invalid numeric conversion or invalid source
 * types/results.
 * @throws {RangeError} For non-finite bounds, unsafe integer endpoints, an empty interval,
 * invalid draws or 128 consecutive rejected candidates.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randintmin-max-random
 * @example
 * randInt(2);                                    // => 0, 1 or 2
 * randInt();                                     // => 0 through 9007199254740991
 * randInt(-2);                                   // => -2, -1 or 0
 * randInt(-1, 2);                                // => -1, 0, 1 or 2
 * randInt(2, -1);                                // => same interval as above
 * randInt(0.1, 1.2);                             // => 1 (bounds rounded inward)
 * randInt(3, 3);                                 // => 3; no random draw
 * randInt("2", "2");                             // => 2 (numeric coercion)
 * randInt(null);                                 // => 0
 * randInt(undefined, 7);                         // => 0 through 7
 * randInt(0, 7, function () { return 0.75; });   // => 6
 * randInt(0.1, 0.2);                             // => throws RangeError (no integers)
 * randInt(Infinity);                             // => throws RangeError
 * randInt(NaN);                                  // => throws TypeError
 * @since 1.0.0
 * @static
 */
module.exports = function (min, max, random) {
  if (arguments.length === 1) {
    max = min;
    min = 0;
  }

  min = min !== undefined ? expectValidNumber(min, 'min') : 0;
  max = max !== undefined ? expectValidNumber(max, 'max') : MAX_SAFE_INTEGER;

  if (min > max) {
    var tmp = min;
    min = max;
    max = tmp;
  }

  min = Math.ceil(min);
  max = Math.floor(max);

  // Validate the effective interval, not just each original value.
  if (min > max) {
    throw new RangeError('Expected bounds containing at least one integer');
  }
  if (min < -MAX_SAFE_INTEGER || max > MAX_SAFE_INTEGER) {
    throw new RangeError('Expected integer endpoints within the safe-integer range');
  }

  // The sampler avoids the old single-draw 53-bit range defect and
  // supports even ranges whose unsigned span cannot be represented exactly.
  return sampleInteger(min, max, random);
};
