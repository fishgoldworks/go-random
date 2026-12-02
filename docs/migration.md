# Migration to 2.0.0

See [current runtime support](../README.md#runtime-support) for compatibility requirements.

This guide covers upgrading from the published 1.0.3 package to 2.0.0. Version 2 changes accepted inputs and results. Review the changes below before upgrading existing callers.

## Changes to review

- Use finite bounds with [`randInt`](API.md#randintmin-max-random) and [`randFloat`](API.md#randfloatmin-max-decimalplaces-random); integer generation requires safe inward-rounded endpoints and a non-empty interval. See the [numeric-bound changes in the behaviour table](#existing-api-behaviour-changes-from-1x).
- Handle fixed-precision [`randFloat`](API.md#randfloatmin-max-decimalplaces-random) results as numbers and format display text with `toFixed()`. Check the [decimal-tick requirements in the behaviour table](#existing-api-behaviour-changes-from-1x).
- Match array weights to item counts, restrict named weights to ordinary records and remove extra keys. See the [weight alignment and selection changes](#existing-api-behaviour-changes-from-1x).
- Adapt [`randStr`](API.md#randstrlength-chars-random) callers to code-point lengths, valid Unicode and the output cap described in the [string behaviour changes](#existing-api-behaviour-changes-from-1x). Replace boxed/array-like alphabets using the [alphabet conversion steps](#additional-input-changes-from-103).
- Use integral array-like lengths and account for iterator precedence outside arrays and text. Follow the [collection input migration steps](#additional-input-changes-from-103) to retain indexed selection.
- Update seeded-output and draw-count expectations for the [changed integer mapping](#existing-api-behaviour-changes-from-1x).
- Replace private deep imports with [public root/function subpaths](#concise-namespace-aliases), and check [format-specific runtime requirements](../README.md#runtime-support).
- Update script-tag code from `Random` to [`goRandom`](#browser-global).
- Check TypeScript callers for sparse slots and iterator fallback values using the [bundled-declaration upgrade guidance](#using-bundled-typescript-declarations).

## Browser global

When upgrading a script-tag integration from 1.0.3, replace `Random` with `goRandom`.
For example, call `goRandom.randInt(1, 6)` after loading either [2.0.0 browser bundle](../README.md#browser).

UMD loaders that provide only an `exports` object expose the library as `exports.goRandom`.
CommonJS and AMD loaders receive the library object directly.

## Existing API behaviour changes from 1.x

| Area                   | New contract / migration action                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Numeric bounds         | Finite numeric coercion is retained, as is reversed-bound handling. Infinities throw instead of being clamped; integer endpoints must be safe integers. Empty inward-rounded integer intervals throw. Validate/correct caller inputs.                                                                                                             |
| Fixed-precision floats | Always returns a number and selects in-range decimal ticks. In 1.0.3, supplying precision usually returned a string (equal bounds returned a number). Format text at the call site with `toFixed()`. Intervals without a valid tick throw. Precision is an integer 0..100; scaled bounds must be safe. No default precision of two is introduced. |
| Integer mapping        | Wide integer ranges no longer assume one float draw supplies 53 usable bits. Algorithms and draw counts change; previously seeded/mocked sequences are not preserved.                                                                                                                                                                             |
| Weight alignment       | Array weights must exactly match the item count. Record weights may omit keys (zero weight), but extra keys and named weights on non-record inputs throw.                                                                                                                                                                                         |
| Weight selection       | A zero draw can select the first positive bucket. No selected index can come solely from an extra weight. Non-positive/non-numeric weights remain excluded; positive infinities retain precedence.                                                                                                                                                |
| Iterables/records      | Generators are consumed once; iterable ordinary objects, cross-realm and null-prototype inputs work. Maps produce entry pairs. Ordinary records use own enumerable string keys.                                                                                                                                                                   |
| Unicode                | String lengths and string collection positions count code points, not UTF-16 code units. Primitive and genuine boxed string collections both reject lone surrogates; boxed wrappers use intrinsic text, ignoring conversion/iterator/tag overrides. Grapheme clusters are not the unit.                                                           |
| String limits          | Finite non-negative integral length and a 1,000,000-code-point output cap. Empty alphabet tokens cannot loop forever. Uppercase H is restored in the default alphabet.                                                                                                                                                                            |
| Exports                | Root CJS/ESM and named public-function subpaths are explicit. `src/<publicFunction>.js` aliases remain. Private helpers and other undeclared deep imports are unsupported; runtimes that honour package exports block them.                                                                                                                       |
| Runtime support        | Consumer requirements depend on the import format; see [Runtime support](../README.md#runtime-support) for CommonJS, ESM, public subpaths and browsers. Contributor tools have a separate minimum in [Development](../README.md#development).                                                                                                     |

## Additional input changes from 1.0.3

- [`randStr`](API.md#randstrlength-chars-random) accepts a primitive string, an array of primitive string tokens or
  `null`. For positive output lengths, boxed strings and other array-like
  alphabets now throw `TypeError`. Convert a boxed string with
  `String.prototype.valueOf.call(alphabet)`. For other array-like alphabets,
  copy the indexed entries with
  `Array.from({ length: alphabet.length }, (_, index) => alphabet[index])`
  and validate that each entry is a string before calling. This preserves
  the old indexed reads even when the alphabet has a custom iterator.
- Collection array-like lengths must be integral numbers from `0` to `4294967295`.
  Fractional lengths that 1.0.3 truncated now throw `RangeError`. Validate and
  normalise the length explicitly, or materialise the input with `Array.from`.
- Outside ordinary arrays and boxed text, a callable iterator now takes precedence
  over numeric array-like lengths and record properties. To retain indexed
  selection from a mixed-protocol object, pass an array you construct from its
  indexed properties, for example
  `Array.from({ length: input.length }, (_, index) => input[index])`.

## Using bundled TypeScript declarations

Version 2 includes TypeScript declarations; the published 1.0.3 package did not
ship them. Replace local declarations where appropriate and check existing callers
against the bundled contracts.

Unknown and broadly typed object collections produce `unknown` items. Narrow those
inputs before assigning sampled values to concrete types. Numeric enum records
include reverse-mapping strings; pass an explicit member array to select only
members. Iterator collections include both yielded values and exposed indexed
or record fallback types. This includes Map and Set interfaces, which can
also describe ordinary objects whose own properties are read when iteration
is unavailable. Narrow the result, or materialise a known iterable into an array
when iteration is available. Arrays retain indexed semantics even with custom
iterator methods.

General arrays and array-likes may contain holes, so [`randShuffle`](API.md#randshufflecollection-random) and [`randSample`](API.md#randsamplecollection-count-random)
element types include `undefined`. Fixed tuples preserve their known slot types.
The [`randShuffleInPlace`](API.md#randshuffleinplaceitems-random) return type also includes `undefined`; TypeScript cannot
widen other existing aliases to a mutated array. Guard sampled or shuffled values
before using them as concrete items.

Genuine boxed strings use their intrinsic text, ignoring iterator overrides. A
structural String-shaped input can also be an ordinary iterable object, so its
inferred item type includes both possible text and iterator values. Narrow using
`typeof` before accessing number-specific or string-specific methods.

## Newly added APIs

[`createPicker`](API.md#createpickercollection-ratios-random), [`randShuffle`](API.md#randshufflecollection-random), [`randShuffleInPlace`](API.md#randshuffleinplaceitems-random), [`randSample`](API.md#randsamplecollection-count-random), [`randChance`](API.md#randchanceprobability-random)
and [`createRandom`](API.md#createrandomrandom) are additive. Full contracts and examples are in the [full API documentation](API.md). See the [API summary](../README.md#api-summary) and [usage examples](../README.md#usage) in the README. Types are included without rewriting JavaScript source.

[`createPicker`](API.md#createpickercollection-ratios-random) takes a shallow snapshot and captures its source; recreate it to
adopt different item/weight arrays. [`createRandom`](API.md#createrandomrandom) binds the existing API without
global state, but does not itself implement a seeded PRNG. Sampling is without
replacement by position, not by value. Shuffle/sample are non-mutating by default;
only the explicitly named in-place function mutates.

New probability and count arguments are strict primitive numbers, unlike the
legacy numeric-bound coercions. There are no new `(max, random)` overloads: pass
explicit min/max bounds or use [`createRandom(source)`](API.md#createrandomrandom).

## Concise namespace aliases

Use `import rand from "go-random"`, `const rand = require("go-random")` or
`const rand = createRandom(source)` for concise calls such as `rand.int(1, 6)`
and `rand.pick(["a", "b"])`. The longer methods remain supported and reference
the same functions: `rand.int === rand.randInt`. No caller migration is required.

Canonical named imports such as [`randInt`](API.md#randintmin-max-random) remain available. Version 2 adds focused
function subpaths such as `go-random/randInt`, and the existing
`go-random/src/randInt.js` paths remain supported. Use the default import shown above for short methods such as
[`rand.int`](API.md#randintmin-max-random) in ES modules. A namespace import such as `import * as rand` exposes
the canonical named exports as properties, such as `rand.randInt`.
See the [alias mapping](API.md#namespace-aliases) for all supported names.
