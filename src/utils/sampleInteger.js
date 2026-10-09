var randomUnit = require('./randomUnit.js');

var MAX_SAFE_INTEGER = 9007199254740991;
var LOW_BASE = 67108864; // 2^26
var WIDE_BASE = 134217728; // 2^27
var UINT32_SIZE = 4294967296;
var MAX_ATTEMPTS = 128;

/**
 * Samples already validated, ordered safe-integer bounds without re-coercion.
 * A 32-bit leading-zero count computes the bucket width in constant time.
 * Large values combine separate draws rather than assuming a float source has
 * 53 useful bits. Rejection avoids range-mapping bias under independent uniform
 * source-bucket assumptions; it cannot improve a source's entropy or security.
 *
 * @param {number} min Inclusive safe-integer minimum.
 * @param {number} max Inclusive safe-integer maximum.
 * @param {function(): number} [random] Random source.
 * @returns {number} A safe integer within the supplied bounds.
 * @example
 * sampleInteger(0, 7, function () { return 0.5; }); // => 4
 * sampleInteger(3, 3);                              // => 3, without drawing
 */
module.exports = function (min, max, random) {
  if (min === max) return min;

  var span = max - min;
  var candidate;
  var attempt;
  if (span <= MAX_SAFE_INTEGER) {
    var count = span + 1; // 2^53 is itself exactly representable.
    var bits =
      count <= UINT32_SIZE ? 32 - Math.clz32(count - 1) : 64 - Math.clz32(Math.floor((count - 1) / UINT32_SIZE));
    // A shift is exact and cheaper for small buckets, but JavaScript shifts
    // are signed 32-bit operations: 31+ bits must keep numeric exponentiation.
    var bucketSize = bits <= 30 ? 1 << bits : Math.pow(2, bits);
    var highSize = bucketSize / LOW_BASE;
    for (attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      candidate =
        bits <= 26
          ? Math.floor(randomUnit(random) * bucketSize)
          : Math.floor(randomUnit(random) * highSize) * LOW_BASE + Math.floor(randomUnit(random) * LOW_BASE);
      if (candidate < count) return min + candidate;
    }
  } else {
    // Signed ranges wider than 2^53 cannot use exact unsigned offsets.
    // Sample sign and magnitude, rejecting the unsafe value -2^53.
    for (attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      var high = Math.floor(randomUnit(random) * WIDE_BASE);
      var low = Math.floor(randomUnit(random) * WIDE_BASE);
      candidate = high < LOW_BASE ? high * WIDE_BASE + low : -((high - LOW_BASE) * WIDE_BASE + low) - 1;
      if (candidate >= min && candidate <= max) return candidate;
    }
  }
  throw new RangeError('Random source failed to produce an acceptable integer after ' + MAX_ATTEMPTS + ' attempts');
};
