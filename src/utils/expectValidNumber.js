/**
 * Coerces a number once and rejects NaN/non-finite values. Domain-specific
 * integer, precision and size constraints are validated by the caller.
 * @example
 * expectValidNumber("2", "min");  // => 2
 * expectValidNumber(null, "min"); // => 0
 */
module.exports = function (value, name) {
  var num = typeof value === 'number' ? value : Number(value);
  name = name || 'value';

  if (num !== num) {
    throw new TypeError('Expected ' + name + ' to be a valid number');
  }

  // Preserve numeric coercion, but reject infinities rather than
  // silently turning impossible bounds/lengths into enormous finite values.
  // Integer, precision and allocation constraints belong to their callers.
  if (num === Infinity || num === -Infinity) {
    throw new RangeError('Expected ' + name + ' to be finite');
  }
  return num;
};
