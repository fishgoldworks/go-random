# Migration to 2.0.0

See [current runtime support](README.md#runtime-support) for compatibility requirements.

Version 2 changes accepted inputs and results. Review the changes below before
upgrading existing callers.

## Existing API behaviour changes from 1.x

| Area                   | New contract / migration action                                                                                                                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Numeric bounds         | Finite numeric coercion is retained, as is reversed-bound handling. Infinities throw instead of being clamped; integer endpoints must be safe integers. Empty inward-rounded integer intervals throw. Validate/correct caller inputs.                                                     |
| Fixed-precision floats | Returns a Number; selects in-range decimal ticks. Format trailing zeros at the call site with `toFixed()`. Intervals without a valid tick throw. Precision is an integer 0..100; scaled bounds must be safe. No default precision of two is introduced.                                   |
| Integer mapping        | Wide integer ranges no longer assume one float draw supplies 53 usable bits. Algorithms and draw counts change; previously seeded/mocked sequences are not preserved.                                                                                                                     |
| Weight alignment       | Array weights must exactly match the item count. Record weights may omit keys (zero weight), but extra keys and named weights on non-record inputs throw.                                                                                                                                 |
| Weight selection       | A zero draw can select the first positive bucket. No selected index can come solely from an extra weight. Non-positive/non-numeric weights remain excluded; positive infinities retain precedence.                                                                                        |
| Iterables/records      | Generators are consumed once; iterable ordinary objects, cross-realm and null-prototype inputs work. Maps produce entry pairs. Ordinary records use own enumerable string keys.                                                                                                           |
| Unicode                | String lengths and string collection positions count code points, not UTF-16 code units. Primitive and genuine boxed string collections both reject lone surrogates; boxed wrappers use intrinsic text, ignoring conversion/iterator/tag overrides. Grapheme clusters are not the unit.   |
| String limits          | Finite non-negative integral length and a 1,000,000-code-point output cap. Empty alphabet tokens cannot loop forever. Uppercase H is restored in the default alphabet.                                                                                                                    |
| Exports                | Root CJS/ESM and named public-function subpaths are explicit. `src/<publicFunction>.js` aliases remain. Private helpers and other undeclared deep imports are unsupported; runtimes that honour package exports block them.                                                               |
| Runtime support        | Consumer requirements depend on the import format; see [Runtime support](README.md#runtime-support) for CommonJS, ESM, public subpaths and browsers. Contributor tools have a separate minimum in [Development](README.md#development). No new support floor is introduced by this guide. |

## Type safety and diagnostics

Unknown and broadly typed object collections now produce `unknown` items rather
than `never`. Narrow those inputs before assigning sampled values to concrete types.
Known collection inference is retained. Invalid-date diagnostics do not convert an
input a second time; original conversion exceptions still propagate unchanged.

### Additional TypeScript corrections

Numeric enum record results include reverse-mapping strings. To select only enum
members, pass an explicit member array. Optional or union-valued iterator methods
include both yielded values and the record/array-like fallback result types.
Arrays retain indexed semantics even with custom iterator methods.

General arrays and array-likes may contain holes, so their `randShuffle` and
`randSample` element types now include `undefined`. Fixed tuples preserve their
known slot types. The `randShuffleInPlace` return type also includes `undefined`;
TypeScript cannot widen other existing aliases to a mutated array. Guard sampled
or shuffled values before using them as concrete items. This changes declarations,
not runtime behaviour, validation cost or input-copying policy.

## Newly added APIs

`createPicker`, `randShuffle`, `randShuffleInPlace`, `randSample`, `randChance`
and `createRandom` are additive. Full contracts and examples are in the [API reference](docs/API.md). The [README](README.md) provides a summary and starting examples. Types are included without rewriting JavaScript source.

`createPicker` takes a shallow snapshot and captures its source; recreate it to
adopt different item/weight arrays. `createRandom` binds the existing API without
global state, but does not itself implement a seeded PRNG. Sampling is without
replacement by position, not by value. Shuffle/sample are non-mutating by default;
only the explicitly named in-place function mutates.

New probability and count arguments are strict primitive numbers, unlike the
legacy numeric-bound coercions. There are no new `(max, random)` overloads: pass
explicit min/max bounds or use `createRandom(source)`.

## Concise namespace aliases

Use `import rand from "go-random"`, `const rand = require("go-random")` or
`const rand = createRandom(source)` for concise calls such as `rand.int(1, 6)`
and `rand.pick(["a", "b"])`. The longer methods remain supported and reference
the same functions: `rand.int === rand.randInt`. No caller migration is required.

Canonical named imports such as `randInt` and subpaths such as
`go-random/randInt` remain unchanged. Short aliases are namespace properties;
`import * as rand` exposes module exports and does not expose `rand.int`.
See the [alias mapping](docs/API.md#namespace-aliases) for all supported names.

## Type precision for String-shaped inputs

Genuine boxed strings use their intrinsic text, ignoring iterator overrides. A
structural String-shaped input can also be an ordinary iterable object, so its
inferred item type includes both possible text and iterator values. A numeric
iterator override alone no longer guarantees number-only results. Narrow using
`typeof` before accessing number-specific or string-specific methods. Ordinary
arrays retain indexed dispatch. No new runtime overload or API function is added.
