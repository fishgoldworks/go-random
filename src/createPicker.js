var getItems = require('./utils/getItems.js');
var copyItems = require('./utils/copyItems.js');
var getRatioValues = require('./utils/getRatioValues.js');
var getCumulativeWeights = require('./utils/getCumulativeWeights.js');
var pickWeightedIndex = require('./utils/pickWeightedIndex.js');
var sampleInteger = require('./utils/sampleInteger.js');

/**
 * Creates a reusable function that selects random items from a shallow snapshot of a
 * collection and its weights.
 *
 * Construction consumes finite iterables, snapshots item references and weights, and
 * captures the source without drawing. Later changes to the containers do not affect the
 * picker; mutations to stored objects remain visible. Calling the returned function
 * selects an item using the same collection and weighting rules as `randPick()`.
 *
 * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
 * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
 * at construction; source results are checked only when a draw is needed.
 *
 * @param {*} [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param {Array|Object|null} [ratios] Positional or named weights; omitted or `null` means
 * equal weighting.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {function(): *} A zero-argument picker. Calling it returns a selected item, or
 * `undefined` when nothing is selectable or a hole is selected.
 * @throws {TypeError} At construction for invalid source types, malformed Unicode or
 * invalid weights; later draws reject non-number source results.
 * @throws {RangeError} At construction for invalid array-like lengths, misaligned or extra
 * weights; later draws can reject invalid source values or repeated rejected candidates.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
 * @example
 * const pickColour = createPicker(["red", "blue"]);
 * pickColour();                                                  // => "red" or "blue"
 * createPicker(["red", "blue"], [0, 1])();                       // => "blue"
 * createPicker({red: "R", blue: "B"}, {blue: 1})();              // => "B"
 * createPicker("😀")();                                           // => "😀"
 * createPicker(new Set(["a"]))();                                // => "a"
 * createPicker(new Map([["key", "value"]]))();                   // => ["key", "value"]
 * createPicker(["a", "b"][Symbol.iterator](), [0, 1])();         // => "b"
 * createPicker([])();                                            // => undefined
 * createPicker(["a"], [0])();                                    // => undefined
 * createPicker(["a", "b"], null, function () { return 0; })();   // => "a"
 * createPicker(["a"], [1, 2]);                                   // => throws RangeError
 * createPicker(["a"], null, null);                               // => throws TypeError
 * @since 2.0.0
 * @static
 */
module.exports = function (collection, ratios, random) {
  random = random === undefined ? Math.random : random;
  if (typeof random !== 'function') throw new TypeError('Expected random to be a function');
  var recordKeys = ratios != null && !Array.isArray(ratios) ? Object.keys(collection) : null;
  var items = getItems(collection, recordKeys);
  // Non-array collections were already materialised into a private array.
  if (items === collection) items = copyItems(items);
  var length = items.length;
  if (ratios == null) {
    return function () {
      return length === 0 ? undefined : items[sampleInteger(0, length - 1, random)];
    };
  }
  var cumulativeWeights = getCumulativeWeights(getRatioValues(ratios, length, recordKeys));
  return function () {
    var index = pickWeightedIndex(cumulativeWeights, random);
    return index === -1 ? undefined : items[index];
  };
};
