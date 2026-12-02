# Public black-box test scenarios

The Node suite imports the public entry through `test/helpers/helpers.js`.
`GO_RANDOM_ENTRY` selects an alternative built or installed entry. Public contract tests do not import `src/utils`, assert private names or
reimplement the sampler's private bit selection. One internal-only numeric
diagnostic test is explicitly identified below. Timing assertions are not unit tests.

## Contract matrix

| Area             | Distinct scenario classes                                                                                                                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package          | Export names/constants, identity/metadata/lock consistency, installed root CJS/ESM, public subpaths, private encapsulation, deterministic complete assembly, stale-entry removal, root pack guard and failure recovery.                                                     |
| Numeric bounds   | Defaults, one/two bounds, reversed/equal/fractional/empty ranges, coercion/throwing conversions, NaN/infinite/unsafe values, integer bit-boundaries, full signed safe range, parity and inclusive endpoints.                                                                |
| Floats           | Type stability, unformatted finite extremes/subnormals/adjacent values, decimal grids/empty grids/singletons, 0..100 precision, unsafe shifted bounds, independent decimal membership checks.                                                                               |
| Dates            | Epoch/current-time defaults, timestamps/ISO/foreign Dates/coercion, reversed/equal/full timestamp range, truncation, invalid dates, immutability.                                                                                                                           |
| Sources          | Default/explicit/captured sources, zeros/negative-zero/boundary draws, source type/result errors, NaN/infinities, exceptions, seeded repeatability, stuck rejection, no unnecessary draws.                                                                                  |
| Collections      | Frozen/foreign/ordinary/sparse arrays, strings/code points, records/null-prototype/foreign records, Set/Map/typed arrays/generators/iterable objects/functions, array-likes/arguments, unsupported/empty inputs.                                                            |
| Observable reads | Key order, no unselected array getter reads for picking, no element reads for array indices, iterator/getter single traversal, receiver binding, malformed iterator errors, source mutation snapshots, reference preservation.                                              |
| Weights          | Exact/short/long arrays, missing/extra named keys (including undefined), inherited/symbol/non-enumerable keys, boxed numbers, invalid/zero/negative/NaN/infinite/extreme weights, boundaries, zero exclusion, large populations.                                            |
| Strings          | Defaults/full alphabet/uppercase H, numeric lengths/zero/cap/excess, token multiplicity/empty tokens/multi-code-point truncation, all surrogate boundaries including U+10000/U+10FFFF, combining marks, readonly/foreign inputs, observable getters and errors.             |
| Reusable picker  | Constructor validation/no draw, single iteration/getter snapshots, later item/weight container mutations ignored, shallow object identity retained, sparse entries, named weight alignment, excluded weights, binary boundaries, invalid sources and 200k-item collections. |
| Shuffle          | Original unchanged, all entries retained with identity, permutations/seeded invariants, empty/singleton, collection varieties and sparse semantics.                                                                                                                         |
| In-place shuffle | Same array returned, writable-array requirement/frozen rejection, source errors/partial mutation, length/multiplicity preservation, deterministic permutation reachability.                                                                                                 |
| Sample           | Count zero/one/full/excess/negative/fractional/infinite/unsafe/wrong type; validation before collection reads; no replacement by position, duplicate values, membership/order/immutability, collection varieties.                                                           |
| Probability      | Strict type/domain, endpoints with no draw, exact p boundary, monotonic comparisons, source validation and exceptions.                                                                                                                                                      |
| Source facade    | Full methods, preserved no/one/two-argument defaults, detached calls, explicit/captured default source, shared versus separate caller state, lazy draw errors, bound pickers.                                                                                               |
| Type consumers   | CJS/ESM root and subpath imports, readonly/literal/record/Map inference, source-bound signatures, expected errors, private-helper encapsulation.                                                                                                                            |
| Documentation    | Executed JSDoc calls including expected errors, deterministic outcomes and representative collection forms.                                                                                                                                                                 |
| Distribution     | Same Node public suite for native ESM and readable/compact bundles; installed tarball replay; real Chrome and Chromium/Firefox/WebKit assertion matrices.                                                                                                                   |
| Build utilities  | Regex/division/template/string preservation, ASI, postfix and adjacent operators, accessor side effects, both browser map references, authored sources/content and composed original positions.                                                                             |

