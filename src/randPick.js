var getItems = require('./utils/getItems.js');
var getRatioValues = require('./utils/getRatioValues.js');
var pickIndex = require('./utils/pickIndex.js');

/**
 * Selects a random item from a collection, optionally using weights.
 *
 * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
 * value is read; other supported collections are materialised into arrays. Strings yield
 * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
 * objects retain their identity. The call does not write to the collection or weights.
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
 * @param {function(): number} [random=Math.random] A source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {*} The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
 * @throws {TypeError} For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws {RangeError} For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
 * @example
 * randPick(["red", "blue"]);                                   // => "red" or "blue"
 * randPick(["red", "blue"], [0, 1]);                           // => "blue"
 * randPick({a: "red", b: "blue"}, {b: 1});                     // => "blue"
 * randPick("😀");                                               // => "😀", never half a surrogate pair
 * randPick(new Set(["a"]));                                    // => "a"
 * randPick(new Map([["key", "value"]]));                       // => ["key", "value"]
 * randPick({0: "a", length: 1});                               // => "a"
 * randPick(["a", "b"][Symbol.iterator](), [0, 1]);             // => "b"; iterator consumed once
 * randPick(Object.assign(Object.create(null), {a: "a"}));      // => "a"
 * randPick([]);                                                // => undefined
 * randPick(["a"], [0]);                                        // => undefined
 * randPick(null);                                              // => undefined
 * randPick(["a", "b"], undefined, function () { return 0; });  // => "a"
 * randPick(["a"], {a: 1});                                     // => throws TypeError
 * @since 1.0.0
 * @static
 */
module.exports = function (collection, ratios, random) {
  var recordKeys = ratios != null && !Array.isArray(ratios) ? Object.keys(collection) : null;
  var items = getItems(collection, recordKeys);
  var weights = ratios == null ? null : getRatioValues(ratios, items.length, recordKeys);
  var index = pickIndex(items.length, weights, random);
  return index === -1 ? undefined : items[index];
};
