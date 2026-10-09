var expectValidNumber = require('./utils/expectValidNumber.js');
var sampleInteger = require('./utils/sampleInteger.js');
var randomUnit = require('./utils/randomUnit.js');

var MAX_SAFE_INTEGER = 9007199254740991;

// Decimal exponent shifting avoids rounding a large 10^places factor
// before applying it. Parsing each tick also works above 22 decimal places,
// where dividing by a rounded power of ten can exclude valid singletons.
function shiftDecimal(value, places) {
  var parts = String(value).split('e');
  return Number(parts[0] + 'e' + (Number(parts[1] || 0) + places));
}

/**
 * Generates a finite random number within inclusive bounds, optionally at a decimal
 * precision.
 *
 * One argument sets the bound opposite zero; the defaults are `0` and `Number.MAX_VALUE`.
 * Numeric inputs are coerced and reversed bounds are swapped. Omitted or `null` precision
 * produces an unformatted sample; floating-point rounding can reach either endpoint.
 *
 * With `decimalPlaces`, selects from decimal steps that fit inside the interval, rather
 * than rounding an unrestricted sample. Precision must be an integer from `0` to `100`;
 * scaled bounds must fit the safe-integer range and contain a valid step. The result is a
 * `number`; use `toFixed()` separately for display. Adjacent steps may produce the same
 * number. This is neither exact decimal arithmetic nor uniform sampling of every
 * representable number.
 *
 * @param {*} [min=0] The numerically coercible inclusive lower bound.
 * @param {*} [max=Number.MAX_VALUE] The numerically coercible inclusive upper bound.
 * @param {*} [decimalPlaces] A numerically coercible integer from `0` to `100`; omitted or
 * `null` disables decimal-step sampling.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {number} A finite number within the bounds, on a permitted decimal step when
 * precision is supplied.
 * @throws {TypeError} For invalid numeric conversion or invalid source types/results.
 * @throws {RangeError} For non-finite bounds, invalid precision, unsafe scaled bounds, no
 * fitting decimal step, invalid draws or repeated rejections.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randfloatmin-max-decimalplaces-random
 * @example
 * randFloat(2.3);                                        // => Number between 0 and 2.3
 * randFloat();                                           // => Number from 0 to Number.MAX_VALUE
 * randFloat(-2.3);                                       // => Number between -2.3 and 0
 * randFloat(-1.2, 2.3);                                  // => unformatted numeric sample
 * randFloat(2.3, -1.2);                                  // => the same interval with reversed bounds
 * randFloat(0, 7, 0);                                    // => integer decimal tick: 0 through 7
 * randFloat(0, 0.3, 1);                                  // => 0, 0.1, 0.2 or 0.3 (numbers)
 * randFloat(0.29, 0.29, 2);                              // => 0.29
 * randFloat(1e-100, 1e-100, 100);                        // => 1e-100
 * randFloat("2", "2");                                   // => 2
 * randFloat(0, 1, null, function () { return 0.25; });   // => 0.25
 * randFloat(0, 0.3, 1, function () { return 0.5; });     // => 0.2
 * randFloat(1, 1, 2).toFixed(2);                         // => "1.00" (format at the call site)
 * randFloat(0.11, 0.12, 1);                              // => throws RangeError (empty grid)
 * randFloat(1, 2, 100);                                  // => throws RangeError (unsafe scaled bounds)
 * randFloat(0, 1, -1);                                   // => throws RangeError (invalid precision)
 * @since 1.0.0
 * @static
 */
module.exports = function (min, max, decimalPlaces, random) {
  if (arguments.length === 1) {
    max = min;
    min = 0;
  }

  min = min !== undefined ? expectValidNumber(min, 'min') : 0;
  max = max !== undefined ? expectValidNumber(max, 'max') : Number.MAX_VALUE;

  if (min > max) {
    var tmp = min;
    min = max;
    max = tmp;
  }

  if (decimalPlaces != null) {
    // Validate precision even for equal bounds. Fixed-precision
    // sampling is a discrete problem, not post-sampling string formatting.
    decimalPlaces = expectValidNumber(decimalPlaces, 'decimalPlaces');
    if (decimalPlaces < 0 || decimalPlaces > 100 || Math.floor(decimalPlaces) !== decimalPlaces) {
      throw new RangeError('Expected decimalPlaces to be an integer from 0 to 100');
    }

    var scaledMin = decimalPlaces === 0 ? min : shiftDecimal(min, decimalPlaces);
    var scaledMax = decimalPlaces === 0 ? max : shiftDecimal(max, decimalPlaces);
    if (Math.abs(scaledMin) > MAX_SAFE_INTEGER || Math.abs(scaledMax) > MAX_SAFE_INTEGER) {
      throw new RangeError('Expected decimal-scaled bounds within the safe-integer range');
    }

    var from = Math.ceil(scaledMin);
    var to = Math.floor(scaledMax);

    // At zero precision the bounds and ticks already share the integer
    // domain. No decimal parsing or endpoint round-trip correction is needed.
    if (decimalPlaces !== 0) {
      // Correct endpoints against the Number actually returned,
      // not an arbitrary epsilon. Adjacent decimal ticks can round to the
      // same Number, so include all in-range ticks within the safe domain.
      while (from > -MAX_SAFE_INTEGER && shiftDecimal(from - 1, -decimalPlaces) >= min) {
        from--;
      }
      while (from <= MAX_SAFE_INTEGER && shiftDecimal(from, -decimalPlaces) < min) {
        from++;
      }
      while (to < MAX_SAFE_INTEGER && shiftDecimal(to + 1, -decimalPlaces) <= max) {
        to++;
      }
      while (to >= -MAX_SAFE_INTEGER && shiftDecimal(to, -decimalPlaces) > max) {
        to--;
      }
    }
    if (from > to) {
      throw new RangeError('The interval contains no value at the requested decimal precision');
    }

    // The corrected, non-empty endpoints are already ordered safe integers.
    // Use the validated internal sampler instead of coercing public bounds again.
    var tick = sampleInteger(from, to, random);
    // Decimal parsing canonicalizes -0 to +0; preserve that observable
    // behaviour in the no-parsing fast path, including fractional singletons.
    return decimalPlaces === 0 ? (tick === 0 ? 0 : tick) : shiftDecimal(tick, -decimalPlaces);
  }

  if (min === max) {
    return min;
  }

  var unit = randomUnit(random);
  var span = max - min;
  // Finite opposite-sign bounds can still have an infinite span.
  // Convex interpolation avoids that overflow; clamping handles roundoff.
  var value = span === Infinity ? (1 - unit) * min + unit * max : min + unit * span;
  return Math.min(max, Math.max(min, value));
};