The same public suite is repeated against all four representations. Property
tests evaluate many inputs within one test. The browser fixture has its own
assertion matrix; it is not a port of every Node test. Current commands report
executed counts.

## What this does not establish

This does not enumerate every possible JavaScript object, Proxy, mutation pattern,
callback or floating-point input. Inputs must not mutate during a call and iterables
must be finite. User callbacks can themselves block. Deterministic mapping checks
do not certify a PRNG's statistical quality, cryptographic suitability or exact
cross-version sequence stability. High coverage does not remove these limitations.

Mutation testing is separate: selected implementation faults must be detected by
the same public tests; no white-box assertions are added to inflate a score.

`test/weighted-picker-contracts.test.js` distinguishes null-prototype callable
weight containers from ordinary and null-prototype records through index selection,
value selection and reusable pickers. Rejection precedes source draws; valid
ordinary and null-prototype weight records retain their selection behaviour.

## Input validation and broad types

`test/validation-regressions.test.js` covers invalid-date conversion counts and original
error identity; primitive/boxed/cross-realm/subclass/null-prototype strings; malformed
surrogates across root/factory methods; genuine wrapper overrides versus ordinary
collection entries; named weight rejection and empty/zero-count behaviour; seeded
wide signed integer diversity and reachable endpoint neighbours; normalised extreme
float interpolation and high-precision scaled endpoints. No private helper is imported.

`test/types/broad-input.cts` and `.mts` require unsafe assignments to be rejected,
cover unknown/object/open/keyless shapes and unions, check direct/subpath/bound APIs,
and retain inference tests for known collections. They compile against the installed
package as well as the repository package. `test/release/release-version.test.js`
executes the actual module verifier against isolated alternate-version fixtures.
These tooling/type fixtures are separate from the runtime black-box suite.

## Random-source receiver declarations

`test/types/random-source-receiver.cts` and `.mts` reject explicitly required
object, primitive and null receivers, required positional arguments, boxed draws
and async sources. Positive controls cover contextual `this: undefined`, ordinary
functions, arrows, void/unknown receivers, native Math.random and bound methods.
All canonical and focused callbacks, aliases, both factories and detached returned
functions are exercised. Standalone UMD imports remain explicitly untyped.
`default-import.cts` executes valid receiver-free and bound callbacks after emitting
CommonJS and ESM; both type runners use ES2017 libraries without ambient packages.
These checks cannot detect undeclared receiver requirements in arbitrary methods.

## Collection protocols and README checks

`test/collection-contracts.test.js` exercises iterator invocation through public
selection APIs and neighbouring copy/snapshot consumers. Callable iterator methods
with shadowed `call` properties, null function prototypes, callable proxies and
cross-realm functions preserve their receiver and original values/errors. These
cases do not read private helpers or prescribe the invocation implementation.

Valid-use controls protect single iterator/next-method acquisition, full traversal
before source use, array-first dispatch without metadata or unselected-slot reads,
and dense snapshots without consulting array iterator/constructor/slice overrides.
Named-weight rejection still precedes iterator execution. The snapshot consumers
are neighbouring shared-helper regressions, not a complete picker/shuffle review.

Iterator getters may remove the optional Symbol constructor or iterator member
after the protocol key has been acquired. Regression controls preserve that
acquired iterator and its item identity, while later calls observe the changed
capability. The shared fresh-load capability fixture covers the same transitions
through ordinary and source-bound consumers in installed formats and browsers.
Native Array.from controls distinguish a library failure from an invalid input.

`test/types/collection-protocols.cts` and `.mts` cover numeric, string, heterogeneous
and negative numeric enums, reverse mappings, required/optional/nullable/unknown
iterator methods, iterable array-likes, overridden array iterators, sparse and
readonly arrays, fixed/optional tuples and typed-array/Set preservation. Positive
inference assertions and negative unsafe assignments cover root, subpath, picker
and source-bound methods. The existing broad-input regressions remain in place.

