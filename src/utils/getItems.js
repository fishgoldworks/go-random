var isPlainObject = require('./isPlainObject.js');
var toCodePoints = require('./toCodePoints.js');

var stringValueOf = String.prototype.valueOf;

var MAX_ARRAY_LENGTH = 4294967295;

/**
 * Returns a collection's items as an array without mutating the collection.
 * Existing arrays are returned directly; all other supported inputs are
 * materialised once. Callers must treat the returned array as read-only.
 * Genuine boxed strings use their intrinsic text, including across realms;
 * primitive and boxed strings share Unicode validation. String wrappers are
 * text collections, so custom conversion/iterator/tag overrides are ignored.
 *
 * Optional recordKeys is an Object.keys snapshot for named-weight alignment.
 * It requires an ordinary, non-iterable, non-array-like record. Keeping this
 * snapshot separate avoids returning a wrapper object on every selection.
 *
 * @param {*} collection An array, string, finite iterable, array-like or record.
 * @param {string[]} [recordKeys] Already captured own enumerable record keys.
 * @returns {Array} The items; unsupported inputs produce an empty array.
 * @example
 * getItems(["a", "b"]);                // => the original array (no copy)
 * getItems("😀a");                     // => ["😀", "a"]
 * getItems(new Set(["a", "b"]));       // => ["a", "b"]
 * getItems(new Map([["a", 1]]));       // => [["a", 1]]
 * getItems({0: "a", length: 1});       // => ["a"]
 * getItems({first: "a", second: "b"}); // => ["a", "b"]
 * getItems(null);                      // => []
 */
module.exports = function (collection, recordKeys) {
  var namedWeights = recordKeys != null;
  if (Array.isArray(collection)) {
    if (namedWeights) throw new TypeError('Named weights require an ordinary record collection');
    return collection;
  }
  if (typeof collection === 'string') {
    if (namedWeights) throw new TypeError('Named weights require an ordinary record collection');
    return toCodePoints(collection);
  }
  if (collection == null || (typeof collection !== 'object' && typeof collection !== 'function')) {
    if (namedWeights) throw new TypeError('Named weights require an ordinary record collection');
    return [];
  }

  // A native brand check cannot execute user conversion methods or be fooled
  // by Symbol.toStringTag. Keep arrays/primitives above this object-only path.
  // Do not put Unicode validation in the catch: malformed real strings must
  // throw, while a failed brand check simply means a different collection type.
  var stringValue;
  // Boxed strings always own a non-configurable, read-only numeric length
  // (ECMAScript StringCreate). Inspecting its descriptor invokes no getter.
  // This is only a prefilter: native valueOf still confirms the brand. It
  // avoids throwing on ordinary records, Sets, Maps and most other objects.
  var stringLength = typeof collection === 'object' ? Object.getOwnPropertyDescriptor(collection, 'length') : undefined;
  if (
    stringLength &&
    stringLength.configurable === false &&
    stringLength.writable === false &&
    typeof stringLength.value === 'number'
  ) {
    try {
      stringValue = stringValueOf.call(collection);
    } catch (ignored) {
      // This object has no native string value; continue normal dispatch.
    }
    if (stringValue !== undefined) {
      if (namedWeights) throw new TypeError('Named weights require an ordinary record collection');
      return toCodePoints(stringValue);
    }
  }

  // Capture the optional key before a user getter can change its global.
  // Resolve accessor-backed iterator methods once and preserve their receiver.
  var iteratorKey = typeof Symbol !== 'undefined' && Symbol !== null ? Symbol.iterator : undefined;
  var iteratorMethod = iteratorKey ? collection[iteratorKey] : undefined;
  if (typeof iteratorMethod === 'function') {
    if (namedWeights) throw new TypeError('Named weights cannot describe an iterable collection');
    var iterable = {};
    iterable[iteratorKey] = function () {
      // Invoke the function itself, not its possibly shadowed .call property.
      return Function.prototype.call.call(iteratorMethod, collection);
    };
    return Array.from(iterable);
  }

  // Do not treat a function's arity as an array-like length. Cache an actual
  // length getter so validation and materialisation cannot observe two values.
  var length = typeof collection !== 'function' ? collection.length : undefined;
  var items;
  var i;
  if (typeof length === 'number') {
    if (namedWeights) throw new TypeError('Named weights cannot describe an array-like collection');
    if (!(length >= 0 && length <= MAX_ARRAY_LENGTH && Math.floor(length) === length)) {
      throw new RangeError('Expected an integer collection length from 0 to ' + MAX_ARRAY_LENGTH);
    }
    items = new Array(length);
    for (i = 0; i < length; i++) items[i] = collection[i];
    return items;
  }
  if (isPlainObject(collection)) {
    var keys = recordKeys || Object.keys(collection);
    items = new Array(keys.length);
    for (i = 0; i < keys.length; i++) {
      items[i] = keys[i] === 'length' ? length : collection[keys[i]];
    }
    return items;
  }
  if (namedWeights) throw new TypeError('Named weights require an ordinary record collection');
  return [];
};
