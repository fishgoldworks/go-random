var sampleInteger = require('./utils/sampleInteger.js');
var expectValidNumber = require('./utils/expectValidNumber.js');
var toCodePoints = require('./utils/toCodePoints.js');

var DEFAULT_STRING_LENGTH = 8;
var DEFAULT_STRING_CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
var MAX_STRING_LENGTH = 1000000;
// Immutable module-private data, not an unbounded cache of caller alphabets.
var DEFAULT_TOKENS = DEFAULT_STRING_CHARS.split('');

/**
 * Generates a random string from characters or tokens, with length measured in Unicode
 * code points.
 *
 * The default is eight ASCII letters or digits. A string alphabet supplies individual code
 * points; an array supplies equally weighted string tokens, excluding empty tokens. The
 * final token is truncated at a code-point boundary. Length does not count UTF-16 code
 * units or grapheme clusters, such as a joined emoji.
 *
 * Zero length bypasses alphabet validation. A `null` or empty alphabet returns `""`; a
 * single usable token needs no random draw. Duplicates retain their weight. This function
 * is not suitable for security tokens.
 *
 * @param {*} [length=8] A numerically coercible integer from `0` to `1,000,000`.
 * @param {string|Array<string>|null} [chars=DEFAULT_STRING_CHARS] The alphabet or string
 * tokens.
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {string} The generated string, or `""` for zero length or no usable alphabet.
 * @throws {TypeError} For invalid numeric conversion, unsupported alphabets, non-string
 * tokens, malformed Unicode or invalid source types/results.
 * @throws {RangeError} For non-finite, negative, fractional or excessive lengths, invalid
 * draws or repeated rejected draws.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#randstrlength-chars-random
 * @example
 * randStr();                                       // => 8 ASCII letters/digits
 * randStr(12);                                     // => 12 ASCII letters/digits
 * randStr(5, "0123456789");                        // => 5 digits
 * randStr("3", "a");                               // => "aaa" (numeric length coercion)
 * randStr(3, "😀");                                 // => "😀😀😀"; JS .length is 6
 * randStr(4, ["abc"]);                             // => "abca"
 * randStr(3, ["😀a"]);                              // => "😀a😀"
 * randStr(3, ["", "a"]);                           // => "aaa"
 * randStr(3, null);                                // => ""
 * randStr(3, [""]);                                // => ""
 * randStr(0, [42]);                                // => "", alphabet not inspected
 * randStr(3, "ab", function () { return 0.75; });  // => "bbb"
 * randStr(1.5);                                    // => throws RangeError
 * randStr(3, [42]);                                // => throws TypeError
 * randStr(MAX_STRING_LENGTH + 1);                  // => throws RangeError
 * @since 1.0.0
 * @static
 */
var randStr = function (length, chars, random) {
  length = length !== undefined ? expectValidNumber(length, 'length') : DEFAULT_STRING_LENGTH;
  chars = chars !== undefined ? chars : DEFAULT_STRING_CHARS;
  if (length < 0 || length > MAX_STRING_LENGTH || Math.floor(length) !== length) {
    throw new RangeError('Expected length to be an integer from 0 to ' + MAX_STRING_LENGTH);
  }
  if (length === 0 || chars == null) return '';

  var tokens;
  var tokenPoints = null;
  var i;
  if (typeof chars === 'string') {
    tokens = chars === DEFAULT_STRING_CHARS ? DEFAULT_TOKENS : toCodePoints(chars);
  } else if (Array.isArray(chars)) {
    tokens = [];
    tokenPoints = [];
    var tokenCount = chars.length;
    for (i = 0; i < tokenCount; i++) {
      var entry = chars[i];
      if (typeof entry !== 'string') throw new TypeError('Expected every alphabet entry to be a string');
      var points = toCodePoints(entry);
      if (points.length > 0) {
        tokens.push(entry);
        tokenPoints.push(points);
      }
    }
  } else {
    throw new TypeError('Expected chars to be a string, a string array or null');
  }
  var count = tokens.length;
  if (count === 0) return '';
  if (count === 1) {
    if (tokenPoints === null) return tokens[0].repeat(length);
    var size = tokenPoints[0].length;
    return tokens[0].repeat(Math.floor(length / size)) + tokenPoints[0].slice(0, length % size).join('');
  }

  var result;
  if (tokenPoints === null) {
    // One point per token: preallocate once, with no per-character arrays,
    // slice/join work, alphabet parsing or public-bound validation.
    result = new Array(length);
    for (i = 0; i < length; i++) result[i] = tokens[sampleInteger(0, count - 1, random)];
  } else {
    result = [];
    var remaining = length;
    while (remaining > 0) {
      var index = sampleInteger(0, count - 1, random);
      var selectedLength = tokenPoints[index].length;
      if (selectedLength <= remaining) {
        result.push(tokens[index]);
        remaining -= selectedLength;
      } else {
        result.push(tokenPoints[index].slice(0, remaining).join(''));
        remaining = 0;
      }
    }
  }
  return result.join('');
};

// These are informational values, not mutable configuration.
/**
 * The default string length: `8` Unicode code points.
 * Changing this property does not change the library's defaults or limits.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#default_string_length
 */
randStr.DEFAULT_STRING_LENGTH = DEFAULT_STRING_LENGTH;
/**
 * The default string alphabet: the 62 ASCII digits and lowercase and uppercase letters.
 * Changing this property does not change the library's defaults or limits.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#default_string_chars
 */
randStr.DEFAULT_STRING_CHARS = DEFAULT_STRING_CHARS;
/**
 * The maximum generated string length: `1,000,000` Unicode code points.
 * Changing this property does not change the library's defaults or limits.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#max_string_length
 */
randStr.MAX_STRING_LENGTH = MAX_STRING_LENGTH;
module.exports = randStr;
