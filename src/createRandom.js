var randBool = require('./randBool.js');
var randInt = require('./randInt.js');
var randFloat = require('./randFloat.js');
var randDate = require('./randDate.js');
var randStr = require('./randStr.js');
var randIndex = require('./randIndex.js');
var randPick = require('./randPick.js');
var randChance = require('./randChance.js');
var randShuffle = require('./randShuffle.js');
var randShuffleInPlace = require('./randShuffleInPlace.js');
var randSample = require('./randSample.js');
var createPicker = require('./createPicker.js');

/**
 * Creates an object whose sampling methods share a captured random source.
 *
 * Creation captures the supplied callback, or the current `Math.random`, without drawing
 * or changing global settings. Methods retain their usual overloads, omit the final source
 * argument and can be detached. `createPicker()` captures the same source; concise aliases
 * reference the corresponding bound methods.
 *
 * No seeded generator is created. Supplying the same stateful callback to two objects
 * shares its state; separate streams need separate callbacks. Exact sequences and draw
 * counts are not guaranteed across upgrades.
 *
 * @param {function(): number} [random=Math.random] A non-cryptographic source returning a
 * primitive finite number in `[0, 1)`.
 * @returns {Object} An object containing sampling methods, their aliases and
 * `createPicker()`, all using the captured source.
 * @throws {TypeError} At construction if the source is not a function. Source results and
 * other arguments are validated when the sampling methods need them.
 * @see https://github.com/koyote130708/go-random/blob/HEAD/docs/API.md#createrandomrandom
 * @example
 * const defaults = createRandom();
 * defaults.int(1, 6);                  // => an integer from 1 through 6
 * createRandom(() => 0.75).int(0, 7);  // => 6
 *
 * const source = () => 0;
 * const rand = createRandom(source);
 * rand.int(8);                         // => 0
 * rand.bool();                         // => false
 * rand.float(0, 1);                    // => 0
 * rand.date(100, 107).getTime();       // => 100
 * rand.chance(0.2);                    // => true
 * rand.string(3, "ab");                // => "aaa"
 * rand.index(["a", "b"]);              // => 0
 * rand.pick(["a", "b"]);               // => "a"
 * rand.shuffle(["a", "b"]);            // => ["b", "a"]
 * rand.shuffleInPlace(["a", "b"]);     // => ["b", "a"]
 * rand.sample(["a", "b"], 1);          // => ["a"]
 * rand.createPicker(["a", "b"])();     // => "a"
 * rand.int === rand.randInt;           // => true
 *
 * const { int } = rand;
 * int(1, 6);                           // => 1
 * createRandom(null);                  // => throws TypeError
 * @since 2.0.0
 * @static
 */
module.exports = function (random) {
  random = random === undefined ? Math.random : random;
  if (typeof random !== 'function') throw new TypeError('Expected random to be a function');
  var api = {
    randBool: function () {
      return randBool(random);
    },
    randInt: function (min, max) {
      return arguments.length === 1 ? randInt(0, min, random) : randInt(min, max, random);
    },
    randFloat: function (min, max, decimalPlaces) {
      return arguments.length === 1 ? randFloat(0, min, undefined, random) : randFloat(min, max, decimalPlaces, random);
    },
    randDate: function (min, max) {
      return arguments.length === 1 ? randDate(0, min, random) : randDate(min, max, random);
    },
    randStr: function (length, chars) {
      return randStr(length, chars, random);
    },
    randIndex: function (collection, ratios) {
      return randIndex(collection, ratios, random);
    },
    randPick: function (collection, ratios) {
      return randPick(collection, ratios, random);
    },
    randChance: function (probability) {
      return randChance(probability, random);
    },
    randShuffle: function (collection) {
      return randShuffle(collection, random);
    },
    randShuffleInPlace: function (items) {
      return randShuffleInPlace(items, random);
    },
    randSample: function (collection, count) {
      return randSample(collection, count, random);
    },
    createPicker: function (collection, ratios) {
      return createPicker(collection, ratios, random);
    }
  };
  api.int = api.randInt;
  api.float = api.randFloat;
  api.bool = api.randBool;
  api.string = api.randStr;
  api.date = api.randDate;
  api.index = api.randIndex;
  api.pick = api.randPick;
  api.chance = api.randChance;
  api.shuffle = api.randShuffle;
  api.shuffleInPlace = api.randShuffleInPlace;
  api.sample = api.randSample;
  return api;
};
