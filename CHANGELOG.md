# Changelog

## Unreleased

- Corrected `RandomSource` to reject callbacks with an explicitly required receiver.
  Preserved ordinary, arrow and bound callbacks; checked contextual receiver inference
  across root, focused and alias declarations with ES2017-only library types.

- Preserved an acquired iterator when its getter removes the optional Symbol
  constructor or iterator member, avoiding internal errors and lost items.

- Corrected TypeScript inference for inline method/generator collections and
  rejected primitive weight containers for empty or broadly typed records.
  Preserved optional calls, tuple spreads and named-weight key validation.
- Made mutation checks tolerate a Windows child exiting during termination, and
  calibrated bounded execution deadlines against the unmodified baseline.

- Kept collection operations usable when `Symbol` is null, and browser-global
  bundle loading usable when `globalThis` is null. Added fresh-load optional
  capability checks across source, installed imports, bundles and browser realms.

- Preserved unknown iterator outputs and possible sparse entries for broadly typed
  collection protocols; aligned browser example result comments.

- Invoked iterable methods independently of their own `call` property and included
  numeric enum reverse keys in named-weight declarations, including enum names
  such as `"01"` and `"1e2"`.
- Strengthened documentation, coverage, mutation and build-failure checks; corrected
  Node 24 test assumptions and Windows browser shutdown and cleanup.
- Kept benchmark sources independent of test-entry overrides and used an exact
  integer midpoint for weighted binary searches.

Compatibility and test notes below record successive development states, not
a fresh verification result. Use the [current runtime policy](README.md#runtime-support)
and [contributor requirements](README.md#development) for this checkout; earlier
Node 22 baseline mentions do not override those format-specific requirements.

- Enforced the fractional branch coverage threshold from exact counts, preserved
  values in JSDoc assertions, and kept mutation replay IDs stable across LF/CRLF.
  Counted only confirmed kills toward the mutation score and rejected timeouts.
- Tested contributor tooling from Node 22.12.0 while retaining Node 8 CommonJS
  consumers; aligned benchmark documentation with the existing workloads.

- Generated a complete consumer `package/` from a small private development manifest.
  Preserved all public import routes and runtime compatibility, replaced stale output
  on rebuild, and guarded against packing or publishing the development root.

- Supported CommonJS consumers on Node 8.0.0, including physical function paths and
  both UMD bundles; contributor tools and native ESM support retain Node 22+.
- Built and packed one release candidate, reused its exact bytes across installed
  consumers and browser checks, and recorded/checked its SHA-256 digest.
- Enforced complete line/function coverage and a 99.7% branch floor; documented the
  unreachable defensive fallback. Verified embedded source maps and directory-based
  benchmark loading with behavioural regressions.

- Added concise namespace aliases, such as `rand.int`, to the default/CommonJS API
  and source-bound objects. Preserved function identity, longer methods, canonical
  named exports, subpaths and existing TypeScript inference.
- Standardised namespace examples on `rand`, retained the complete API reference and
  checked alias mappings, identities and the count of 13 distinct public functions.
- Used the MIT licence for the library and included its full copyright and permission notice in readable and minified browser bundles.

## 2.0.0

### Added

- Added reusable `createPicker` with shallow item/weight snapshots and binary-search draws.
- Added `randShuffle`, explicit `randShuffleInPlace`, and `randSample` without replacement.
- Added strict probability helper `randChance` and source-bound `createRandom` facade.
- Added generic TypeScript declarations and positive/negative consumer type fixtures.
- Added per-module ESM, typed conditional exports and explicit function subpaths.
- Added black-box regression/property tests, executable examples, Chromium checks,
  targeted mutation checks, build-tool tests and installed-tarball verification.
- Added benchmark scripts, migration/release documentation and non-publishing CI matrix.

### Fixed and changed

- Corrected finite/safe range validation, wide integer mapping and bounded numeric decimal ticks.
- Corrected one-shot collection consumption, cross-realm handling and weight alignment.
- Fixed empty-token string loops, Unicode surrogate splitting and missing uppercase H.
- Clarified the `getItems` array contract, added O(1) unweighted array selection and used descriptive names.
- Added a deterministic sequential build, aligned package metadata and regenerated artefacts.
- Set the support baseline to Node >=22; declarations target TypeScript 5.4+.
- Documented intentional behaviour breaks and random-sequence changes in [the migration guide](MIGRATION.md).
- Accepted nullable browser loader globals without failing bundle initialisation.
- Included sparse entries for union-valued numeric collection lengths in declarations.
- Kept maintainer reports and build metadata out of the runtime package.
- Made recorded mutation IDs replayable across Windows and POSIX paths.

### Build tooling

Replaced the old unverified Webpack/UglifyJS pipeline with checked-in restricted
local-module generation using pinned TypeScript and Terser tools.
Terser compresses and mangles the browser bundle while preserving observable names,
property access effects and source maps.
No runtime dependency or cryptographically secure generator is introduced.

### Validation and interoperability

- Corrected broad TypeScript collection inputs to conservative `unknown` results; retained
  inference for known collections and tested both module systems and source-bound APIs.
- Compared module-resolution metadata with the current manifest version, including
  isolated patch/prerelease/major-version fixtures.
- Avoided a second user conversion when reporting invalid-date inputs.
- Validated primitive and genuine boxed string collections consistently, including
  foreign realms and wrapper overrides. Array entries are not implicitly unboxed.
- Added public regression checks for signed wide-integer low bits/endpoints and extreme
  float positions; retained black-box testing and reported full mutation results.

### Collection declarations and examples

- Included numeric enum reverse mappings in collection item inference.
- Included optional iterator yields and fallback collection items in inferred types.
- Included possible sparse slots in indexed array results; preserved fixed tuples.
- Kept array-first type dispatch aligned with the indexed runtime fast path.
- Added strict CJS/ESM consumer regressions and public runtime contract cases.
- Added permanent checks for README examples, types, imports, API coverage and local links
  in verify/prepack; generated navigation from the maintained README template.
- Included README-linked consumer documentation in the npm archive and validated the README
  again against the installed package.

### Performance and contract-verification improvements

- Constructed integer buckets with a bounded 32-bit shift only through 30 bits;
  retained safe numeric exponentiation and multi-draw sampling for larger ranges.
- Avoided decimal string round trips for precision zero and duplicate validation
  of corrected decimal tick bounds; preserved positive-zero canonicalisation.
- Included possible intrinsic text in String-shaped objects with iterator overrides.
- Added public boundary/distribution tests, strict consumer fixtures and
  README-property regression tests; retained the same 13 public functions.
- Validated documented numeric ranges, scalar alternatives, text alphabets and
  timestamp ranges, not just whether README calls execute without an exception.
- Measured both seeded and default `Math.random` hot paths with full round data.

## 1.0.3 — uploaded review baseline

Original source supplied by the author. Historical publication dates and release
notes were not reconstructed. The original licence is retained unchanged.
