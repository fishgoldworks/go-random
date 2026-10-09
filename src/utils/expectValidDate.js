/**
 * Converts a date-compatible value once and rejects an invalid timestamp.
 * Diagnostics do not coerce the rejected input again or mask its original error.
 * @example
 * expectValidDate(0, "min"); // => a new Date at the epoch
 */
module.exports = function (value, name) {
  var date = new Date(value);
  var time = date.getTime();

  if (time !== time) {
    throw new TypeError('Expected ' + name + ' to be a valid date');
  }
  return date;
};
