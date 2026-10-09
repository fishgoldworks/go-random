var randInt = require('./randInt.js');
var expectValidDate = require('./utils/expectValidDate.js');

/**
 * Generates a new random `Date` within inclusive timestamp bounds.
 *
 * One argument sets the bound opposite the Unix epoch; the defaults are the epoch and
 * `Date.now()` at the call. Reversed bounds are swapped. Inputs use `new Date(value)`
 * conversion, including timestamp truncation and string parsing. Prefer timestamps or ISO
 * strings with an explicit time zone. Input `Date` objects remain unchanged; all valid
 * `Date` timestamps are supported.
 *
 * @param {Date|number|string|boolean|null} [min=0] The inclusive lower date/time bound.
 * @param {Date|number|string|boolean|null} [max=Date.now()] The inclusive upper date/time
 * bound.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {Date} A new valid `Date` within the inclusive timestamp interval.
 * @throws {TypeError} For invalid dates or invalid source types/results; errors from date
 * conversion propagate.
 * @throws {RangeError} For invalid draws or repeated rejected integer candidates.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randdatemin-max-random
 * @example
 * randDate();                                              // => between the epoch and now
 * randDate(1000);                                          // => between timestamps 0 and 1000 ms
 * randDate(-1000);                                         // => between timestamps -1000 and 0 ms
 * randDate("2012-01-01T00:00:00.000Z");                    // => epoch through that UTC date
 * randDate(100, 107);                                      // => timestamp 100 through 107 inclusive
 * randDate(107, 100);                                      // => same interval, reversed bounds
 * randDate(new Date(100), new Date(100));                  // => a new Date with timestamp 100
 * randDate(null, null);                                    // => a new Date at the epoch
 * randDate(1.9, 1.9);                                      // => a new Date with timestamp 1
 * randDate(0, 7, function () { return 0.5; }).getTime();   // => 4
 * randDate(new Date(NaN));                                 // => throws TypeError
 * randDate("not a date");                                  // => throws TypeError
 * @since 1.0.0
 * @static
 */
module.exports = function (min, max, random) {
  if (arguments.length === 1) {
    max = min;
    min = 0;
  }

  // Convert validated dates to timestamps once. This avoids mixed
  // Date/number branches and works with foreign-realm Date inputs as well.
  var fromTime = min !== undefined ? expectValidDate(min, 'min').getTime() : 0;
  var toTime = max !== undefined ? expectValidDate(max, 'max').getTime() : Date.now();
  return new Date(randInt(fromTime, toTime, random));
};
