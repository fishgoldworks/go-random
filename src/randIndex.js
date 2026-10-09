var getItems = require('./utils/getItems.js');
var getRatioValues = require('./utils/getRatioValues.js');
var pickIndex = require('./utils/pickIndex.js');

/**
 * Selects a random zero-based position in a collection, optionally using weights.
 *
 * Finite iterables are consumed. Arrays use indexed positions, including holes, without
 * reading their values; strings use Unicode code points. Records use `Object.keys()`
 * order, so the result is a position, not a property name. Maps yield entry pairs. Other
 * supported inputs are materialised into arrays.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param {*} [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param {Array|Object|null} [ratios] Positional or named weights; omitted or `null` means
 * equal weighting.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {number} The selected zero-based position, or `-1` when nothing is selectable.
 * @throws {TypeError} For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws {RangeError} For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
 * @example
 * randIndex(["a", "b", "c"]);                              // => 0, 1 or 2
 * randIndex(["a", "b"], [0, 1]);                           // => 1
 * randIndex({a: "x", b: "y"}, {b: 1});                     // => 1, not "b"
 * randIndex("😀a");                                         // => 0 or 1 (code-point ordinal)
 * randIndex(new Set(["a", "b"]));                          // => 0 or 1
 * randIndex(new Map([["a", 1], ["b", 2]]));                // => 0 or 1
 * randIndex({0: "a", 1: "b", length: 2});                  // => 0 or 1
 * randIndex(["a", "b"][Symbol.iterator](), [0, 1]);        // => 1; iterator consumed once
 * randIndex([], undefined);                                // => -1
 * randIndex(["a"], [0]);                                   // => -1
 * randIndex(null);                                         // => -1
 * randIndex(["a", "b"], null, function () { return 0; });  // => 0
 * randIndex(["a"], [1, 2]);                                // => throws RangeError
 * @since 1.0.0
 * @static
 */
module.exports = function (collection, ratios, random) {
  var recordKeys = ratios != null && !Array.isArray(ratios) ? Object.keys(collection) : null;
  var items = getItems(collection, recordKeys);
  var weights = ratios == null ? null : getRatioValues(ratios, items.length, recordKeys);
  return pickIndex(items.length, weights, random);
};
