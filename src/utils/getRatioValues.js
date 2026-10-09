var isPlainObject = require('./isPlainObject.js');
var hasOwn = Object.prototype.hasOwnProperty;

/**
 * Aligns weights to existing item positions without re-reading a collection.
 * Array weights are read-only views; named weights use the same key snapshot
 * as getItems. Missing own keys mean zero; extra enumerable names throw.
 *
 * @param {Array|Object} ratios Positional or named weights.
 * @param {number} itemCount Number of actual collection items.
 * @param {string[]|null} recordKeys The record's ordered key snapshot, if any.
 * @returns {Array} Weights in item order.
 * @example
 * getRatioValues([1, 2], 2, null);       // => the original weight array
 * getRatioValues({b: 2}, 2, ["a", "b"]); // => [0, 2]
 */
module.exports = function (ratios, itemCount, recordKeys) {
  if (Array.isArray(ratios)) {
    if (ratios.length !== itemCount) {
      throw new RangeError('Expected one array weight per collection item');
    }
    return ratios;
  }
  if (!isPlainObject(ratios)) {
    throw new TypeError('Expected ratios to be an array or an ordinary record');
  }

  var allowed = Object.create(null);
  var values = new Array(recordKeys.length);
  var i;
  for (i = 0; i < recordKeys.length; i++) {
    var key = recordKeys[i];
    allowed[key] = true;
    values[i] = hasOwn.call(ratios, key) ? ratios[key] : 0;
  }
  var ratioKeys = Object.keys(ratios);
  for (i = 0; i < ratioKeys.length; i++) {
    if (!hasOwn.call(allowed, ratioKeys[i])) {
      throw new RangeError('Weight has no corresponding collection key: ' + ratioKeys[i]);
    }
  }
  return values;
};
