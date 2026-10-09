/**
 * Recognise ordinary and null-prototype records across realms without
 * trusting a writable .constructor property or using realm-local instanceof.
 * This is a collection-classification rule, not a security boundary.
 * @example
 * isPlainObject({a: 1});              // => true
 * isPlainObject(Object.create(null)); // => true
 * isPlainObject([]);                  // => false
 */
module.exports = function (value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  var prototype = Object.getPrototypeOf(value);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
};
