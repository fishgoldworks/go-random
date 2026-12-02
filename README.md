# Go Random

**Generate random values, pick items at random and shuffle arrays.**

[![Source line coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](#development)
[![Documentation](https://img.shields.io/badge/docs-100%25-brightgreen.svg)](docs/API.md)

- **Version:** [2.0.0](CHANGELOG.md)
- **Licence:** [MIT](LICENSE.md)

Use [`randInt`](docs/API.md#randintmin-max-random), [`randFloat`](docs/API.md#randfloatmin-max-decimalplaces-random), [`randStr`](docs/API.md#randstrlength-chars-random) and [`randDate`](docs/API.md#randdatemin-max-random) to generate values. Select collection entries with [`randPick`](docs/API.md#randpickcollection-ratios-random) or [`randSample`](docs/API.md#randsamplecollection-count-random), create a shuffled array with [`randShuffle`](docs/API.md#randshufflecollection-random), or reuse weights with [`createPicker`](docs/API.md#createpickercollection-ratios-random). Supply a random source for repeatable tests.

Go Random uses `Math.random`, a non-cryptographic source, by default. Pass a callback backed by a cryptographic generator to [`createRandom(source)`](docs/API.md#createrandomsource) and every draw on the returned object uses that callback. The method and its inputs still limit the possible results. For example, a six-sided die roll has only six outcomes even with a cryptographic source.

Use a dedicated cryptographic API directly for secrets such as passwords and authentication tokens. To generate random bytes for a token, use [Node.js `crypto.randomBytes()`](https://nodejs.org/api/crypto.html#cryptorandombytessize-callback) or [Web Crypto `crypto.getRandomValues()`](https://www.w3.org/TR/webcrypto/#Crypto-method-getRandomValues).

No runtime dependencies. TypeScript declarations included.

**[View full API documentation](docs/API.md)**

## Contents

- [Installation](#installation)
- [Usage](#usage)
- [Common tasks](#common-tasks)
- [API summary](#api-summary)
- [Behaviour](#behaviour)
- [TypeScript](#typescript)
- [Performance](#performance)
- [Migration](#migration)
- [Development](#development)
- [Further reading](#further-reading)
- [Licence](#licence)

## Installation

Using npm:

```sh
npm install go-random
```

Using Yarn:

```sh
yarn add go-random
```

### Runtime support

<!-- prettier-ignore -->
| Environment | Requirement |
| --- | --- |
| CommonJS root and function subpaths | Node.js 8.0.0 or later. |
| Native ES modules | Node.js 14.0.0 or later, or Node.js 12.17.0+ within 12.x. |
| Browser | ES2017 syntax and standard built-ins, including `Math.clz32`, `Number.isSafeInteger`, `String.prototype.repeat` and `Array.from` for iterable inputs. Use the standalone UMD bundle, or a browser with native module support and the `es/` directory served intact. |

`Symbol` and its `iterator` member are optional for loading and for arrays, Unicode strings, array-like inputs and ordinary records. Map/Set constructors are not used internally; supplied instances are consumed through their iterator protocol when available. Without that protocol, the normal array-like/record fallbacks apply, and unsupported instances behave as empty collections. The UMD global falls back to the script global when `globalThis` is absent or `null`. See [collection capabilities](docs/API.md#collection-capabilities) for the results and errors.

Capability-absence tests cover partial environments; they do not establish historical-browser compatibility. The browser release checks run in current Chrome, Chromium, Firefox and WebKit.

CommonJS function subpaths work on every supported Node.js version, including Node.js 8. The legacy `src/` function paths remain available. The source checkout is private; build `package/` or install a verified tarball for a consumer package.

## Usage

### ES modules

Use named imports to call functions directly. Each name identifies the export
your app uses, which helps bundlers remove unused code through tree shaking.

<!-- prettier-ignore -->
```javascript
import { randBool, randInt, randPick, randSample } from "go-random";

randBool();                      // => true or false
randInt(3);                      // => an integer between 0 and 3
randInt(1, 3);                   // => an integer between 1 and 3
randPick(["a", "b", "c"]);       // => "a", "b" or "c"
randSample(["a", "b", "c"], 2);  // => two entries, without replacement
```

[`randSample`](docs/API.md#randsamplecollection-count-random) selects distinct positions. If the input contains duplicate values, the result can too.

Use the default import to call methods on one object. The object references all
public functions, so a bundler may include code for methods you never call.

<!-- prettier-ignore -->
```javascript
import rand from "go-random";

rand.bool();                     // => true or false
rand.int(1, 6);                  // => an integer between 1 and 6
rand.pick(["a", "b"]);           // => "a" or "b"
```

The CommonJS export object and browser `goRandom` global expose the same short methods. See [namespace aliases](docs/API.md#namespace-aliases).

### CommonJS

<!-- prettier-ignore -->
```javascript
const { randInt, randPick, randSample } = require("go-random");

randInt(3);                      // => an integer between 0 and 3
randInt(1, 3);                   // => an integer between 1 and 3
randPick(["a", "b", "c"]);       // => "a", "b" or "c"
randSample(["a", "b", "c"], 2);  // => two entries, without replacement
```

### Function subpaths

Use a focused import when you only need one function and want to load just that
function and its dependencies. Each subpath starts at the function's own
module, so it also limits what you load when running without a bundler. Use
the canonical function name in the path.

<!-- prettier-ignore -->
```javascript
import { randBool } from "go-random/randBool";

randBool();                    // => true or false
```

<!-- prettier-ignore -->
```javascript
const randBool = require("go-random/randBool");

randBool();                    // => true or false
```

Root and subpath imports refer to the same functions. See [TypeScript](#typescript) for module-resolution requirements.

ES module subpaths also support default imports such as `import randBool from "go-random/randBool"`.
CommonJS subpaths return the function directly. The legacy `go-random/src/randBool.js` path remains available. Private helpers are unsupported implementation details.

### Browser

Load Go Random from jsDelivr or host a bundle yourself:

- [Minified bundle](https://cdn.jsdelivr.net/npm/go-random@2.0.0/dist/go-random.min.js)
- [Readable bundle](https://cdn.jsdelivr.net/npm/go-random@2.0.0/dist/go-random.js)

Both bundles expose [`goRandom`](docs/API.md#namespace-aliases) when loaded with a script tag.

<!-- prettier-ignore -->
```html
<script src="https://cdn.jsdelivr.net/npm/go-random@2.0.0/dist/go-random.min.js"></script>
<script>
  const { randInt, randPick, randSample } = goRandom;

  randInt(3);                      // => an integer between 0 and 3
  randInt(1, 3);                   // => an integer between 1 and 3
  randPick(["a", "b", "c"]);       // => "a", "b" or "c"
  randSample(["a", "b", "c"], 2);  // => two entries, without replacement
</script>
```

Both bundles are included under `dist/` in the npm package and support CommonJS and AMD loaders. Both bundles include source maps to the original authored modules.

For native browser modules, serve the `es` directory with its structure intact.

```html
<script type="module">
  import { randInt } from './es/index.js';

  console.log(randInt(1, 6));
</script>
```

## Common tasks

<!-- prettier-ignore -->
| Task | API |
| --- | --- |
| [Repeat weighted selections](#repeat-weighted-selections) | [`createPicker`](docs/API.md#createpickercollection-ratios-random) |
| [Shuffle a playlist](#shuffle-a-playlist) | [`randShuffle`](docs/API.md#randshufflecollection-random), [`randShuffleInPlace`](docs/API.md#randshuffleinplaceitems-random) |
| [Control randomness in tests](#control-randomness-in-tests) | [`createRandom`](docs/API.md#createrandomsource), [`randInt`](docs/API.md#randintmin-max-random), [`randPick`](docs/API.md#randpickcollection-ratios-random) |

### Repeat weighted selections

Preprocess the same options and weights once with [`createPicker`](docs/API.md#createpickercollection-ratios-random). Each call makes a fresh draw, so repeated rewards are allowed.

<!-- prettier-ignore -->
```javascript
import { createPicker } from "go-random";

const pickReward = createPicker(
  ["common", "uncommon", "rare"],
  [80, 18, 2]
);

pickReward();                  // => "common", "uncommon" or "rare"
pickReward();                  // => "common", "uncommon" or "rare"
```

The item and weight arrays are shallow-snapshotted. Recreate the picker to adopt array edits; see the [snapshot rules and examples](docs/API.md#createpickercollection-ratios-random).

### Shuffle a playlist

Use [`randShuffle`](docs/API.md#randshufflecollection-random) to build a playback queue while preserving the saved playlist order. To reshuffle a writable queue that other code already uses, call [`randShuffleInPlace`](docs/API.md#randshuffleinplaceitems-random). Any view holding that same array sees the updated order.

<!-- prettier-ignore -->
```javascript
import { randShuffle, randShuffleInPlace } from "go-random";

const playlist = ["Intro", "Main", "Encore"];
const queue = randShuffle(playlist);
queue === playlist;                        // => false
playlist.join(", ");                       // => "Intro, Main, Encore"

const queueView = queue;
randShuffleInPlace(queue) === queueView;   // => true
```

### Control randomness in tests

Bind a controlled callback with [`createRandom`](docs/API.md#createrandomsource) for repeatable boundary tests across several operations. Use this constant source for tests.

<!-- prettier-ignore -->
```javascript
import { createRandom } from "go-random";

const source = () => 0;
const rand = createRandom(source);

rand.int(1, 6);                // => 1
rand.pick(["a", "b"]);         // => "a"
```

See the [random-source contract](docs/API.md#random-sources) for callback requirements and the limits of repeatability across library upgrades.

## API summary

See the **[full API documentation](docs/API.md)** for parameters, return values, errors and examples.

[Random generation](#random-generation) · [Collection selection](#collection-selection) · [Shuffling and sampling](#shuffling-and-sampling) · [Reusable picker](#reusable-picker) · [Random generator methods](#random-generator-methods) · [String constants](#string-constants)

<!-- prettier-ignore-start -->

### Random generation

| API | Description | Returns |
| --- | --- | --- |
| [`randBool(random?)`](docs/API.md#randboolrandom) | Generates a random boolean value. | **`boolean`**<br><br>`true` for a source draw of at least `0.5`; otherwise `false`. |
| [`randChance(probability, random?)`](docs/API.md#randchanceprobability-random) | Generates a random boolean with the supplied probability of `true`. | **`boolean`**<br><br>`true` for probability `1` or a source draw below the probability; otherwise `false`. |
| [`randInt(max?)`](docs/API.md#randintmin-max-random) | Generates a random safe integer within inclusive bounds. With one argument, the interval runs between zero and `max`. | **`number`**<br><br>A randomly selected safe integer between zero and `max`, inclusive. |
| [`randInt(min?, max?, random?)`](docs/API.md#randintmin-max-random) | Generates a random safe integer within inclusive bounds. | **`number`**<br><br>A randomly selected safe integer within the inclusive bounds. |
| [`randFloat(max?)`](docs/API.md#randfloatmin-max-decimalplaces-random) | Generates a finite random number within inclusive bounds, optionally at a decimal precision. With one argument, the interval runs between zero and `max`. | **`number`**<br><br>A randomly selected finite number between zero and `max`, inclusive. |
| [`randFloat(min?, max?, decimalPlaces?, random?)`](docs/API.md#randfloatmin-max-decimalplaces-random) | Generates a finite random number within inclusive bounds, optionally at a decimal precision. | **`number`**<br><br>A randomly selected finite number within the bounds, on a permitted decimal step when precision is supplied. |
| [`randStr(length?, chars?, random?)`](docs/API.md#randstrlength-chars-random) | Generates a random string from characters or tokens, with length measured in Unicode code points. | **`string`**<br><br>The generated string, or `""` for zero length or no usable alphabet. |
| [`randDate(max?)`](docs/API.md#randdatemin-max-random) | Generates a new random `Date` within inclusive timestamp bounds. With one argument, the interval runs between the Unix epoch and `max`. | **`Date`**<br><br>A new valid `Date` between the Unix epoch and `max`, inclusive. |
| [`randDate(min?, max?, random?)`](docs/API.md#randdatemin-max-random) | Generates a new random `Date` within inclusive timestamp bounds. | **`Date`**<br><br>A new valid `Date` within the inclusive timestamp bounds. |

### Collection selection

| API | Description | Returns |
| --- | --- | --- |
| [`randIndex(collection?, ratios?, random?)`](docs/API.md#randindexcollection-ratios-random) | Selects a random zero-based position in a collection, optionally using weights. | **`number`**<br><br>The selected zero-based position, or `-1` when nothing is selectable. |
| [`randPick(collection?, ratios?, random?)`](docs/API.md#randpickcollection-ratios-random) | Selects a random item from a collection, optionally using weights. | **[`CollectionItem<C> \| undefined`](docs/API.md#collectionitemc)**<br><br>The selected item, or `undefined` when nothing is selectable; an index with no own or inherited value yields `undefined`. |
| [`createPicker(collection?, ratios?, random?)`](docs/API.md#createpickercollection-ratios-random) | Creates a reusable function that selects random items from a shallow snapshot of a collection and its weights. | **`Function`** — [`() => CollectionItem<C> \| undefined`](docs/API.md#collectionitemc)<br><br>A reusable zero-argument picker that returns a selected item, or `undefined` when nothing is selectable or an indexed position has no value. |

### Shuffling and sampling

| API | Description | Returns |
| --- | --- | --- |
| [`randShuffle(collection?, random?)`](docs/API.md#randshufflecollection-random) | Creates a new array containing a collection's entries in random order. | **[`CollectionItem<C>[]`](docs/API.md#collectionitemc)**<br><br>A new array containing the input entries in shuffled order. |
| [`randShuffleInPlace(items, random?)`](docs/API.md#randshuffleinplaceitems-random) | Shuffles a writable array in place and returns the same array. | **`(T \| undefined)[]`**<br><br>The supplied array, with its entries shuffled in place. |
| [`randSample(collection, count, random?)`](docs/API.md#randsamplecollection-count-random) | Selects entries from `count` distinct collection positions without replacement. | **[`CollectionItem<C>[]`](docs/API.md#collectionitemc)**<br><br>A new dense array of exactly `count` entries selected from distinct positions. |

### Reusable picker

| API | Description | Returns |
| --- | --- | --- |
| [`picker()`](docs/API.md#picker) | Selects a random item from the picker's stored collection and weights. | **[`CollectionItem<C> \| undefined`](docs/API.md#collectionitemc)**<br><br>The selected item, or `undefined` when nothing is selectable; an index with no own or inherited value yields `undefined`. |

### Random generator methods

| API | Description | Returns |
| --- | --- | --- |
| [`createRandom(source?)`](docs/API.md#createrandomsource) | Creates a generator whose methods share a [`RandomSource`](docs/API.md#random-sources) callback. If you omit `source`, the generator uses `Math.random`. | **[`Random`](docs/API.md#random)**<br><br>A generator object with the methods below. |

Call a method on the generator, or pass the source callback directly to a standalone function.

```javascript
const source = () => 0.75;
const rand = createRandom(source);

rand.bool();                   // => true
randBool(source);              // => true
```

Each generator method uses the source captured by `createRandom()`. The second
column links to the corresponding standalone function's documentation.

| Generator method | Standalone function reference |
| --- | --- |
| `rand.bool()` | [`randBool(random?)`](docs/API.md#randboolrandom) |
| `rand.int(max?)` | [`randInt(max?)`](docs/API.md#randintmin-max-random) |
| `rand.int(min?, max?)` | [`randInt(min?, max?, random?)`](docs/API.md#randintmin-max-random) |
| `rand.float(max?)` | [`randFloat(max?)`](docs/API.md#randfloatmin-max-decimalplaces-random) |
| `rand.float(min?, max?, decimalPlaces?)` | [`randFloat(min?, max?, decimalPlaces?, random?)`](docs/API.md#randfloatmin-max-decimalplaces-random) |
| `rand.string(length?, chars?)` | [`randStr(length?, chars?, random?)`](docs/API.md#randstrlength-chars-random) |
| `rand.date(max?)` | [`randDate(max?)`](docs/API.md#randdatemin-max-random) |
| `rand.date(min?, max?)` | [`randDate(min?, max?, random?)`](docs/API.md#randdatemin-max-random) |
| `rand.index(collection?, ratios?)` | [`randIndex(collection?, ratios?, random?)`](docs/API.md#randindexcollection-ratios-random) |
| `rand.pick(collection?, ratios?)` | [`randPick(collection?, ratios?, random?)`](docs/API.md#randpickcollection-ratios-random) |
| `rand.createPicker(collection?, ratios?)` | [`createPicker(collection?, ratios?, random?)`](docs/API.md#createpickercollection-ratios-random) |
| `rand.shuffle(collection?)` | [`randShuffle(collection?, random?)`](docs/API.md#randshufflecollection-random) |
| `rand.shuffleInPlace(items)` | [`randShuffleInPlace(items, random?)`](docs/API.md#randshuffleinplaceitems-random) |
| `rand.sample(collection, count)` | [`randSample(collection, count, random?)`](docs/API.md#randsamplecollection-count-random) |
| `rand.chance(probability)` | [`randChance(probability, random?)`](docs/API.md#randchanceprobability-random) |

### String constants

| API | Description | Returns |
| --- | --- | --- |
| [`DEFAULT_STRING_LENGTH`](docs/API.md#default_string_length) | The default string length: `8` Unicode code points.<br><br>Also available as [`randStr.DEFAULT_STRING_LENGTH`](docs/API.md#default_string_length). | — |
| [`DEFAULT_STRING_CHARS`](docs/API.md#default_string_chars) | The default string alphabet: the 62 ASCII digits and lowercase and uppercase letters.<br><br>Also available as [`randStr.DEFAULT_STRING_CHARS`](docs/API.md#default_string_chars). | — |
| [`MAX_STRING_LENGTH`](docs/API.md#max_string_length) | The maximum generated string length: `1,000,000` Unicode code points.<br><br>Also available as [`randStr.MAX_STRING_LENGTH`](docs/API.md#max_string_length). | — |

`C` is the collection type and `T` an array element type. [`CollectionItem<C>`](docs/API.md#collectionitemc) includes `undefined` when general arrays or array-like inputs may have holes. Constants provide their exported value; see [TypeScript](docs/API.md#typescript).

[`NumericInput`](docs/API.md#numericinput) accepts declared numeric/coercible values; [`DateInput`](docs/API.md#dateinput) accepts `Date`, `number`, `string`, `boolean`, `null` or `undefined` values. [`Alphabet`](docs/API.md#alphabet) is a string, readonly string array or `null`. [`RandomSource`](docs/API.md#random-sources) is `() => number`; [`WeightsFor<C>`](docs/API.md#weightsforc) accepts numeric weights for the applicable collection form. Runtime validation and coercion rules are documented with each API.

<!-- prettier-ignore-end -->

## Behaviour

### Collections and weights

Arrays read indexed properties, including inherited values. Positions with no own or inherited value produce `undefined`. Strings use Unicode code points; a `Map` yields `[key, value]` entry pairs. Other finite iterables are consumed and materialised. Inputs must remain unchanged during a call; infinite iterables and callbacks that never return have no built-in work budget. Accessor, iterator and conversion errors propagate.

Array weights must match the item count. Named weights apply to ordinary records. Only positive numbers and genuine boxed `Number` values are eligible; positive infinities take precedence, and excluded weights can leave no selectable item. Floating-point precision can lose very small relative weights. See [collections and weights](docs/API.md#collections-and-weights).

### Random sources

The default source is `Math.random`. Callbacks receive no arguments or receiver; bind a method first if it needs `this`, or pass a closure. Custom sources must return primitive finite numbers in `[0, 1)`; invalid types or ranges throw, and source exceptions propagate. Some empty, singleton or endpoint results need no draw. Integer sampling can make repeated draws and throws after 128 rejected candidates. Exact sequences and draw counts are not upgrade contracts.

A custom source can draw from a cryptographic generator. Go Random does not assess the source's cryptographic strength or guarantee that sampled results are suitable for security-sensitive use. See [random sources](docs/API.md#random-sources) for the callback contract.

### Namespace aliases

The default ES module import, CommonJS export object, browser `goRandom` global and objects returned by [`createRandom()`](docs/API.md#createrandomsource) expose short names such as [`int`](docs/API.md#randintmin-max-random), [`pick`](docs/API.md#randpickcollection-ratios-random) and [`shuffle`](docs/API.md#randshufflecollection-random). Use canonical names such as [`randInt`](docs/API.md#randintmin-max-random) for named root imports and function subpaths. See [namespace aliases](docs/API.md#namespace-aliases) for the complete mapping.

## TypeScript

TypeScript declarations are included; no separate `@types` package is required.

Collection calls infer item types; general arrays and array-like inputs include possible `undefined` holes. Guard results before use.

Consumer declarations support TypeScript 4.8 or later (minimum checks use 4.8.4). Use `Node16`, `NodeNext` or `Bundler` module resolution for native ESM imports. Physical CommonJS entries and declarations also support focused imports with legacy `node`/`node10` resolution; default-import interop follows your TypeScript settings.

For mixed `import`/`require` projects using `module: "preserve"` with `moduleResolution: "bundler"`, TypeScript 5.4.2 has a file-order-dependent resolver bug. Use TypeScript 5.8.3 or later for that configuration; the 5.4.2 checks pass with Node16/NodeNext and ESM-only Bundler projects.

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

Typed consumers use the root or focused function imports; standalone UMD files and the browser global have no declaration entry. [`RandomSource`](docs/API.md#random-sources) rejects an explicitly required receiver; bind or wrap such methods before passing them.

Broad `unknown` or `object` inputs retain conservative types. Fixed tuples keep known slots. Runtime validation still applies, and types cannot describe undisclosed properties or concurrent mutation. See [TypeScript details](docs/API.md#typescript) for structural strings, iterators, enums and in-place array limitations.

## Performance

Unweighted array selection takes expected O(1) time. One-off weighted selection takes O(n) overall; use [`createPicker`](docs/API.md#createpickercollection-ratios-random) to preprocess repeated draws. Other supported collections are materialised for selection; convert a reused large iterable or array-like input once outside a hot loop. Weight arithmetic uses floating-point numbers, so very small weights relative to large ones can be lost to precision. From a source checkout, run `npm run benchmark` or `npm run benchmark:features` to measure current workloads.

## Migration

When upgrading from the published 1.0.3 package to 2.0.0:

- Use finite bounds with [`randInt`](docs/API.md#randintmin-max-random) and [`randFloat`](docs/API.md#randfloatmin-max-decimalplaces-random). For integer generation, the inward-rounded endpoints must be safe and contain at least one integer.
- Treat fixed-precision [`randFloat`](docs/API.md#randfloatmin-max-decimalplaces-random) results as numbers. Use `toFixed()` for display text and supply an interval containing a valid decimal tick.
- Match array weights to item counts in [`randIndex`](docs/API.md#randindexcollection-ratios-random) and [`randPick`](docs/API.md#randpickcollection-ratios-random). Use named weights only for ordinary records and remove extra weight keys.
- [`randStr`](docs/API.md#randstrlength-chars-random) now counts Unicode code points, rejects lone surrogates and caps output at 1,000,000 code points. Convert boxed alphabets to primitive strings and other array-like alphabets to string-token arrays; see the [alphabet conversion steps](docs/migration.md#additional-input-changes-from-103).
- Non-array, non-text collections now use callable iterators before indexed or record data. Use integral array-like lengths and copy indexed values into arrays to retain indexed selection; see the [collection input migration steps](docs/migration.md#additional-input-changes-from-103).
- Update seeded-output and draw-count expectations: the random mapping algorithms changed, so 1.0.3's mocked or seeded sequences are not preserved.
- Replace private deep imports with [public root/function subpaths](#function-subpaths) and check [format-specific runtime support](#runtime-support).
- Update script-tag code from `Random` to [`goRandom`](docs/migration.md#browser-global).
- Check TypeScript callers against the bundled declarations, guarding possible `undefined` slots and narrowing iterator fallback values. See the [TypeScript upgrade notes](docs/migration.md#using-bundled-typescript-declarations).

See the [1.0.3 upgrade guide](docs/migration.md) for detailed rules and conversion examples, and the [changelog](CHANGELOG.md) for other changes.

## Development

Use npm for development. Contributor tools require Node.js **22.16.0 or later, excluding Node.js 23**. This requirement is separate from [consumer runtime support](#runtime-support). Contributor checks use TypeScript 5.8.3.

```sh
npm ci
npm run docs
npm run build
npm test
```

Edit `scripts/README.template.md` and `scripts/API.template.md`. `npm run docs` regenerates `README.md` and `docs/API.md`, sharing the API summary, metadata and navigation. `npm run build` also regenerates these documents and assembles the consumer package under `package/`, including browser bundles in `package/dist/` and declarations. Use `npm run docs` for documentation-only updates.

Run the standard verification gate:

```sh
npm run verify
```

`npm run verify` checks lint, formatting, generated documentation, executable examples, source coverage, declarations, build recovery, tooling, bundles, modules, mutations, release machinery and an installed package against one tarball. For the complete gate, set `NODE8_BIN` to Node.js 8.0.0 and run `npm run verify:all`; it adds real Chrome plus Chromium, Firefox and WebKit checks, including the packaged browser examples. Reuse a retained archive with `npm run verify -- --tarball /path/to/package.tgz`; verification compares it with a fresh complete build of the current checkout. Install the managed test browsers with `npx playwright install chromium firefox webkit`. See the [development guide](https://github.com/fishgoldworks/go-random/blob/HEAD/CONTRIBUTING.md) for exact-runtime and browser setup, local installation, build design and release procedures.

The coverage badge measures executable source-line coverage. The documentation badge measures public API reference coverage. It checks reference sections for all 13 public functions and 3 constants, plus 11 aliases and factory methods. Neither badge guarantees correctness for every input. See the [test coverage map](https://github.com/fishgoldworks/go-random/blob/HEAD/docs/test-coverage.md) for the contracts and checks behind these figures.

## Further reading

- [Full API documentation](docs/API.md): signatures, parameters, examples and behavioural contracts.
- [Changelog](CHANGELOG.md): release changes.
- [Migration guide](docs/migration.md): changes for callers upgrading from v1.
- [Development guide](https://github.com/fishgoldworks/go-random/blob/HEAD/CONTRIBUTING.md): build design, commands, benchmarks and release checks.
- [Test coverage map](https://github.com/fishgoldworks/go-random/blob/HEAD/docs/test-coverage.md): tested contracts and validation limits.

The npm package contains runtime files, declarations, browser bundles and consumer
documentation, including `README.md` and `docs/API.md`. Tests, benchmarks, scripts and maintainer guides stay in the source
repository.

## Licence

Licensed under the [MIT licence](LICENSE.md).
