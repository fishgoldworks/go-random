'use strict';
var sampleInteger = require('./utils/sampleInteger.js');

/**
 * Shuffles a writable array in place and returns the same array.
 *
 * A source, getter, proxy or write failure may leave the array partly shuffled; changes
 * are not rolled back. Use `randShuffle()` for a new array instead. Typed arrays and
 * frozen arrays are not accepted.
 *
 * Fisher–Yates shuffling takes expected O(n) time and O(1) extra storage. The array
 * iterator is not used. Sparse slots act as `undefined`; swaps may materialise holes.
 *
 * @param {Array} items A writable, non-frozen array.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {Array} The supplied array reference after shuffling.
 * @throws {TypeError} For non-arrays, frozen arrays, failed writes or invalid source
 * types/results.
 * @throws {RangeError} For invalid draws or repeated rejected candidates.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randshuffleinplaceitems-random
 * @example
 * randShuffleInPlace(["a", "b", "c"]);                         // => the same array, shuffled
 * randShuffleInPlace(["a", "b"], function () { return 0; });   // => ["b", "a"]
 * randShuffleInPlace([]);                                      // => []
 * randShuffleInPlace(["a"]);                                   // => ["a"]
 * randShuffleInPlace("abc");                                   // => throws TypeError
 * randShuffleInPlace(Object.freeze([1, 2]));                   // => throws TypeError
 * @since 2.0.0
 * @static
 */
module.exports = function (items, random) {
  if (!Array.isArray(items)) throw new TypeError('Expected a mutable array');
  if (Object.isFrozen(items)) throw new TypeError('Expected a mutable array, not a frozen array');
  for (var i = items.length - 1; i > 0; i--) {
    var index = sampleInteger(0, i, random);
    if (index !== i) {
      var value = items[i];
      items[i] = items[index];
      items[index] = value;
    }
  }
  return items;
};