`test/types/enum-weight-keys.cts` and `.mts` exercise numeric enum reverse keys
through canonical exports, aliases, public subpaths and source-bound picker
factories. Valid numeric, negative, fractional and mixed keys compile; string
enums, unrelated names and finite ordinary numeric-record keys retain their
rejection controls. Returned picker signatures and callback-body narrowing keep
reverse-mapping strings in the output domain. These cases do not claim that
TypeScript can prove every runtime key or array-weight length valid.

`test/type-contract-runtime.test.js` covers black-box runtime cases for enum-like
records, iterator presence/absence and precedence, and sparse output values. These
cases also verify weighted forward/reverse-key selection and runtime rejection
of absent keys; they do not change runtime behaviour or assert private details.

The README-tool cases validate the complete current document and reject missing
sections/constants, broken local/anchor links, incorrect literal/undefined results,
missing/wrong exceptions, invalid JavaScript/TypeScript, missing exports, incorrect
browser paths and unclosed fences. Alias-table regressions reject missing, duplicate,
incorrect and extra mappings, missing/wrapped/misdirected public aliases and inflated
function counts. README and JSDoc examples retain shared block scope for `rand`
and source declarations. JSDoc literal checks preserve undefined entries, sparse
arrays, object properties, NaN, infinities and signed zero when comparing results
across VM contexts. Deliberately incorrect examples verify that these distinctions
are rejected. README checking is part of verify and is repeated on installed
package contents.

## Numeric boundaries, distributions and boxed strings

`test/boundary-contracts.test.js` covers boundary/contract cases: integer buckets
across 26/30/31/32/53-bit transitions, nonzero/negative minima, zero-precision tick
sets, canonical positive zero and intrinsic boxed-text overrides in local/foreign
realms. These are public results and exception checks, not private-helper tests.

`test/distribution-contracts.test.js` checks finite independent source trees.
Completed paths carry exact dyadic probability mass. Permutations and
ordered samples from four positions have equal completed mass; the uncompleted
probability budget is checked separately. Weighted dyadic ratios and chance
probabilities have exact mass checks. This is not certification of an arbitrary
PRNG or a proof beyond the enumerated source tree.

`test/types/boxed-string.cts` and `.mts` exercise native String objects with
numeric iterator overrides created using Object.assign, without unsafe casts.
Unsafe narrow numeric assignments must fail in root, subpath and bound APIs.
Ordinary strings, indexed arrays, Sets and existing type fixtures retain inference.

README property tests check numeric ranges, integer/number types,
finite values, scalar alternatives, ASCII/digit/binary alphabets and Date timestamp
ranges. Delimiters inside quoted alternatives are treated as text, not separators.
Unrecognised narrative descriptions remain execution-only; the checker reports
recognised property assertions separately from literals and expected exceptions.

## Shared numeric-source contracts

`test/numeric-source-contracts.test.js` exercises the public API only. It observes
successful integer draws, then replays their prefixes with invalid values or
caller exceptions at later positions. The controls cover both small rejection
paths and wide ranges without fixing a public draw-count or bit-assembly contract.
Numeric conversion hooks are checked for single evaluation, original exception
identity, and validation before drawing. Deterministic results do not inspect an
unneeded source. Boolean/probability calls preserve their documented single-draw
and strict probability boundaries, including subnormal values.

A separate generated check covers all power-of-two span transitions up to 53 bits
at negative, centred and positive safe-integer endpoints. BigInt constructs the
bounds independently; it does not reproduce the random mapping. These checks
establish result invariants, not statistical or cryptographic source quality.

## Floating-point and date contracts

`test/float-date-contracts.test.js` checks public conversions, exact dyadic
interpolation at subnormal through near-maximum scales, and decimal-step
membership beside adjacent representable bounds. Its independent finite tick
windows cover every precision from 0 through 100, with separate empty-grid
controls. These tests do not copy the implementation's endpoint correction or
random-bit mapping, and they are not statistical certification of a source.

