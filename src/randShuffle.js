var getItems = require('./utils/getItems.js');
var copyItems = require('./utils/copyItems.js');
var randShuffleInPlace = require('./randShuffleInPlace.js');

/**
 * Creates a new array containing a collection's entries in random order.
 *
 * Finite iterables are consumed. The call does not write to the input collection, and item
 * objects retain their identities. Each input position appears once, including duplicates;
 * indexed reads include inherited values; missing positions become `undefined` entries. Strings use Unicode code points and a `Map` yields
 * entry pairs. Unsupported inputs produce `[]`.
 *
 * Fisher–Yates shuffling takes expected O(n) time and O(n) output storage. Use
 * `randShuffleInPlace()` only when changing a writable array is intended.
 *
 * @param {*} [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param {function(): number} [random=Math.random] A source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {Array} A new dense array of shuffled entries, including for empty and
 * singleton inputs.
 * @throws {TypeError} For malformed collection access, malformed Unicode or invalid source
 * types/results.
 * @throws {RangeError} For invalid array-like lengths, invalid draws or repeated rejected
 * candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshufflecollection-random
 * @example
 * randShuffle(["a", "b", "c"]);                        // => a permutation of the three entries
 * randShuffle(["a", "b"], function () { return 0; });  // => ["b", "a"]
 * randShuffle(Object.freeze(["a"]));                   // => ["a"]
 * randShuffle("😀");                                    // => ["😀"]
 * randShuffle(new Set(["a"]));                         // => ["a"]
 * randShuffle(new Map([["key", "value"]]));            // => [["key", "value"]]
 * randShuffle({first: "a"});                           // => ["a"]
 * randShuffle(["a"][Symbol.iterator]());               // => ["a"]
 * randShuffle(null);                                   // => []
 * randShuffle([]);                                     // => []
 * @since 2.0.0
 * @static
 */
module.exports = function (collection, random) {
  var items = getItems(collection);
  if (items === collection) items = copyItems(items);
  return randShuffleInPlace(items, random);
};
