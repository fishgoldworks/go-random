var sampleInteger = require('./sampleInteger.js');
var pickWeightedIndex = require('./pickWeightedIndex.js');
var getCumulativeWeights = require('./getCumulativeWeights.js');

/**
 * Selects an ordinal from an already validated item count and aligned weights.
 * The unweighted path does not allocate or revalidate public numeric bounds.
 * Weighted calls take O(n) to snapshot weights, then O(log n) to locate a bucket.
 *
 * @param {number} length The item count.
 * @param {Array|null} ratios Aligned weights, or null for equal probability.
 * @param {function(): number} [random] Random source.
 * @returns {number} A valid index, or -1 when no item is selectable.
 * @example
 * pickIndex(2, null, function () { return 0; });   // => 0
 * pickIndex(2, [0, 1], function () { return 0; }); // => 1
 * pickIndex(0, null);                              // => -1
 */
module.exports = function (length, ratios, random) {
  if (length === 0) return -1;
  if (ratios == null) return sampleInteger(0, length - 1, random);

  return pickWeightedIndex(getCumulativeWeights(ratios), random);
};
