/**
 * Snapshots and scales weights, returning their cumulative totals.
 * Two linear passes and one allocation avoid argument expansion, overflowing
 * sums and repeated getter reads. The final element is the total weight.
 *
 * Only positive numbers (including genuine boxed Numbers) participate.
 * Positive infinities take precedence; arbitrary objects are not coerced.
 * Floating-point arithmetic can still lose extremely small relative weights.
 *
 * @param {Array} ratios Aligned, read-only weights.
 * @returns {number[]} Non-decreasing cumulative weights.
 * @example
 * getCumulativeWeights([1, 2, 1]);     // => [0.5, 1.5, 2]
 * getCumulativeWeights([0, -1]);       // => [0, 0]
 * getCumulativeWeights([1, Infinity]); // => [0, 1]
 */
module.exports = function (ratios) {
  var length = ratios.length;
  var cumulativeWeights = new Array(length);
  var max = 0;
  var i;
  for (i = 0; i < length; i++) {
    var weight = ratios[i];
    if (weight !== null && typeof weight === 'object') {
      try {
        weight = Number.prototype.valueOf.call(weight);
      } catch (ignored) {
        weight = 0;
      }
    }
    weight = typeof weight === 'number' && weight > 0 ? weight : 0;
    cumulativeWeights[i] = weight;
    if (weight > max) max = weight;
  }
  if (max === 0) return cumulativeWeights;

  var total = 0;
  for (i = 0; i < length; i++) {
    weight = max === Infinity ? (cumulativeWeights[i] === Infinity ? 1 : 0) : cumulativeWeights[i] / max;
    total += weight;
    cumulativeWeights[i] = total;
  }
  return cumulativeWeights;
};
