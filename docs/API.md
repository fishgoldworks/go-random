# Go Random API

[← Back to README](../README.md)

Full API documentation for [go-random 2.0.1](../CHANGELOG.md).

[Runtime support](../README.md#runtime-support)

All 13 public functions, 11 namespace aliases and 3 constants are listed below. Examples assume the named functions and constants have been imported from `go-random` unless an import is shown. `// =>` comments show possible results; random calls do not promise an identical result each time. Equal-weight and probability examples assume a suitable uniform source.

## Contents

- [API summary](#api-summary)
- [Random generation](#random-generation-1)
- [Collection selection](#collection-selection-1)
- [Shuffling and sampling](#shuffling-and-sampling-1)
- [Source-bound sampling](#source-bound-sampling)
- [Constants](#constants)
- [Behaviour](#behaviour)
  - [Namespace aliases](#namespace-aliases)
  - [Collections and weights](#collections-and-weights)
  - [Random sources](#random-sources)
- [TypeScript](#typescript)
  - [Input and result types](#input-and-result-types)
- [Collection capabilities](#collection-capabilities)

## API summary

[Random generation](#random-generation) · [Collection selection](#collection-selection) · [Shuffling and sampling](#shuffling-and-sampling) · [Reusable picker](#reusable-picker) · [Random generator methods](#random-generator-methods) · [String constants](#string-constants)

<!-- prettier-ignore-start -->

### Random generation

| API | Description | Returns |
| --- | --- | --- |
| [`randBool(random?)`](#randboolrandom) | Generates a random boolean value. | **`boolean`**<br><br>`true` for a source draw of at least `0.5`; otherwise `false`. |
| [`randChance(probability, random?)`](#randchanceprobability-random) | Generates a random boolean with the supplied probability of `true`. | **`boolean`**<br><br>`true` for probability `1` or a source draw below the probability; otherwise `false`. |
| [`randInt(max?)`](#randintmin-max-random) | Generates a random safe integer within inclusive bounds. With one argument, the interval runs between zero and `max`. | **`number`**<br><br>A randomly selected safe integer between zero and `max`, inclusive. |
| [`randInt(min?, max?, random?)`](#randintmin-max-random) | Generates a random safe integer within inclusive bounds. | **`number`**<br><br>A randomly selected safe integer within the inclusive bounds. |
| [`randFloat(max?)`](#randfloatmin-max-decimalplaces-random) | Generates a finite random number within inclusive bounds, optionally at a decimal precision. With one argument, the interval runs between zero and `max`. | **`number`**<br><br>A randomly selected finite number between zero and `max`, inclusive. |
| [`randFloat(min?, max?, decimalPlaces?, random?)`](#randfloatmin-max-decimalplaces-random) | Generates a finite random number within inclusive bounds, optionally at a decimal precision. | **`number`**<br><br>A randomly selected finite number within the bounds, on a permitted decimal step when precision is supplied. |
| [`randStr(length?, chars?, random?)`](#randstrlength-chars-random) | Generates a random string from characters or tokens, with length measured in Unicode code points. | **`string`**<br><br>The generated string, or `""` for zero length or no usable alphabet. |
| [`randDate(max?)`](#randdatemin-max-random) | Generates a new random `Date` within inclusive timestamp bounds. With one argument, the interval runs between the Unix epoch and `max`. | **`Date`**<br><br>A new valid `Date` between the Unix epoch and `max`, inclusive. |
| [`randDate(min?, max?, random?)`](#randdatemin-max-random) | Generates a new random `Date` within inclusive timestamp bounds. | **`Date`**<br><br>A new valid `Date` within the inclusive timestamp bounds. |

### Collection selection

| API | Description | Returns |
| --- | --- | --- |
| [`randIndex(collection?, ratios?, random?)`](#randindexcollection-ratios-random) | Selects a random zero-based position in a collection, optionally using weights. | **`number`**<br><br>The selected zero-based position, or `-1` when nothing is selectable. |
| [`randPick(collection?, ratios?, random?)`](#randpickcollection-ratios-random) | Selects a random item from a collection, optionally using weights. | **[`CollectionItem<C> \| undefined`](#collectionitemc)**<br><br>The selected item, or `undefined` when nothing is selectable; an index with no own or inherited value yields `undefined`. |
| [`createPicker(collection?, ratios?, random?)`](#createpickercollection-ratios-random) | Creates a reusable [picker function](#picker) that selects random items from a shallow snapshot of a collection and its weights. | **`Function`** — [`() => CollectionItem<C> \| undefined`](#collectionitemc)<br><br>A reusable zero-argument picker that returns a selected item, or `undefined` when nothing is selectable or an indexed position has no value. |

### Shuffling and sampling

| API | Description | Returns |
| --- | --- | --- |
| [`randShuffle(collection?, random?)`](#randshufflecollection-random) | Creates a new array containing a collection's entries in random order. | **[`CollectionItem<C>[]`](#collectionitemc)**<br><br>A new array containing the input entries in shuffled order. |
| [`randShuffleInPlace(items, random?)`](#randshuffleinplaceitems-random) | Shuffles a writable array in place and returns the same array. | **`(T \| undefined)[]`**<br><br>The supplied array, with its entries shuffled in place. |
| [`randSample(collection, count, random?)`](#randsamplecollection-count-random) | Selects entries from `count` distinct collection positions without replacement. | **[`CollectionItem<C>[]`](#collectionitemc)**<br><br>A new dense array of exactly `count` entries selected from distinct positions. |

### Reusable picker

| API | Description | Returns |
| --- | --- | --- |
| [`picker()`](#picker) | Selects a random item from the picker's stored collection and weights. | **[`CollectionItem<C> \| undefined`](#collectionitemc)**<br><br>The selected item, or `undefined` when nothing is selectable; an index with no own or inherited value yields `undefined`. |

### Random generator methods

| API | Description | Returns |
| --- | --- | --- |
| [`createRandom(source?)`](#createrandomsource) | Creates a generator whose methods share a [`RandomSource`](#random-sources) callback. If you omit `source`, the generator uses `Math.random`. | **[`Random`](#random)**<br><br>A generator object with the methods below. |

Call a method on the generator, or pass the source callback directly to a standalone function.

```javascript
const source = () => 0.75;
const rand = createRandom(source);

rand.bool();                   // => true
randBool(source);              // => true
```

Each generator method uses the source captured by [`createRandom()`](#createrandomsource). Both
signatures link to the corresponding standalone function's documentation.

| Generator method | Standalone function reference |
| --- | --- |
| [`rand.bool()`](#randboolrandom) | [`randBool(random?)`](#randboolrandom) |
| [`rand.int(max?)`](#randintmin-max-random) | [`randInt(max?)`](#randintmin-max-random) |
| [`rand.int(min?, max?)`](#randintmin-max-random) | [`randInt(min?, max?, random?)`](#randintmin-max-random) |
| [`rand.float(max?)`](#randfloatmin-max-decimalplaces-random) | [`randFloat(max?)`](#randfloatmin-max-decimalplaces-random) |
| [`rand.float(min?, max?, decimalPlaces?)`](#randfloatmin-max-decimalplaces-random) | [`randFloat(min?, max?, decimalPlaces?, random?)`](#randfloatmin-max-decimalplaces-random) |
| [`rand.string(length?, chars?)`](#randstrlength-chars-random) | [`randStr(length?, chars?, random?)`](#randstrlength-chars-random) |
| [`rand.date(max?)`](#randdatemin-max-random) | [`randDate(max?)`](#randdatemin-max-random) |
| [`rand.date(min?, max?)`](#randdatemin-max-random) | [`randDate(min?, max?, random?)`](#randdatemin-max-random) |
| [`rand.index(collection?, ratios?)`](#randindexcollection-ratios-random) | [`randIndex(collection?, ratios?, random?)`](#randindexcollection-ratios-random) |
| [`rand.pick(collection?, ratios?)`](#randpickcollection-ratios-random) | [`randPick(collection?, ratios?, random?)`](#randpickcollection-ratios-random) |
| [`rand.createPicker(collection?, ratios?)`](#createpickercollection-ratios-random) | [`createPicker(collection?, ratios?, random?)`](#createpickercollection-ratios-random) |
| [`rand.shuffle(collection?)`](#randshufflecollection-random) | [`randShuffle(collection?, random?)`](#randshufflecollection-random) |
| [`rand.shuffleInPlace(items)`](#randshuffleinplaceitems-random) | [`randShuffleInPlace(items, random?)`](#randshuffleinplaceitems-random) |
| [`rand.sample(collection, count)`](#randsamplecollection-count-random) | [`randSample(collection, count, random?)`](#randsamplecollection-count-random) |
| [`rand.chance(probability)`](#randchanceprobability-random) | [`randChance(probability, random?)`](#randchanceprobability-random) |

### String constants

| API | Description | Returns |
| --- | --- | --- |
| [`DEFAULT_STRING_LENGTH`](#default_string_length) | The default string length: `8` Unicode code points.<br><br>Also available as [`randStr.DEFAULT_STRING_LENGTH`](#default_string_length). | — |
| [`DEFAULT_STRING_CHARS`](#default_string_chars) | The default string alphabet: the 62 ASCII digits and lowercase and uppercase letters.<br><br>Also available as [`randStr.DEFAULT_STRING_CHARS`](#default_string_chars). | — |
| [`MAX_STRING_LENGTH`](#max_string_length) | The maximum generated string length: `1,000,000` Unicode code points.<br><br>Also available as [`randStr.MAX_STRING_LENGTH`](#max_string_length). | — |

`C` is the collection type and `T` an array element type. [`CollectionItem<C>`](#collectionitemc) includes `undefined` when general arrays or array-like inputs may have holes. Constants provide their exported value; see [TypeScript](#typescript).

[`NumericInput`](#numericinput) accepts declared numeric/coercible values; [`DateInput`](#dateinput) accepts `Date`, `number`, `string`, `boolean`, `null` or `undefined` values. [`Alphabet`](#alphabet) is a string, readonly string array or `null`. [`RandomSource`](#random-sources) is `() => number`; [`WeightsFor<C>`](#weightsforc) accepts numeric weights for the applicable collection form. Runtime validation and coercion rules are documented with each API.

<!-- prettier-ignore-end -->

## Random generation

### `randBool(random?)`

Generates a random boolean value.
A random draw below `0.5` returns `false`; a draw of `0.5` or greater returns `true`.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `boolean` — `true` for a draw of at least `0.5`; otherwise `false`.

**Errors**

- `TypeError` if the source is not a function or a source result is not a primitive number.
- `RangeError` if a source draw is not finite or is outside `[0, 1)`.
- Errors thrown by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randBool();                    // => true or false

randBool(() => 0);             // => false
randBool(() => 0.49);          // => false
randBool(() => 0.5);           // => true
randBool(() => 0.99);          // => true
```

**Notes**

Introduced in version 1.0.0.

---

### `randInt(min?, max?, random?)`

Generates a random safe integer within inclusive bounds.
If only one argument is provided, an integer between zero and that bound is returned.
Numeric coercion is retained, reversed bounds are swapped, and fractional bounds
are rounded inward to integers. The resulting endpoints must be safe integers.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `min?` | [`NumericInput`](#numericinput) | `0` | The numerically coercible lower bound, inclusive. |
| `max?` | [`NumericInput`](#numericinput) | `Number.MAX_SAFE_INTEGER` | The numerically coercible upper bound, inclusive. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `number` — A safe integer within the inclusive interval.

**Errors**

- `TypeError` for `NaN`, invalid numeric conversion, a non-function source or a non-number source result.
- `RangeError` for non-finite bounds, unsafe integer endpoints, an empty interval, a non-finite or out-of-range source draw, or 128 consecutive rejected candidates.
- Errors thrown during numeric conversion or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randInt(2);                            // => 0, 1 or 2
randInt();                             // => an integer between 0 and 9007199254740991
randInt(-2);                           // => -2, -1 or 0
randInt(-1, 2);                        // => -1, 0, 1 or 2
randInt(2, -1);                        // => the same interval as randInt(-1, 2)

randInt(0.1, 1.2);                     // => 1
randInt(3, 3);                         // => 3, without a random draw
randInt("2", "2");                     // => 2
randInt(undefined, 7);                 // => an integer between 0 and 7

randInt(0, 7, () => 0.75);             // => 6
```

Invalid intervals are rejected rather than returning an out-of-range value.

<!-- prettier-ignore -->
```javascript
randInt(0.1, 0.2);                     // => throws RangeError: no integer fits
randInt(Infinity);                     // => throws RangeError
randInt(Number.MAX_SAFE_INTEGER + 1);  // => throws RangeError
randInt(NaN);                          // => throws TypeError
```

**Notes**

Pass both bounds when providing a source: `randInt(0, max, source)`. There is no `(max, source)` overload.

Introduced in version 1.0.0.

---

### `randFloat(min?, max?, decimalPlaces?, random?)`

Generates a finite random number within inclusive bounds, optionally at a decimal precision.
If only one argument is provided, the interval runs between zero and that bound.
Numeric coercion and reversed bounds are supported.

When `decimalPlaces` is supplied, selects from decimal steps that fit inside the
interval; it does not round an unrestricted sample afterward. The result is
always a `number`, not a formatted string. Omitting precision, or passing `null`,
returns an unformatted floating-point sample. There is no default precision of two.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `min?` | [`NumericInput`](#numericinput) | `0` | The numerically coercible lower bound, inclusive. |
| `max?` | [`NumericInput`](#numericinput) | `Number.MAX_VALUE` | The numerically coercible upper bound, inclusive. |
| `decimalPlaces?` | [`NumericInput`](#numericinput) | No decimal-step sampling | A numerically coercible integer from `0` to `100`. Omitted or `null` disables decimal-step sampling. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `number` — A finite numeric value inside the interval.

**Errors**

- `TypeError` for invalid numeric conversion, a non-function source or a non-number source result.
- `RangeError` for non-finite bounds, invalid precision, unsafe decimal-scaled bounds, an empty decimal grid, a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown during numeric conversion or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randFloat(2.3);                          // => a number between 0 and 2.3
randFloat();                             // => a number between 0 and Number.MAX_VALUE
randFloat(-2.3);                         // => a number between -2.3 and 0
randFloat(-1.2, 2.3);                    // => a number between -1.2 and 2.3
randFloat(2.3, -1.2);                    // => the same interval with reversed bounds

randFloat(0, 7, 0);                      // => 0, 1, 2, 3, 4, 5, 6 or 7
randFloat(0, 0.3, 1);                    // => 0, 0.1, 0.2 or 0.3
randFloat(0.29, 0.29, 2);                // => 0.29
randFloat(1e-100, 1e-100, 100);          // => 1e-100

randFloat(0, 1, undefined, () => 0.25);  // => 0.25
randFloat(0, 0.3, 1, () => 0.5);         // => 0.2

// Format trailing zeros separately when displaying a number.
randFloat(1, 1, 2).toFixed(2);           // => "1.00"
```

<!-- prettier-ignore -->
```javascript
randFloat(0.11, 0.12, 1);                // => throws RangeError: no one-decimal value fits
randFloat(1, 2, 100);                    // => throws RangeError: scaled bounds are unsafe
randFloat(0, 1, -1);                     // => throws RangeError: invalid precision
```

**Notes**

With precision, the decimal-scaled bounds must remain within the safe-integer
domain. Binary floating-point rounding can make adjacent decimal steps produce
the same number. Unformatted sampling is not uniform over every representable
floating-point value, and rounding can make either endpoint reachable. This is
not an exact-decimal arithmetic library.

Introduced in version 1.0.0.

---

### `randStr(length?, chars?, random?)`

Generates a random string from characters or tokens, with length measured in Unicode code points. Length counts **Unicode code points**, not UTF-16 code units or grapheme
clusters. Numeric length coercion is supported.

A string alphabet supplies individual code points. An array supplies string
tokens, each with equal selection weight; empty tokens are discarded. The final
token is truncated at a code-point boundary when necessary. An empty or `null`
alphabet returns `""`. A zero length returns `""` without inspecting the alphabet.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `length?` | [`NumericInput`](#numericinput) | [`DEFAULT_STRING_LENGTH`](#default_string_length) = `8` | The numerically coercible integer length, from `0` to [`MAX_STRING_LENGTH`](#max_string_length). |
| `chars?` | [`Alphabet`](#alphabet) | [`DEFAULT_STRING_CHARS`](#default_string_chars) | The alphabet or string tokens. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `string` — The generated string, or `""` when no usable alphabet remains.

**Errors**

- `TypeError` for invalid numeric conversion, unsupported alphabets, non-string tokens, malformed Unicode, a non-function source or a non-number source result.
- `RangeError` for non-finite, negative, fractional or excessive lengths, a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown during numeric conversion, while reading the alphabet or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randStr();                       // => a string of 8 ASCII letters and digits
randStr(12);                     // => a string of 12 ASCII letters and digits
randStr(5, "0123456789");        // => a string of 5 digits
randStr(6, "01");                // => a string of 6 binary digits
randStr("3", "a");               // => "aaa"

randStr(3, "😀");                 // => "😀😀😀"
randStr(3, "😀").length;          // => 6: JavaScript counts UTF-16 code units
randStr(4, ["abc"]);             // => "abca"
randStr(3, ["😀a"]);              // => "😀a😀"
randStr(3, ["", "a"]);           // => "aaa"

randStr(3, null);                // => ""
randStr(3, []);                  // => ""
randStr(3, [""]);                // => ""
randStr(0, [42]);                // => "": the alphabet is not inspected

randStr(3, "ab", () => 0.75);    // => "bbb"
```

<!-- prettier-ignore -->
```javascript
randStr(-1);                     // => throws RangeError
randStr(1.5);                    // => throws RangeError
randStr(MAX_STRING_LENGTH + 1);  // => throws RangeError
randStr(3, [42]);                // => throws TypeError
randStr(1, "\uD800");            // => throws TypeError: a lone surrogate
```

**Generating longer strings**

The limit of [`1,000,000` code points](#max_string_length) applies per call.
Generate a longer string by joining chunks that each fit within the limit.
The default alphabet is ASCII, so `text.length` also counts code points in this example.

<!-- prettier-ignore -->
```javascript
const text = randStr(MAX_STRING_LENGTH) + randStr(500_000);
text.length;                               // => 1500000
```

With multi-code-point tokens, each call may truncate its final token to fit the
requested chunk length. The next call starts with a fresh token, so the joined
result can differ from a single call for the same total length.

<!-- prettier-ignore -->
```javascript
const tokens = ["ab"];
randStr(3, tokens) + randStr(3, tokens);   // => "abaaba"
randStr(6, tokens);                        // => "ababab"
```

**Notes**

Duplicate symbols or tokens retain their multiplicity. Tokens are not flattened
into separately weighted characters, and overlapping or multi-character tokens
do not imply a uniform distribution over all possible output strings. Single-token
alphabets need no random draws. Do not use this function to generate security tokens.

Introduced in version 1.0.0.

---

### `randDate(min?, max?, random?)`

Generates a new random `Date` within inclusive timestamp bounds. With one argument, the interval runs between the Unix epoch
(`1970-01-01T00:00:00.000Z`) and the supplied date. Reversed bounds are accepted.

Inputs use `new Date(value)` conversion. Input dates are not modified. Prefer
millisecond timestamps or ISO strings with an explicit time zone.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `min?` | [`DateInput`](#dateinput) | `0` | The lower date/time bound, inclusive. |
| `max?` | [`DateInput`](#dateinput) | `Date.now()` at the call | The upper date/time bound, inclusive. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `Date` — A new valid date within the inclusive timestamp interval.

**Errors**

- `TypeError` for invalid date/time values, a non-function source or a non-number source result.
- `RangeError` for a non-finite or out-of-range source draw, or repeated rejected integer candidates.
- Errors thrown during date conversion or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randDate();                                        // => a date/time between the epoch and now
randDate("2012-01-01T00:00:00.000Z");              // => the epoch through that UTC date
randDate(1000);                                    // => a timestamp between 0 and 1000 ms
randDate(-1000);                                   // => a timestamp between -1000 and 0 ms
randDate(100, 107);                                // => a timestamp between 100 and 107 ms
randDate(107, 100);                                // => the same interval with reversed bounds

const now = Date.now();
randDate(now, now + 3600000);                      // => a date/time within the next hour

randDate(new Date(100), new Date(100)).getTime();  // => 100
randDate(null, null).toISOString();                // => "1970-01-01T00:00:00.000Z"
randDate(1.9, 1.9).getTime();                      // => 1
randDate(0, 7, () => 0.5).getTime();               // => 4
```

<!-- prettier-ignore -->
```javascript
randDate("not a date");                            // => throws TypeError
randDate(new Date(NaN));                           // => throws TypeError
```

**Notes**

Exceptions thrown during the initial date conversion propagate unchanged. Error-message construction does not convert a rejected input a second time.

Introduced in version 1.0.0.

---

### `randChance(probability, random?)`

Generates a random boolean with the supplied probability of `true`. A draw strictly below `probability`
returns `true`; other valid draws return `false`.

Probability must be a finite primitive number from `0` to `1`. Strings and boxed
numbers are not coerced. Zero always returns `false` and one always returns `true`,
without inspecting or drawing from the source.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `probability` | `number` | — | The required probability, between `0` and `1`, inclusive. For example, `0.2` means a 20% chance with a suitable uniform source. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `boolean` — `true` for probability `1` or a draw below `probability`; otherwise `false`.

**Errors**

- `TypeError` for non-number probabilities, a non-function source or a non-number source result.
- `RangeError` for probabilities outside `[0, 1]`, `NaN`, infinities, or a non-finite or out-of-range source draw.
- Errors thrown by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randChance(0.2);               // => true with approximately 20% probability
randChance(0.5);               // => true with approximately 50% probability
randChance(0);                 // => false
randChance(1);                 // => true

randChance(0.5, () => 0.25);   // => true
randChance(0.5, () => 0.5);    // => false
```

<!-- prettier-ignore -->
```javascript
randChance(-0.1);              // => throws RangeError
randChance(1.1);               // => throws RangeError
randChance(NaN);               // => throws RangeError
randChance("0.5");             // => throws TypeError
```

**Notes**

Introduced in version 2.0.0.

---

## Collection selection

### `randIndex(collection?, ratios?, random?)`

Selects a random zero-based position in a collection, optionally using weights. Optional ratios define
the relative probability of each position; a higher ratio means a higher chance.

For records, the result is an ordinal in `Object.keys` order, **not a property
name**. For strings, positions count Unicode code points. Returns `-1` when no
entry is selectable. Finite iterables are consumed; the call does not write to the input collection.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `collection?` | `C` | `undefined` | The collection. See [Collections and weights](#collections-and-weights) for supported inputs, ordering and Unicode rules. |
| `ratios?` | [`WeightsFor<C> \| null`](#weightsforc) | Equal weighting | Relative weights in item order, or weights keyed by record property names. Omitted or `null` means equal weighting. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `number` — The selected zero-based position, or `-1` when nothing is selectable.

**Errors**

- `TypeError` for malformed Unicode, invalid weight containers, named weights on a non-record collection, a non-function source or a non-number source result.
- `RangeError` for invalid array-like lengths, weight/item mismatches, extra named weight keys, a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown while reading the collection or weights, during iteration or by the source propagate unchanged.

**Examples**

Without ratios — equal weighting

<!-- prettier-ignore -->
```javascript
randIndex(["a", "b", "c"]);                  // => 0, 1 or 2
randIndex({first: "a", second: "b"});        // => 0 or 1, not a property name
randIndex("😀a");                             // => 0 or 1
randIndex(new Set(["a", "b"]));              // => 0 or 1
randIndex(new Map([["a", 1], ["b", 2]]));    // => 0 or 1
randIndex({0: "a", 1: "b", length: 2});      // => 0 or 1
```

With ratios — relative weighting

<!-- prettier-ignore -->
```javascript
// Position 0 has twice the weight of position 1 or 2.
randIndex(["a", "b", "c"], [2, 1, 1]);
randIndex({a: "a", b: "b", c: "c"}, {a: 2, b: 1, c: 1});

randIndex(["a", "b"], [0, 1]);               // => 1
randIndex({a: "x", b: "y"}, {b: 1});         // => 1
randIndex(["a", "b"], [0, 0]);               // => -1
randIndex([]);                               // => -1
randIndex(null);                             // => -1
randIndex(["a", "b"], undefined, () => 0);   // => 0
```

<!-- prettier-ignore -->
```javascript
randIndex(["a"], [1, 2]);                    // => throws RangeError: weights must match the items
```

**Notes**

See [Collections and weights](#collections-and-weights) for ordering, empty inputs, excluded weights and positive-infinity precedence.

Introduced in version 1.0.0.

---

### `randPick(collection?, ratios?, random?)`

Selects a random item from a collection, optionally using weights.
Finite iterables are consumed. The call does not write to the collection or weights. Ordinary array picks avoid copying
the array and read only the selected value. Returned objects retain their identity.

Returns `undefined` when the collection is empty, unsupported or has no eligible
weighted entry. An array index with no own or inherited value, or an actual `undefined` entry, also returns
`undefined`; use [`randIndex()`](#randindexcollection-ratios-random) when that distinction matters.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `collection?` | `C` | `undefined` | The collection. See [Collections and weights](#collections-and-weights) for supported inputs, ordering and Unicode rules. |
| `ratios?` | [`WeightsFor<C> \| null`](#weightsforc) | Equal weighting | Relative weights in item order, or weights keyed by record property names. Omitted or `null` means equal weighting. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** [`CollectionItem<C> | undefined`](#collectionitemc) — The selected item, or `undefined` when nothing is selectable.

**Errors**

- `TypeError` for malformed Unicode, invalid weight containers, named weights on a non-record collection, a non-function source or a non-number source result.
- `RangeError` for invalid array-like lengths, weight/item mismatches, extra named weight keys, a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown while reading the collection or weights, during iteration or by the source propagate unchanged.

**Examples**

Without ratios — equal weighting

<!-- prettier-ignore -->
```javascript
randPick(["a", "b", "c"]);                         // => "a", "b" or "c"
randPick({first: "a", second: "b"});               // => "a" or "b", not a key
randPick(new Set(["a", "b"]));                     // => "a" or "b"
randPick(new Map([["key", "value"]]));             // => ["key", "value"]
randPick({0: "a", length: 1});                     // => "a"
randPick("😀");                                     // => "😀"
randPick(new String("😀"));                         // => "😀"
```

With ratios — relative weighting

<!-- prettier-ignore -->
```javascript
// "a" has twice the weight of "b" or "c".
randPick(["a", "b", "c"], [2, 1, 1]);
randPick({a: "a", b: "b", c: "c"}, {a: 2, b: 1, c: 1});

randPick(["red", "blue"], [0, 1]);                 // => "blue"
randPick({red: "R", blue: "B"}, {blue: 1});        // => "B"
randPick(["a", "b"][Symbol.iterator](), [0, 1]);   // => "b": the iterator is consumed once
randPick(["a", "b"], undefined, () => 0);          // => "a"

randPick([]);                                      // => undefined
randPick(null);                                    // => undefined
randPick(["a"], [0]);                              // => undefined
```

<!-- prettier-ignore -->
```javascript
randPick(["a"], {a: 1});                           // => throws TypeError: named weights require a record
```

**Notes**

Use [`createPicker`](#createpickercollection-ratios-random) to reuse the same items and weights across many draws without repeating setup. See [Collections and weights](#collections-and-weights) for shared rules.

Introduced in version 1.0.0.

---

### `createPicker(collection?, ratios?, random?)`

Creates a reusable function that selects random items from a shallow snapshot of a collection and its weights. Construction consumes finite iterables, captures the source and takes the snapshot without drawing. Calling the returned [picker function](#picker) selects an item using the collection and weighting rules of [`randPick()`](#randpickcollection-ratios-random).

Setup takes O(n) time and storage. Subsequent weighted picks take O(log n) time;
unweighted picks take expected O(1) time. Item and weight arrays are not rebuilt
on every call. Create a new picker to adopt changes to the original container or
weights. Objects inside the snapshot are not deep-cloned.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `collection?` | `C` | `undefined` | The collection. See [Collections and weights](#collections-and-weights) for supported inputs, ordering and Unicode rules. |
| `ratios?` | [`WeightsFor<C> \| null`](#weightsforc) | Equal weighting | Relative weights in item order, or weights keyed by record property names. Omitted or `null` means equal weighting. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** [`() => CollectionItem<C> | undefined`](#collectionitemc) — A zero-argument function. Calling it returns a selected item, or `undefined` when nothing is selectable or an indexed position has no value.

**Errors**

- `TypeError` at construction for an invalid source type, malformed Unicode or invalid weight containers. Invoking the picker rejects non-number source results with `TypeError`.
- `RangeError` at construction for invalid array-like lengths, misaligned weights or extra named weight keys. Invoking the picker can reject non-finite or out-of-range draws, or repeated rejected candidates, with `RangeError`.
- Errors thrown while reading the collection or weights, during iteration or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
const pickReward = createPicker(
  ["common", "uncommon", "rare"],
  [80, 18, 2]
);

pickReward();                                            // => one reward, using the same stored weights
pickReward();                                            // => another draw; repeated rewards are allowed

createPicker({red: "R", blue: "B"}, {blue: 1})();        // => "B"
createPicker(new Set(["a"]))();                          // => "a"
createPicker(["a", "b"][Symbol.iterator](), [0, 1])();   // => "b"
createPicker([])();                                      // => undefined
createPicker(["a"], [0])();                              // => undefined
```

Snapshots keep existing pickers stable when the original arrays change.

<!-- prettier-ignore -->
```javascript
const items = ["a", "b"];
const weights = [0, 1];
const pick = createPicker(items, weights);

items[1] = "changed";
weights[0] = 1;
weights[1] = 0;

pick();                                                  // => "b": the original snapshot
createPicker(items, weights)();                          // => "a": a new snapshot

const pickFirst = createPicker(["a", "b"], undefined, () => 0);
pickFirst();                                             // => "a"
```

<!-- prettier-ignore -->
```javascript
createPicker(["a"], [1, 2]);                             // => throws RangeError
createPicker(["a"], null, null);                         // => throws TypeError
```

**Notes**

The source function is captured and its type checked at construction, including
the default `Math.random`. Construction does not draw from it. Return values are
checked when randomness is needed. The returned picker does not accept per-draw
arguments. State changes to the objects stored as items remain visible.

Introduced in version 2.0.0.

---

### `picker()`

Selects a random item from the picker's stored collection and weights.
This is the function returned by [`createPicker`](#createpickercollection-ratios-random). It reuses the captured source and snapshot on every call; repeated selections are allowed.

**Parameters**

No parameters.

**Returns:** [`CollectionItem<C> | undefined`](#collectionitemc) — The selected item, or `undefined` when nothing is selectable or an indexed position has no value.

**Errors**

- `TypeError` for a non-number source result.
- `RangeError` for a non-finite or out-of-range draw, or repeated rejected candidates.
- Errors thrown by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
const pickColour = createPicker(["red", "blue"], [0, 1]);
pickColour();                  // => "blue"
pickColour();                  // => "blue": repeated selections are allowed
```

---

## Shuffling and sampling

### `randShuffle(collection?, random?)`

Creates a new array containing a collection's entries in random order. Finite iterables are consumed; the call does not write to the original collection. Every position appears once;
duplicate values are retained. Objects are not deep-cloned.

Uses Fisher–Yates shuffling with expected O(n) time and O(n) output storage.
String inputs use Unicode code points, Maps yield entry pairs, and unsupported
inputs return `[]`. See [Collections and weights](#collections-and-weights).

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `collection?` | `C` | `undefined` | The collection. See [Collections and weights](#collections-and-weights) for supported inputs, ordering and Unicode rules. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** [`CollectionItem<C>[]`](#collectionitemc) — A new shuffled array, including for empty and singleton inputs.

**Errors**

- `TypeError` for malformed Unicode, malformed collection access, a non-function source or a non-number source result.
- `RangeError` for invalid array-like lengths, a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown while reading the collection, during iteration or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
const items = ["a", "b", "c"];
const shuffled = randShuffle(items);

items;                                     // => ["a", "b", "c"]
shuffled === items;                        // => false

randShuffle(["a", "b"], () => 0);          // => ["b", "a"]
randShuffle(Object.freeze(["a"]));         // => ["a"]
randShuffle("😀");                          // => ["😀"]
randShuffle(new Set(["a"]));               // => ["a"]
randShuffle(new Map([["key", "value"]]));  // => [["key", "value"]]
randShuffle({first: "a"});                 // => ["a"]
randShuffle([]);                           // => []
randShuffle(null);                         // => []
```

**Notes**

Indexed reads include inherited values; missing positions become `undefined` entries in the dense output. Use [`randShuffleInPlace`](#randshuffleinplaceitems-random) only when mutating a writable array is intentional.

Introduced in version 2.0.0.

---

### `randShuffleInPlace(items, random?)`

Shuffles a writable array in place and returns the same array.
A source, getter, proxy or write failure can leave the array partly shuffled; changes are not rolled back.
Uses Fisher–Yates shuffling with expected O(n) time and O(1) additional algorithmic
storage. Unlike [`randShuffle()`](#randshufflecollection-random), this function only accepts arrays, not strings,
Sets, Maps, typed arrays or other collection types.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `items` | `T[]` | — | The writable, non-frozen array to shuffle. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** `(T | undefined)[]` — The supplied array after shuffling.

**Errors**

- `TypeError` for non-arrays, frozen arrays, failed writes, a non-function source or a non-number source result.
- `RangeError` for a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown by getters, proxies or the source propagate unchanged. A failure can leave the array partly shuffled; changes are not rolled back.

**Examples**

<!-- prettier-ignore -->
```javascript
const items = ["a", "b"];
const result = randShuffleInPlace(items, () => 0);

items;                                       // => ["b", "a"]
result === items;                            // => true

randShuffleInPlace([]);                      // => []
randShuffleInPlace(["a"]);                   // => ["a"]
```

<!-- prettier-ignore -->
```javascript
randShuffleInPlace("abc");                   // => throws TypeError
randShuffleInPlace(new Uint8Array([1, 2]));  // => throws TypeError
randShuffleInPlace(Object.freeze([1, 2]));   // => throws TypeError
```

**Notes**

Indexed reads include inherited values; missing positions act as `undefined`, and swaps may materialise holes. A source,
getter, proxy or write failure can leave the array partially shuffled; rollback
is not promised. Use [`randShuffle()`](#randshufflecollection-random) to keep the original input isolated.

Introduced in version 2.0.0.

---

### `randSample(collection, count, random?)`

Selects entries from `count` distinct collection positions without replacement. The selected entries are returned in random order. For positive counts, finite iterables are consumed; the call does not write to the collection. Duplicate values may both appear
because positions, not values, are distinct. Objects retain their identities.

Count is a strict primitive number: a non-negative safe integer no greater than
the collection's item count. Zero returns `[]` without inspecting the collection
or the random source. There is no weighted-without-replacement overload.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `collection` | `C` | — | The collection. See [Collections and weights](#collections-and-weights) for supported inputs, ordering and Unicode rules. |
| `count` | `number` | — | The required number of positions to select, from zero to the item count. No string or other numeric coercion is performed. |
| `random?` | [`RandomSource`](#random-sources) | `Math.random` | A [random source](#random-sources) returning a number in `[0, 1)`. |

**Returns:** [`CollectionItem<C>[]`](#collectionitemc) — A new dense array containing exactly `count` selected entries.

**Errors**

- `TypeError` for a non-number count, malformed collection input, a non-function source or a non-number source result.
- `RangeError` for non-finite, fractional, negative or excessive counts, invalid array-like lengths, a non-finite or out-of-range source draw, or repeated rejected candidates.
- Errors thrown while reading the collection, during iteration or by the source propagate unchanged.

**Examples**

<!-- prettier-ignore -->
```javascript
randSample(["a", "b", "c", "d"], 2);       // => an array of two entries selected from distinct positions
randSample(["a", "b"], 1, () => 0);        // => ["a"]
randSample(["a", "a"], 2);                 // => ["a", "a"]
randSample("😀", 1);                        // => ["😀"]
randSample(new Set(["a"]), 1);             // => ["a"]
randSample({first: "a"}, 1);               // => ["a"]
randSample(["a"][Symbol.iterator](), 1);   // => ["a"]
randSample(null, 0);                       // => []

const items = ["a", "b", "c"];
randSample(items, 2);
items;                                     // => ["a", "b", "c"]
```

<!-- prettier-ignore -->
```javascript
randSample([], 1);                         // => throws RangeError: not enough positions
randSample(["a"], -1);                     // => throws RangeError
randSample(["a"], 0.5);                    // => throws RangeError
randSample(["a"], NaN);                    // => throws RangeError
randSample(["a"], "1");                    // => throws TypeError
```

**Notes**

Uses a shrinking selection pool. Expected time is O(n + count), with O(n) working
storage and O(count) output storage. Selecting a small sample does not eliminate
the initial O(n) snapshot cost. Sparse positions are treated as `undefined`.

Introduced in version 2.0.0.

---

## Source-bound sampling

<a name="createrandomrandom" id="createrandomrandom"></a>

### `createRandom(source?)`

Creates a generator object whose sampling methods share a captured random source.
There is no global configuration and no built-in seeded generator. Methods keep
the usual argument overloads but omit the final `random` argument. They can be
detached without depending on `this`.

**Parameters**

<!-- prettier-ignore -->
| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `source?` | [`RandomSource`](#random-sources) | `Math.random` | A callback that takes no arguments and returns a number in `[0, 1)`. |

**Returns:** [`Random`](#random) — Source-bound methods: [`randBool`](#randboolrandom), [`randInt`](#randintmin-max-random), [`randFloat`](#randfloatmin-max-decimalplaces-random), [`randStr`](#randstrlength-chars-random), [`randDate`](#randdatemin-max-random), [`randIndex`](#randindexcollection-ratios-random), [`randPick`](#randpickcollection-ratios-random), [`createPicker`](#createpickercollection-ratios-random), [`randShuffle`](#randshufflecollection-random), [`randShuffleInPlace`](#randshuffleinplaceitems-random), [`randSample`](#randsamplecollection-count-random) and [`randChance`](#randchanceprobability-random), with all [namespace aliases](#namespace-aliases).

**Errors**

- `TypeError` at construction if the source is not a function.
- Individual methods retain their ordinary validation, error types and propagation rules.

**Examples**

<!-- prettier-ignore -->
```javascript
const rand = createRandom();
rand.int(1, 6);                    // => an integer from 1 through 6
```

Bind a controlled source for reproducible boundary tests.

<!-- prettier-ignore -->
```javascript
// A constant source is for tests, not production randomness.
const source = () => 0;
const rand = createRandom(source);

rand.bool();                       // => false
rand.int(8);                       // => 0
rand.int(1, 6);                    // => 1
rand.float(0, 1);                  // => 0
rand.float(0, 0.3, 1);             // => 0
rand.date(100, 107).getTime();     // => 100
rand.string(3, "ab");              // => "aaa"
rand.index(["a", "b"]);            // => 0
rand.pick(["a", "b"]);             // => "a"
rand.chance(0.2);                  // => true
rand.shuffle(["a", "b"]);          // => ["b", "a"]
rand.shuffleInPlace(["a", "b"]);   // => ["b", "a"]
rand.sample(["a", "b"], 1);        // => ["a"]
rand.createPicker(["a", "b"])();   // => "a"

rand.int === rand.randInt;         // => true

const roll = rand.int;
roll(1, 6);                        // => 1: detached methods work
```

<!-- prettier-ignore -->
```javascript
createRandom(null);                // => throws TypeError
```

**Notes**

If `rand` is a generator returned by `createRandom()`, call [`rand.bool()`](#randboolrandom).
The call [`randBool(rand)`](#randboolrandom) throws `TypeError` because the standalone function
expects a [`RandomSource`](#random-sources) callback.

Each call to `createRandom()` creates its own method functions. On one generator,
`rand.bool === rand.randBool` is `true`. The method wraps the standalone function
and supplies the captured source, so `rand.bool === randBool` is `false`.
On the [default namespace](#namespace-aliases), [`bool`](#randboolrandom) directly references [`randBool`](#randboolrandom).

The source, including the `Math.random` default, is captured at construction.
Two instances given the same stateful callback intentionally share its state;
use distinct callback instances for independent streams. A caller-supplied seeded
source can be bound here, but exact sequences and draw counts are not guaranteed
across library upgrades. See [Random sources](#random-sources).

Introduced in version 2.0.0.

## Constants

Available as named exports from `go-random`, on the default namespace, and as
properties of [`randStr`](#randstrlength-chars-random) (also [`rand.string`](#randstrlength-chars-random) when `rand` is the default namespace). Source-bound objects from [`createRandom()`](#createrandomsource) do not expose these constant properties.
These values describe the defaults and limits; assigning to an exported property
does not reconfigure the library. Pass `length` and `chars` to customise a call.

### `DEFAULT_STRING_LENGTH`

The default string length: `8` Unicode code points.

**Type:** `number`. **Value:** `8` Unicode code points. **Mutability:** Exported properties do not reconfigure the library.

<!-- prettier-ignore -->
```javascript
DEFAULT_STRING_LENGTH;           // => 8
randStr.DEFAULT_STRING_LENGTH;   // => 8
randStr().length;                // => 8: the default alphabet is ASCII
```

---

### `DEFAULT_STRING_CHARS`

The default string alphabet: the 62 ASCII digits and lowercase and uppercase letters.

**Type:** `string`. **Value:** The 62 ASCII digits and lowercase and uppercase letters. **Mutability:** Exported properties do not reconfigure the library.

The alphabet includes uppercase `H`.

<!-- prettier-ignore -->
```javascript
DEFAULT_STRING_CHARS;                                    // => "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
randStr.DEFAULT_STRING_CHARS === DEFAULT_STRING_CHARS;   // => true
randStr(5, DEFAULT_STRING_CHARS);                        // => five ASCII letters/digits
```

---

### `MAX_STRING_LENGTH`

The maximum generated string length: `1,000,000` Unicode code points.

**Type:** `number`. **Value:** `1,000,000` Unicode code points. **Mutability:** Exported properties do not reconfigure the library.

The library enforces this limit on each call. See [`randStr`](#randstrlength-chars-random)
for a chunking example.

<!-- prettier-ignore -->
```javascript
MAX_STRING_LENGTH;               // => 1000000
randStr.MAX_STRING_LENGTH;       // => 1000000
randStr(MAX_STRING_LENGTH + 1);  // => throws RangeError
```

## Behaviour

### Namespace aliases

Named root imports appear in the [root import examples](../README.md#usage). The default ES module import, CommonJS export object, browser `goRandom` global and objects returned by [`createRandom(source)`](#createrandomsource) also provide concise aliases. Each alias references its corresponding function directly. Both names are available on these objects.

<!-- prettier-ignore -->
| Alias | Existing function |
| --- | --- |
| [`int`](#randintmin-max-random) | [`randInt`](#randintmin-max-random) |
| [`float`](#randfloatmin-max-decimalplaces-random) | [`randFloat`](#randfloatmin-max-decimalplaces-random) |
| [`bool`](#randboolrandom) | [`randBool`](#randboolrandom) |
| [`string`](#randstrlength-chars-random) | [`randStr`](#randstrlength-chars-random) |
| [`date`](#randdatemin-max-random) | [`randDate`](#randdatemin-max-random) |
| [`index`](#randindexcollection-ratios-random) | [`randIndex`](#randindexcollection-ratios-random) |
| [`pick`](#randpickcollection-ratios-random) | [`randPick`](#randpickcollection-ratios-random) |
| [`chance`](#randchanceprobability-random) | [`randChance`](#randchanceprobability-random) |
| [`shuffle`](#randshufflecollection-random) | [`randShuffle`](#randshufflecollection-random) |
| [`shuffleInPlace`](#randshuffleinplaceitems-random) | [`randShuffleInPlace`](#randshuffleinplaceitems-random) |
| [`sample`](#randsamplecollection-count-random) | [`randSample`](#randsamplecollection-count-random) |

<!-- prettier-ignore -->
```javascript
import rand, { randInt, randBool } from "go-random";

rand.int === randInt;                // => true
rand.bool === randBool;              // => true
rand.int === rand.randInt;           // => true
rand.randInt(1, 1);                  // => 1: longer methods remain supported
rand.string.DEFAULT_STRING_LENGTH;   // => 8

const { int } = rand;
int(1, 1);                           // => 1: detached aliases work
```

[`createPicker`](#createpickercollection-ratios-random), [`createRandom`](#createrandomsource) and the constants keep their existing names on
the default namespace. Source-bound objects retain [`createPicker`](#createpickercollection-ratios-random) and expose
the same concise aliases for their bound sampling methods.

Use the canonical name [`randInt`](#randintmin-max-random) for named root imports
and the focused path `go-random/randInt`. The short name [`int`](#randintmin-max-random) is a property of
the namespace and of the object returned by [`createRandom(source)`](#createrandomsource).
`import * as rand from "go-random"` exposes the module exports, so it is not
equivalent to the default import and does not expose [`rand.int`](#randintmin-max-random).

### Collections and weights

[`randIndex`](#randindexcollection-ratios-random), [`randPick`](#randpickcollection-ratios-random), [`createPicker`](#createpickercollection-ratios-random), [`randShuffle`](#randshufflecollection-random) and [`randSample`](#randsamplecollection-count-random) share these
collection rules. [`randShuffleInPlace`](#randshuffleinplaceitems-random) instead requires a writable array.

<!-- prettier-ignore -->
| Collection | Items and ordering |
| --- | --- |
| `Array` | Indexed property values, including inherited indexed values. A position with no own or inherited value produces `undefined`; custom iterators are not used. |
| Primitive string or genuine `String` object | Complete Unicode code points; lone surrogates throw. Boxed strings use intrinsic text, including across realms. |
| `Set` | Values in iteration order. |
| `Map` | `[key, value]` entry pairs in iteration order, not values alone. |
| Finite iterable or generator | Yielded values, consumed once per call or picker construction. |
| Array-like object | Positions `0` through `length - 1`; requires an integer numeric length from `0` to `4294967295`. |
| Ordinary record | Values for own enumerable string keys in `Object.keys` order. Symbols and non-enumerable item keys are ignored. |
| Empty, `null`, `undefined` or unsupported input | No selectable entries. |

Null-prototype and cross-realm records/arrays are supported. Inputs must not be
mutated during a call. Infinite iterables and user callbacks that never return
cannot be made safe by the library. Accessor, iterator and conversion exceptions
can propagate to the caller. Iterable methods receive the collection as `this`;
shadowing a method's `.call` does not change which method is invoked.

Boxed-string conversion, iterator and tag overrides are ignored. String values
stored inside other collections remain ordinary entries; they are not automatically
unboxed or Unicode-validated. Ordinary arrays are not copied for [`randIndex`](#randindexcollection-ratios-random) or
[`randPick`](#randpickcollection-ratios-random). Other supported inputs are materialised into arrays. Convert a reused
large iterable or array-like once outside a hot loop.

#### Weight rules

Weights are supported by [`randIndex`](#randindexcollection-ratios-random), [`randPick`](#randpickcollection-ratios-random) and [`createPicker`](#createpickercollection-ratios-random).

- **Array weights** must match the item count exactly, including empty collections.
- **Named weights** apply only to ordinary non-iterable, non-array-like records. Missing own keys mean zero weight; extra own enumerable string keys throw.
- **Eligible values** are positive numbers, including genuine boxed Numbers. Zero, negatives, `NaN` and non-numeric values are excluded; numeric strings are not coerced.
- **Positive infinities** take precedence over finite weights and are equally weighted among themselves. When every weight is excluded, nothing is selected.

<!-- prettier-ignore -->
```javascript
randPick(["common", "rare"], [95, 5]);   // => weighted selection; approximately 5% "rare"
randPick(["a", "b"], ["1", 1]);          // => "b": the string weight is excluded
randPick(["a", "b"], [Infinity, 1]);     // => "a"
randIndex(["a", "b"], [0, 0]);           // => -1
randPick(["a", "b"], [0, 0]);            // => undefined
```

Weight arithmetic uses floating-point numbers. Very small weights relative to
large ones can be lost to precision; arbitrary-precision probabilities are not
promised. Unweighted array selection takes expected O(1) time. One-off weighted
selection takes O(n) overall; use [`createPicker()`](#createpickercollection-ratios-random) to preprocess repeated draws.

### Random sources

Sampling functions accept an optional final source callback. Omitted sources use
`Math.random`, which is non-cryptographic. A source must return a **primitive
finite number in `[0, 1)`**.
The callback receives no arguments or receiver (`this` is `undefined` for strict
functions). If a method needs its object as `this`, pass `object.method.bind(object)`
or a closure such as `() => object.method()`.

<!-- prettier-ignore -->
```javascript
randBool(() => 0.5);                       // => true
randInt(0, 7, () => 0.75);                 // => 6
randFloat(0, 1, undefined, () => 0.25);    // => 0.25
randDate(0, 7, () => 0.5).getTime();       // => 4
randPick(["a", "b"], undefined, () => 0);  // => "a"
randStr(3, "ab", () => 0);                 // => "aaa"
```

Constant sources are useful for boundary tests, not production randomness.
Provide explicit bounds/placeholders when injecting a source; the numeric and
date functions do not have a `(max, source)` overload. To reuse a callback across
many calls, use [`createRandom(source)`](#createrandomsource).

- **Validation:** a non-function source or non-number result throws `TypeError`; `NaN`, infinities and out-of-range draws throw `RangeError`. Source exceptions propagate unchanged.
- **Draw-free results:** singleton/empty results and probability endpoints may return without consulting the source. Factories validate the source function type at construction; values are checked when draws occur.
- **Rejection sampling:** integer sampling may need multiple draws and throws after 128 consecutive rejected candidates rather than hanging on a stuck source. Exact sequences and draw counts are not stable upgrade contracts.

A custom callback can draw from a cryptographic generator. Go Random checks its
results for type and range and does not assess their cryptographic strength.
Integer mapping assumes independent, uniform power-of-two source buckets. An
arbitrary callback or native generator may not meet that assumption exactly.
Use a dedicated cryptographic API for values or selections that must resist prediction.

## TypeScript

TypeScript declarations are included; no separate `@types` package is required. They target
TypeScript 4.8 or later. Collection functions infer item types, including readonly
arrays, record values and Map entry pairs. Iterables with exposed record or indexed
values retain their fallback types when iterator capabilities are unavailable.
This includes Map and Set interfaces because ordinary records can have the same
properties and methods. Narrow the result before using type-specific methods,
or materialise a known iterable with `Array.from` when iteration is available.

Use the root or focused function imports for typed consumers. The standalone UMD
files and browser global have no declaration entry. [`RandomSource`](#random-sources) explicitly
requires no receiver, so callbacks with a declared object receiver must be bound
or wrapped first. Ordinary functions, arrows and receiver-free callbacks remain
accepted. TypeScript cannot detect an implicit receiver requirement in a method
that does not declare a `this` parameter.

<!-- prettier-ignore -->
```typescript
import { randPick, randSample, createPicker } from "go-random";

type User = { id: number; name: string };
const users: readonly User[] = [
  { id: 1, name: "Alice" },
  { id: 2, name: "Bob" }
];

const user = randPick(users);                 // User | undefined
const selectedUsers = randSample(users, 2);   // (User | undefined)[]
const pickUser = createPicker(users, [3, 1]); // () => User | undefined

if (user !== undefined) {
  console.log(user.name);
}

for (const selectedUser of selectedUsers) {
  if (selectedUser !== undefined) console.log(selectedUser.name);
}
```

### Input and result types

#### `CollectionItem<C>`

Broad inputs such as `unknown` or `object` produce conservative `unknown` item
types. Narrow those inputs before using the results as a specific type.

General arrays and array-like inputs may contain holes (including records whose
optional or union-valued `length` can be numeric), so array-producing calls
include `undefined` in their element type. Broad `length` types such as `{}` or
`Object` also admit numeric lengths and retain possible holes. This includes the return value of
[`randShuffleInPlace()`](#randshuffleinplaceitems-random); TypeScript cannot retroactively widen other aliases to an
array. Fixed tuples retain their known slot types. Guard against `undefined` when
using results from a general array.

Numeric enum objects include reverse-mapping names as well as member values.
Named weights can use the declared member names and their numeric reverse keys;
for `enum Status { Pending, Complete }`, `{ 0: 1 }` weights the `"Pending"`
reverse entry, while `{ Pending: 1 }` weights the numeric member value `0`.
Known literal enum values retain their finite key set. Computed numeric members
may have broader types, so runtime validation still checks actual key membership.
Use an explicit array such as `[Status.Pending, Status.Complete]` to select only
members. Optional iterator methods contribute their possible yielded types as
well as the record or array-like fallback types. Iterator properties typed only as
`Function`, `object` or `{}` yield `unknown` items because their output type is
unresolved. Arrays keep indexed semantics,
even when an iterator is overridden. Genuine boxed strings use their intrinsic
text rather than an overridden iterator. A structurally typed string or typed
array can also be an ordinary indexed object. The declarations retain possible
iterator values and include `undefined` for missing indexed entries.

Runtime validation still applies; types describe the exposed structural shape,
not undisclosed properties, dishonest casts or concurrent input mutation.

#### `NumericInput`

The declared inputs for numeric coercion include numbers, strings, booleans,
bigints, `null`, `undefined`, boxed `Number` values, readonly arrays and objects
whose `valueOf()` returns a number, string, boolean or bigint. The function
validates the coerced value against the range for that parameter.

#### `DateInput`

Accepts `Date`, `number`, `string`, `boolean`, `null` or `undefined`.
See [`randDate`](#randdatemin-max-random) for conversion and default bounds.

#### `Alphabet`

Accepts a primitive string, a readonly array of primitive string tokens or
`null` for an empty alphabet. See [`randStr`](#randstrlength-chars-random) for length and validation rules.

#### `WeightsFor<C>`

Accepts an array of numeric weights, a named weight record for an ordinary
record collection, or `null` for equal weighting. See the [weight rules](#weight-rules)
for eligible values and how keys and positions are matched.

#### `Random`

The source-bound object returned by [`createRandom`](#createrandomsource).
Its methods share the captured source and omit the per-call source argument.

## Collection capabilities

[`randIndex`](#randindexcollection-ratios-random), [`randPick`](#randpickcollection-ratios-random), [`createPicker`](#createpickercollection-ratios-random), [`randShuffle`](#randshufflecollection-random) and [`randSample`](#randsamplecollection-count-random) share collection handling. Arrays and primitive or boxed strings work without `Symbol`; strings retain Unicode validation. Other inputs use a callable `Symbol.iterator` method when that key is available, then numeric array-like lengths, then ordinary records. Iterator accessors are read once, callback receivers are preserved and thrown errors propagate unchanged. The available iterator key is captured before reading the collection accessor, so that iteration can finish if the getter removes the optional global or member. Later calls inspect the current capability again. Iterable materialisation uses the required `Array.from` method.

Neither `Map` nor `Set` is required for loading or internal bookkeeping. Instances supplied from elsewhere still work when their constructors are absent from the current global, provided their iterator protocol is available. If `Symbol`, `Symbol.iterator`, or an instance's iterator method is unavailable, the remaining collection rules apply; an ordinary Map/Set without another supported protocol is treated as empty. Selection returns `-1` or `undefined`, shuffling returns `[]`, and a positive sample count throws `RangeError`. Named weights still require an ordinary record. No native types or globals are polyfilled.

Zero-count sampling and zero-length string generation do not inspect or modify the supplied collection/alphabet. All operations preserve their existing validation, reference identity, mutation and random-source rules. See [runtime support](../README.md#runtime-support) for baseline requirements.
