var getItems = require('./utils/getItems.js');
var copyItems = require('./utils/copyItems.js');
var sampleInteger = require('./utils/sampleInteger.js');

/**
 * Selects entries from `count` distinct collection positions without replacement.
 *
 * The entries are returned in random order. Equal values at different positions can both
 * appear. The call does not write to the input; object identities are preserved and sparse
 * slots produce `undefined` entries. For a positive count, finite iterables are consumed
 * and the collection is materialised.
 *
 * `count` must be a non-negative safe integer no greater than the item count; it is not
 * coerced. Zero returns `[]` without inspecting the collection or source. Expected time is
 * O(n + count), with O(n) working storage plus O(count) output storage; a small sample
 * still requires the initial snapshot.
 *
 * @param {*} collection An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param {number} count The required number of positions, from zero to the item count.
 * @param {function(): number} [random=Math.random] A source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {Array} A new dense array of exactly `count` selected entries.
 * @throws {TypeError} For a non-number count, malformed collection access/Unicode or
 * invalid source types/results.
 * @throws {RangeError} For a non-finite, fractional, negative or excessive count, invalid
 * array-like lengths, invalid draws or repeated rejections.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randsamplecollection-count-random
 * @example
 * randSample(["a", "b", "c"], 2);                        // => an array of two entries selected from distinct positions
 * randSample(["a", "b"], 1, function () { return 0; });  // => ["a"]
 * randSample(["a", "a"], 2);                             // => ["a", "a"]
 * randSample("😀", 1);                                    // => ["😀"]
 * randSample(new Set(["a"]), 1);                         // => ["a"]
 * randSample({a: "A"}, 1);                               // => ["A"]
 * randSample(["a"][Symbol.iterator](), 1);               // => ["a"]
 * randSample(null, 0);                                   // => []
 * randSample([], 1);                                     // => throws RangeError
 * randSample(["a"], 0.5);                                // => throws RangeError
 * randSample(["a"], "1");                                // => throws TypeError
 * @since 2.0.0
 * @static
 */
module.exports = function (collection, count, random) {
  if (typeof count !== 'number') throw new TypeError('Expected count to be a number');
  if (!(count >= 0 && Number.isSafeInteger(count))) {
    throw new RangeError('Expected count to be a non-negative safe integer');
  }
  if (count === 0) return [];
  var items = getItems(collection);
  var length = items.length;
  if (count > length) throw new RangeError('Count must not exceed the number of collection items');
  if (items === collection) items = copyItems(items);
  var result = new Array(count);
  for (var i = 0; i < count; i++) {
    var remaining = length - i;
    var index = sampleInteger(0, remaining - 1, random);
    result[i] = items[index];
    items[index] = items[remaining - 1];
  }
  return result;
};
