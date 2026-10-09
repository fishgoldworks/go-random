var randomUnit = require('./randomUnit.js');

/**
 * Searches an immutable cumulative-weight snapshot in O(log n), without
 * allocating or rereading user weights. Empty/zero totals select no index.
 */
module.exports = function (cumulativeWeights, random) {
  var length = cumulativeWeights.length;
  var total = length === 0 ? 0 : cumulativeWeights[length - 1];
  if (total === 0) return -1;

  var point = randomUnit(random) * total;
  var from = 0;
  var to = length - 1;
  // If multiplication rounds to the total, use the first bucket reaching
  // that total. This prevents selecting an excluded zero-weight suffix.
  var roundedToTotal = point >= total;
  while (from < to) {
    // Array indices keep this difference below 2^32; unsigned shift halves it
    // exactly without signed-index overflow. No source or weight reads change.
    var middle = from + ((to - from) >>> 1);
    if (roundedToTotal ? cumulativeWeights[middle] < total : cumulativeWeights[middle] <= point) {
      from = middle + 1;
    } else {
      to = middle;
    }
  }
  return from;
};
