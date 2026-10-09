/**
 * Copies indexed entries into a dense array without consulting an overridden
 * iterator or species constructor. The caller already resolved the collection.
 */
module.exports = function (items) {
  var length = items.length;
  var copy = new Array(length);
  for (var i = 0; i < length; i++) copy[i] = items[i];
  return copy;
};
