/**
 * Split well-formed UTF-16 into complete Unicode code points, rejecting
 * lone surrogates. This avoids producing half of an emoji from valid input.
 * Code points are NOT grapheme clusters (e.g. combining marks/ZWJ sequences).
 * @example
 * toCodePoints("😀a"); // => ["😀", "a"]
 */
module.exports = function (value) {
  var points = [];
  for (var i = 0; i < value.length; i++) {
    var code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      var next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        throw new TypeError('Expected well-formed Unicode text; found an unpaired high surrogate');
      }
      points.push(value.slice(i, i + 2));
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new TypeError('Expected well-formed Unicode text; found an unpaired low surrogate');
    } else {
      points.push(value.charAt(i));
    }
  }
  return points;
};