`test/distribution-contracts.test.js` also retains decimal-tick multiplicity when
two boundary ticks round to the same Number. Exact mass is checked over a finite
independent source tree for both signs; uniformity over distinct returned Numbers
is not an assumed contract.

Date controls cover clipped fractional timestamps, both domain limits, explicit
ISO offsets, fresh outputs and the per-call default clock. Native Date instances,
foreign Dates and Date subclasses use their internal timestamp rather than their
own conversion/getTime overrides. Separate valid and invalid objects protect that
contract without scanning or altering runtime inputs.

## Weighted selection and reusable picker contracts

`test/weighted-picker-contracts.test.js` checks exact finite probability masses
for small integer-ratio vectors whose sums are powers of two. The same midpoints
are replayed across six power-of-two scales, from subnormal to large finite
weights, through [`randIndex`](API.md#randindexcollection-ratios-random), [`randPick`](API.md#randpickcollection-ratios-random) and [`createPicker`](API.md#createpickercollection-ratios-random). Expected counts come
from the supplied ratios, not a copy of cumulative-weight normalization or binary
search. Boundary controls cover named-key order and positive-infinity precedence.
Precision-loss cases retain the documented floating-point policy; extremely small
relative weights are not promised arbitrary-precision probabilities.

Genuine boxed weights use their intrinsic numeric values without consulting
conversion/tag overrides. Non-numeric objects, fake Number instances and proxies
are excluded without invoking caller conversion hooks. Extra named keys are
rejected without reading those extra values.

Picker tests cover captured default sources, construction without drawing,
revocable caller containers after setup, one-time weight getters, continued reuse
after source errors, failed-construction isolation, interleaved bound instances
and reentrant draws. Shallow item identity is preserved. Revoking containers
checks that draws no longer access them; it does not measure garbage collection,
retained heap size, allocation counts or performance.

## Shuffle and sampling contracts

`test/shuffle-sample-contracts.test.js` checks positions rather than distinct
values: repeated objects/symbols, NaN, signed zero and undefined entries retain
their multiplicity and identity. Full shuffles and samples use independently
matched input positions, without serialising values or reproducing the shuffle
algorithm. Sample controls cover every count for a heterogeneous frozen array,
fresh dense results, and validation before unnecessary input/source access.

In-place controls distinguish writable sealed/non-extensible arrays from failed
writes to read-only positions, getter-only slots, rejecting proxies or missing
slots of non-extensible arrays. Setter-backed entries, foreign arrays and array
subclasses remain supported. Failed writes must throw; these tests do not promise
rollback or an intact permutation after a partially completed write.

Source-failure cases learn a successful public draw trace before replaying each
prefix with an exception. They assert original exception identity and no writes
after that exception, not a fixed swap order or random draw count. Copying APIs
preserve caller descriptors and metadata on success and failure; finite iterable
controls complete traversal before drawing and propagate traversal errors.
Existing finite source-tree permutation/ordered-sample tests remain the separate
probability controls. None of these checks measures allocations, retained memory
or speed, or certifies a PRNG.

## Coverage and minimum runtime

`test/tooling/test-runner.test.js` verifies callback execution through the actual
CLI, including unmatched filters, premature zero exits with a passing sibling,
explicit skips/todos, selected report destinations and a real outer Node test
worker. Structured per-worker completion records keep synthetic file passes from
approving unfinished tests. `--experimental-test-isolation=none` uses the final
in-process harness summary instead. Valid filters still select a subset.
Inherited-isolation controls run where Node permits that flag in `NODE_OPTIONS`;
Node 22 rejects it natively, so those six controls explicitly skip there while
the CLI-isolation, filtering and worker-completion cases still run.

`test/tooling/test-conventions.test.js` uses the existing TypeScript parser to
check maintained test/helper/browser JavaScript for adjacent case separators and
braced conditional returns. Its controls cover direct declarations, modifiers
and awaited `t.test` calls while excluding fixture strings. Distinct setup,
action and assertion phases also require reader review; the bounded syntax
check cannot assess those responsibilities.

The gate requires 100% coverage of lines, branches and functions.
The coverage gate uses raw covered/total counts from Node's structured coverage
summary rather than integer CLI thresholds or rounded display percentages.
Before running coverage tests, the runner inventories the root `index.js` and
every JavaScript file under `src/`, including nested helpers. The reported file
set must match that inventory. An unimported file or a caller-supplied
include/exclude filter that changes the file set fails the gate.

Regression fixtures check that the gate rejects a single uncovered branch, an
unimported root entry and missing or partial coverage. They also verify that the
runner preserves caller reporter destinations and failing test status. Use the
current command output for measured percentages. Coverage can vary with the Node
version and paths reached by default random draws.

The unit runner deliberately selects direct `test/*.test.js` files, while the
tooling runner selects direct `test/tooling/*.test.js` files. An empty selected
suite fails instead of falling back to Node's automatic discovery. Nested suites
are not discovered recursively. Keep unit regressions at the selected level or
explicitly revise their owning runner when organising a new nested suite.

Most unit files exercise the API loaded through `test/helpers/helpers.js` and
`GO_RANDOM_ENTRY`. One check in `test/helper-boundaries.test.js` still exercises
an internal-only numeric diagnostic directly: public callers supply an argument
name, so there is no equivalent public call for that fallback name. It is not
an independent validation of an alternate artifact and must not be counted as
such. Public conversion behaviour is covered separately.

The empty/all-zero weighted-snapshot check now uses public [`createPicker`](API.md#createpickercollection-ratios-random) calls
through `GO_RANDOM_ENTRY`, rather than importing `pickWeightedIndex`. It exercises
the same empty/zero-total behaviour in each selected artifact, without prescribing
an internal return sentinel. Both existing test cases remain; no source or tests
were excluded to change the coverage percentage.

Mutation-tool regressions check LF/CRLF identity and replay, raw edit offsets,
killed-only scoring, and rejection of timeouts and invalid mutations.

The installed CommonJS root, all physical function paths and both bundles also
run the shared contract matrix on actual Node 8.0.0. Node 8 has no built-in test
coverage collector, so the percentages above describe the modern Node suite,
not measured coverage on the older runtime. Runtime capability tests separately
exercise missing or changed globals through public APIs.

## String generation, alphabets and limits

`test/string-generation-contracts.test.js` exercises public string calls and the
source-bound string method. It protects single numeric conversion, validation
before generation, complete token validation, and original exceptions. Revocable
and accessor-backed alphabets check snapshot reads without consulting array
iterator/copying overrides, changing caller data, or retaining stale alphabets
between calls. Reentrant generation and recovery after a source failure protect
call-local state. All three exported defaults/limits remain informational.

Unicode cases use native string iteration and well-formedness checks rather than
private splitting helpers. Single-token repetitions cover remainders, scalar
boundaries, combining sequences and joined emoji. These checks retain code-point,
not grapheme-cluster, semantics. Near-cap and cap-sized outputs cover sampled
characters and token truncation, with bounded allocations. They do not claim to
bound arbitrary alphabet size, callback execution time or peak memory.

Four cases in `test/distribution-contracts.test.js` reuse the finite independent
source-tree helper for strings. Expected output masses are derived from token
positions: duplicate characters, unequal token lengths, discarded empty tokens,
shared truncated prefixes and mixed Unicode tokens. Execution paths that exhaust
the finite source prefix are accounted for separately. These checks establish
selected mapping contracts, not statistical or cryptographic source quality.

## Alias and source-bound API contracts

`test/source-bound-api-contracts.test.js` complements the export-shape, alias
identity and constant checks in `test/aliases.test.js` and `test/package.test.js`.
It exercises forwarding through the public namespace and detached bound methods:
nonzero decimal precision, invalid precision, positional/named/zero weights, and
omitted versus explicit undefined/null numeric and date bounds.

Each of the twelve bound methods (including [`createPicker`](API.md#createpickercollection-ratios-random)) is compared with its
corresponding direct public call using controlled sources. This is a forwarding
check, not an independent numerical oracle. Original source exceptions, invalid
results and successful recovery use the same bound instance. In-place failures
do not acquire a rollback guarantee; recovery uses a fresh input.

Source-state tests distinguish a default callback captured once at construction
from per-call top-level lookup. Explicit callbacks bypass the global getter,
separate factories intentionally share state when given the same callback,
and reentrant factory creation must not replace an outer source. Detached child
pickers retain the captured source and shallow snapshot. Foreign, null-prototype
and proxy callbacks remain usable without inspecting unrelated properties.
Deterministic calls leave source state untouched until a later draw.

These tests do not add runtime validation, test private helpers, enforce a
particular wide-range sampling algorithm, measure retained memory/performance
or certify a random source. They run through `GO_RANDOM_ENTRY` for each selected
format. Type-inference and installed-package compatibility remain separate checks.

## Documentation generation and guidance

`test/docs/docs-generation.test.js` checks document-wide navigation identities, including literal
headings that collide with generated duplicate suffixes, headings omitted from
Contents, reference subsections, fenced examples, optional closing hashes and
heading padding. It asserts concrete generated links rather than copying the
generator's collision algorithm. Ordinary unique headings retain their links.

The README alias fixtures accept concise source-bound methods under `rand` or
another local identifier, retain canonical-method coverage, and reject missing
sampling and factory rows. These are documentation-tool checks, not runtime
algorithm tests. Current compatibility and formatting guidance is reviewed against
the manifest, configuration and canonical README; no wording-based unit test
pretends to prove all prose correct. Historical changelog entries and static badges
are not fresh release-verification results.

## Weighted-search and benchmark controls

`test/weighted-search-boundaries.test.js` uses the public weighted index, pick and
reusable-picker APIs to cross large excluded plateaus and exact quarter boundaries
in 1,025- and 65,537-entry inputs. It checks finite and positive-infinite weights
without copying the binary-search implementation or using timing assertions.

`test/tooling/benchmark-isolation.test.js` verifies that feature workloads do not
load a unit-test entry override, restart their deterministic input streams, and
compare direct/alias/bound calls on equal source sequences. Controlled runner
fixtures verify that construction-result observations run after timing and fail
the command when invalid. Benchmark-loader tests retain valid directory/file and
error controls. The controlled clock tests the reporting boundary, not runtime
speed. Performance measurements are separate evidence, never test thresholds.

## Inline collection declarations

`test/types/inline-collections.cts` and `.mts` check inline generators and method
records through root, alias, focused and source-bound APIs. They protect contextual
return annotations, empty calls, explicit generics and optional tuple spreads,
while rejecting incorrect result types and primitive or unknown named weights.
A positional-weight overload preserves item inference for inline generators that
read their own properties through `this`. A required object overload then supplies
context for inline methods using named weights. The final optional collection
overload preserves empty and spread calls and `Parameters` utility-type extraction.
Result types block reverse inference so an expected result cannot choose the
collection type. Empty named-key sets require
an object weight container without relaxing numeric-key checks on known records.

The compatibility review also compiles the installed declarations with TypeScript
5.4.2: mixed CommonJS/ESM with Node16 and NodeNext, and ESM-only with ESNext/Bundler.
Mixed Preserve/Bundler on 5.4.2 has a compiler resolver-cache limitation: a prior
`require` resolution can be reused for an `import`, exposing the wrong declaration
format. It reproduces with an unrelated minimal conditional-export package.
The pinned 5.8.3 compiler passes both formats together without relaxing alias
assertions. Normal verification retains that mixed-program check. Legacy
`node` and `node10` resolution support the package root and focused CommonJS
subpaths through physical entry files and declarations. Native ESM imports use
`Node16`, `NodeNext` or `Bundler` resolution.

## Release candidate boundaries

`test/release/` owns archive installation, root guards, retained candidate identity,
CLI selection, fresh packing and source-build correspondence. Its controls cover
missing/ambiguous inputs, physical and broken directory aliases, inherited dry-run,
absent archive writes, replacement/rollback/cleanup faults, paired primary and
cleanup failures including falsy values, and a source-only comment mismatch.
The normal verifier builds and packs once, while retained verification builds
once and compares every file before running candidate-dependent checks.
