# Contributing

## Sources and generated files

Edit `src/`, `index.js`, `types/api.d.ts` and the public API list in
`scripts/api.js`. Run `npm run build` to assemble the ignored `package/` directory:
CommonJS sources, modular `es/`, `dist/` bundles, consumer declarations and metadata.
Do not edit files inside `package/`; each successful build replaces it completely.
The small, private root manifest holds canonical metadata and contributor commands.
`scripts/package-layout.js` generates the consumer manifest and all public export
routes from that metadata and the API inventory.

Build regression suites live in `test/build/` and `test/build.test.js`, with the
release and development-root packing guards under `test/release/`. The `test:build`
command owns staging and assembly. The `test:release` command owns candidate,
packing, verification and root-guard regressions. Documentation suites live in `test/docs/` and run through
`test:docs`. The public API runner excludes the build assembly suite so source,
bundle, coverage and installed-package runs retain the same test membership.

Edit the overview in `scripts/README.template.md` and the full reference in
`scripts/API.template.md`, then run `npm run docs`.
The generator fills current metadata and builds Contents from all main sections and selected subsections.
`npm run test:docs` checks freshness without writing and validates the examples.
The README keeps the shared three-column API summary; the full reference in
`docs/API.md` owns detailed signature headings and parameter tables. Align result comments across
nearby blocks that show related alternatives or the same function, including
across blank lines. Keep unrelated API sections and unusually wide examples
independent to avoid excessive padding. Use result-comment column 32 (one-based), increasing it to the smallest even column that leaves at least two spaces after the longest annotated line. Shorten exceptionally wide calls with fixtures or multiline calls. Preserve the `=>` assertions. Prettier is configured; use the existing scoped
`<!-- prettier-ignore -->` markers for aligned examples and run `npm run format:check`
(see [Executable code quality](#executable-code-quality)). Use canonical named root imports for primary ES module examples and destructure the same functions from CommonJS or the browser global [`goRandom`](docs/API.md#namespace-aliases). Keep namespace aliases as secondary alternatives. Use `rand` for namespace and source-bound examples, and `source` or `rng` for source callbacks. The alias mapping uses the inventory in `scripts/api.js`;
the documentation count measures distinct functions, not alias properties.

Use Node.js 22.16.0 or later, excluding Node.js 23, for contributor commands. The lint toolchain does not support Node.js 23.
The default contributor version is owned by [`.nvmrc`](.nvmrc); select that version
with your Node version manager before installing dependencies. The release-candidate
CI job reads the same file and runs complete release verification on the exact
contributor minimum. Explicit runtime and compiler jobs keep their own selections.
The ESM test harness requires unflagged
`require()` support for synchronous ES modules. CommonJS runtime files and UMD
bundles are checked on Node 8.0.0; they need no compatibility transform or polyfill.
Native ESM requires Node 14.0.0 or later, or Node 12.17.0+ within 12.x. The Node 22 contributor floor applies to the test harness. Older consumers
use the root entry or `go-random/<function>` subpaths; the physical `go-random/src/<function>.js` paths remain available. These consumer
paths are unchanged by the generated-package layout. Only the development checkout
layout changes; its root manifest is not a consumer package.

Development dependencies are pinned. TypeScript translates static modules and
checks declarations and examples; Terser compresses and mangles the browser bundle.
The development-only `tar` reader inspects raw archive paths and entry types before
installation, because npm discards links and can hide unexpected archive entries.
The installed file inventory must then match the raw archive.
There are no runtime dependencies. TypeScript already provides the module parser,
so the build does not need a separate Acorn dependency.

## Runtime capability inventory

The consumer baseline remains Node 8.0.0 for CommonJS and UMD, with the separately documented ESM requirements. Source and generated modules share these native dependencies; build-only uses of Map, Set and modern tooling APIs do not become consumer requirements.

| Capability                                         | Use and absence contract                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Required core built-ins                            | `Array`, `Object`, `Function`, `Number`, `String`, `Date`, `Math`, `TypeError` and `RangeError`; ordinary function calls, property access and numeric/date conversion. No replacement of these baseline capabilities is promised.                                                                                                                                                                                                                             |
| Required ES5 methods                               | `Array.isArray`; `Object.create`, `Object.keys`, `Object.getPrototypeOf`, `Object.getOwnPropertyDescriptor`, `Object.isFrozen`, `Object.prototype.hasOwnProperty`; `Function.prototype.call`; intrinsic String/Number `valueOf`; `Date.now` and `getTime`; ordinary array/string methods and `Math.abs`, `ceil`, `floor`, `min`, `max`, `pow`, `random`, plus `Number.MAX_VALUE`.                                                                             |
| Required later methods                             | `Math.clz32` for integer bucket widths, `Number.isSafeInteger` for sample counts, `String.prototype.repeat` for a single string token, and `Array.from` for callable iterable protocols. These have no optional guards or alternate implementations.                                                                                                                                                                                                          |
| Optional `Symbol` / `Symbol.iterator`              | The only runtime lookup is in `getItems`, used by index/pick/picker/shuffle/sample and their bound variants. Missing or null globals/members skip iterator lookup, preserving array, Unicode, array-like and ordinary-record handling. Each call captures its iterator key before reading a user accessor; later calls recheck the capability. Captured intrinsic string branding and native numeric/date coercion do not read the global Symbol constructor. |
| Optional Map/Set constructors and iterator methods | No runtime constructor or prototype capture. Supplied instances use their callable iterator, even if the current constructor is missing. Without a recognised protocol they retain the unsupported-collection results described in the API reference; no spoofable tag detection or substitute public type is introduced.                                                                                                                                     |
| Optional `globalThis`                              | Only the UMD wrapper reads it. Missing/null values fall back to the script global for browser-global loading; CommonJS, AMD and exports-only routes remain supported. ESM does not use this wrapper.                                                                                                                                                                                                                                                          |
| Other modern capabilities                          | No runtime access to `Reflect`, `WeakMap`, `WeakSet`, `Promise`, `Intl`, `BigInt`, ArrayBuffer/DataView or typed-array constructors. Caller-supplied iterables and values still use their native protocols/coercion; this library does not convert values into these types.                                                                                                                                                                                   |

`test/compatibility/capability-contracts.js` owns the native-present, deleted-global, null-global, missing-member and combined-absence scenarios. It checks unaffected operations, reference/alias identity, callback receivers/counts/errors, numeric coercion, iterator precedence, empty/unsupported inputs and untouched zero-work inputs. `capability-consumer.js` disables capabilities before fresh loading; CommonJS focused imports clear the package cache, ESM imports start in a new process, and each UMD loader gets a fresh VM realm.

The ordinary test suite includes these scenarios through `test/optional-capabilities.test.js`, so coverage, bundle tests, ESM tests and installed-package checks inherit them. Minimum-runtime checks also run the fixture with Node 8.0.0; an explicit `test:package --node` runtime gets compatible-format checks. The real-browser gate runs the same contracts in a fresh iframe per scenario before loading readable/minified UMD and ESM. Child processes assert nonzero counts and do not inherit Node test-runner context.

Simulated API absence establishes those fallback contracts only. It does not prove older browser syntax, loaders or engine semantics; actual Node runtimes and current Chrome, Chromium, Firefox and WebKit remain separate verification requirements.

## Commands

Start with a clean dependency installation and the public tests:

```sh
npm ci
npm test
```

Pass Node test filters after `--`, for example `npm test -- --test-name-pattern=randInt`.
A filter must select at least one test outcome; no matches fail rather than running
the full suite. Explicit skips and todos retain their normal reports. The runner
checks structured harness completion for every selected test file, so a premature
zero exit cannot approve an unfinished suite. Caller reporters and destinations
remain separate from this private completion record. Independent child runs clear
inherited `NODE_TEST_CONTEXT` while retaining API and other environment overrides.

Run the full non-browser gate with `npm run verify`. It builds every format and
checks documentation, examples, coverage, types, build recovery, tooling, bundles,
native ESM, a deterministic mutation subset and an installed package.
`npm run verify:all` adds real Chrome and Chromium/Firefox/WebKit checks and requires `NODE8_BIN`
pointing to Node 8.0.0. Both gates test one exact tarball. They accept an existing
archive with `--tarball /path/to/package.tgz` after `--`. A positional archive
remains an alias. Missing, invalid or ambiguous explicit input fails before
building or packing.

The legacy-consumer CI job selects the single downloaded `artifacts/*.tgz` candidate,
not a version-specific filename. Missing or ambiguous candidates fail before npm
is invoked; the runtime executable path stays a separate, quoted argument.

Useful focused commands are:

- `npm run test:docs`: generated README freshness and executable examples.
- `npm run coverage`: the public Node suite with 100% line, branch and function
  coverage required for `index.js` and the maintained JavaScript under `src/`.
- `npm run test:types`: strict CommonJS and ESM consumer fixtures.
- `npm run test:build`: staged-build failure and recovery checks.
- `npm run test:tooling`: validation and build-tool contracts.
- `npm run test:artifacts`: public tests against both browser bundles.
- `npm run test:loaders`: native ESM public tests, export paths, isolation and metadata.
- `npm run pack:package`: fresh build and tarball, with its path and SHA256 digest.
- `npm run test:package -- --tarball /path/to/package.tgz`: that archive's contents and installed consumers.
- `npm run test:release`: packing, provenance, cleanup and release-command regressions.
- `npm run test:browser -- /path/to/package.tgz`: real-browser checks using that archive.
  Without an archive, this focused command checks local build output.

Root `prepack` and `prepublishOnly` reject ordinary packing/publication and explain
the correct workflow. `pack:package` explicitly packs the generated `package/`
directory, whose manifest contains no contributor dependencies or lifecycle hooks.
Consumer tests never pack. Verification installs the candidate once and supplies
that location to consumer-dependent checks via `GO_RANDOM_PACKAGE_ROOT`; this
internal override never changes the build destination. An existing candidate can
be verified even when `package/` is absent. Retained verification records the
archive's SHA256 before rebuilding the current checkout. It checks the digest
again before installing the candidate and compares the complete file inventory
and every installed byte with the fresh build. Archives inside build-owned
`package/`, including directory aliases, are rejected before replacement.
Verification also checks the digest during the remaining checks. An adjacent `.sha256` record is
checked when a candidate is reused.

Release candidates and their digests live in the ignored `/artifacts/` directory.
Use `npm run pack:package -- --out-dir /path/to/output` for another destination
outside build-owned `package/`. Packing disables inherited npm dry-run, validates
a newly written archive, and prepares its checksum before replacing the previous
pair. Ordinary replacement failures restore the pair. Failed restoration retains
and reports recovery files. Post-install cleanup failures report the committed
output location and fail the command. Primary verification and consumer errors
are retained alongside cleanup failures.
Keep disposable logs, benchmark results and investigation archives in a task-owned
temporary directory. Install a local candidate with `npm install /path/to/package.tgz`.
For local linking, build first and use `npm link /path/to/go-random/package` in the
consumer. Do not install/link the repository root or use it as a Git dependency;
use the complete generated directory or packed archive. Focused consumer checks
(`test:docs`, `test:types`, `test:tooling`, `test:artifacts` and `test:loaders`) need
`npm run build` first; `verify` owns that prerequisite.

## Build design

The build translates this library's static CommonJS pattern: top-level local
`require` declarations and `module.exports`. Unsupported patterns fail the build.
Native ESM output has explicit `.js` imports and its own `type: module` marker;
conditional exports and declarations describe both module systems.

The UMD linker accepts static local modules. Terser compresses expressions and
mangles local identifiers while preserving function/class names and public
properties. Getter/proxy effects and browser `document.all` checks remain
observable; unsafe `typeof` and comparison rewrites are disabled. Readable and
minified bundles each reference their own source map. TypeScript maps each module
to the authored `index.js` and `src/` files, assembly offsets preserve those
positions, and Terser consumes the build map. Both maps embed the original
packaged sources. Checks validate references, embedded content and representative
original line/column mappings, with corruption controls for both maps. Minifier
syntax and side-effect tests, plus the public API suite, exercise the actual output.

The complete build is the only public build mode. It regenerates README/API documentation
from the canonical templates before copying consumer documents
into the package. It leaves authored source and templates untouched and regenerates the README/API outputs.
Generation, bundling, minification and validation run sequentially in a temporary
sibling directory. The complete `package/` replaces the prior distribution only
after validation succeeds, removing stale entries from earlier builds. Generation
and validation failures preserve the prior outputs; replacement failures trigger
restoration. If restoration fails, the build retains and reports its backup directory.
After successful replacement, cleanup failures leave the validated outputs installed
and fail the command with their location, any remaining staging or backup directory,
and the original cause. A backup whose deletion failed may be incomplete.
Every thrown or rejected value fails the build, including `null`, `undefined`,
`false`, zero and empty strings; a falsy exception must not approve stale output.
The generator rejects malformed JavaScript and authored declaration syntax before
replacement. This syntax check does not replace the semantic consumer checks in
`npm run test:types`.

`test/tooling/build-generation.test.js` isolates generator validation with an
uncompressed minifier double in disposable fixtures. It is not evidence of real
compression, valid release source maps or a clean dependency installation. The
normal package-assembly and minifier tests still require the pinned Terser package.

## Browser checks

Set `CHROME_BIN` to select an installed Chrome/Chromium executable when needed.
The direct browser runner performs the required checks without another package
dependency. It uses a private debugging pipe and makes no navigation or network
requests. It executes the readable/minified UMD source and imports local ESM
sources through data URLs with rewritten static specifiers. Package tests cover
installed filesystem resolution separately. The optional `test/browser/index.html`
fixture can also be served manually.

The browser sandbox is enabled by default. `CHROME_NO_SANDBOX=1` is available for
trusted, isolated containers that cannot launch sandboxed Chrome. Browser absence
or failure is an error, not an automatic skip. The direct Chrome runner retains its process-cleanup and protocol checks.

`npm run test:browser:engines -- <tarball>` adds Chromium, Firefox and WebKit using pinned JavaScript Playwright. Install the browsers with `npx playwright install chromium firefox webkit` (add `--with-deps` on Linux). The check runs native ESM, readable/minified bundles, fresh optional-capability scenarios and both packaged README examples. It serves the exact installed candidate locally and routes only that candidate’s exact CDN prefix to its own files; this does not assert public CDN availability. Both browser commands are required by `verify:all` and use the same archive.

Browser process errors, malformed CDP replies and pipe failures reject the check
through its cleanup boundary. The runner waits for the browser to close before
removing its profile, and escalates termination if a browser ignores SIGTERM.
Handled SIGINT/SIGTERM cancels the check with exit 130/143 and removes the profile
and installed-consumer directory. POSIX uses an owned process group; Windows uses
`taskkill /T /F`. Windows termination and exit-race fixtures run through
`test:tooling`; POSIX signal and process-group checks require a POSIX host. No cleanup can
be guaranteed after SIGKILL, a host crash or an operating-system refusal to kill
processes or remove files. Cleanup failures preserve the original failure in an
AggregateError rather than approving a failed check.

`test/tooling/browser-runner.test.js` uses a controlled CDP subprocess, a fixture
installer and a shorter test-only watchdog to exercise lifecycle failures. Those
fixtures do not prove browser execution or package installation. Real browser and
exact-archive checks remain separate release gates. The CI selection tests execute
the actual Ubuntu job's shell block with npm replaced by an argument recorder;
they do not claim to have run GitHub Actions or an older Node runtime.

## Mutation checks

`npm run test:mutations` selects 120 mutations deterministically from the available
AST candidates, taking turns across files. Each run copies runtime files into a
temporary directory and runs the public tests against the changed copy. The real
source stays untouched.

- `-- --all`: check every generated candidate.
- `-- --limit=40`: choose a smaller diagnostic subset.
- `-- --list`: list the selected mutation IDs without running tests; combine with `--all` to list every candidate.
- `-- --id=<id>`: replay one candidate.
- `-- --output=/path/to/mutation.json`: retain detailed results outside the checkout.

Mutation IDs remain stable across checkout paths, operating-system separators
and LF/CRLF conversions. They are not promised stable after other source edits.
Reports retain raw source offsets and hashes for the files actually tested.

Unknown, duplicate or missing-value options fail before execution. `--limit` must
be a positive safe integer; use `--all` rather than `--limit=Infinity`. A valid
`--id` takes precedence over `--all` and `--limit`, and its report identifies a
single-candidate replay. Without `--id`, `--all` takes precedence over `--limit`.

Each campaign must pass an unmodified baseline before applying any mutation.
The baseline has a 30-second execution limit. Each mutant then receives three times
the measured baseline duration plus two seconds, with an eight-second minimum and
a 60-second maximum. Reports include the baseline duration and applied timeout.
This accommodates process startup and scheduling variation; it does not count
timeouts as successful mutation detections.

An unexpectedly signal-terminated test runner aborts the check; it does not earn
kill credit. Temporary copies are removed on setup, baseline, execution and
report-writing failures. When Node delivers SIGINT/SIGTERM to the handler,
cancellation stops the owned test tree before cleanup and exits unsuccessfully
(130/143 respectively); it does not
produce a completed campaign report. An existing output file is not overwritten
by an interrupted or otherwise incomplete campaign. Remove or distinguish old
reports when comparing runs. No cleanup guarantee is possible after SIGKILL,
a host crash, or an operating-system refusal to terminate a process. POSIX uses
an owned process group; Windows uses the existing `taskkill /T /F` mechanism.
Windows console Ctrl+C can deliver SIGINT, but forcibly terminating the parent
with Windows process-kill APIs does not provide POSIX-style signal cleanup.
Windows termination runs asynchronously and reconciles a child that closes while
`taskkill` starts. Genuine termination errors still abort the campaign, and the
directly owned child is stopped before cleanup. The Windows regression fixtures
exercise the exit race and failed/missing termination commands; POSIX cancellation
checks remain separate.

The gate requires at least 80% killed mutations among killed, surviving and
timed-out candidates. Timeouts do not count as kills; any timeout or invalid
mutation fails the gate and requires investigation before acceptance.

Review surviving mutations individually. A survivor can expose missing coverage or
be equivalent for valid inputs; survival alone does not establish either case.
Timeouts also need investigation and do not prove a mutation was detected. Some
diagnostic, redundant-validation and numeric-boundary changes require careful
reasoning beyond the test result. Keep useful regressions in the test suite.

## Benchmarks

`npm run benchmark` measures the workloads in `benchmarks/hot-paths.js` using a
seeded source. `npm run benchmark:features` also measures direct/namespace and source-bound
integer calls, source-bound API construction, picker construction and draws,
shuffling and sampling. Each feature batch restarts its seeded source. Benchmarks
load the root implementation independently of the unit-test `GO_RANDOM_ENTRY`
override. To compare a caller-supplied baseline or the default random source in
the hot-path runner, run:

```sh
node scripts/benchmark.js /path/to/baseline/index.js
node scripts/benchmark.js /path/to/baseline --native
```

The baseline may be an entry file or package directory; directory loading honours
its `main` entry and the normal index fallback, even beside a same-named JSON file.
Without a baseline, the hot-path runner measures only the current library. It
warms up each workload, alternates baseline/current order and reports all measured
rounds with median times. Seeded draws support repeatable comparisons; native
`Math.random` runs do not receive identical draws. Compare the same workloads on
the same runtime and machine, repeat process-level runs, and retain the environment
and raw rounds with any performance claim.

Feature construction cases retain the last created value and consume it after
stopping the timer. They do not include a picker draw or source construction in
the reported setup duration; bound-instance setup uses a pre-existing source.
The optional workload `afterBatch` observation contributes to the printed sink
and can fail the run, but its duration is not part of the measurement. These
observations are not allocation counters. Timings include ordinary allocation
and garbage-collection effects during the loop; they do not establish retained
memory or a reduction in allocations. Measure live-heap retention separately,
keeping input construction, retained outputs and release phases explicit.

Results depend on the runtime, CPU, JIT and input shape. Timing is not a unit-test
threshold or a performance guarantee. Native ESM isolation checks do not measure
the final tree-shaken size in a consumer's bundler.

## README and declaration checks

`test:examples` parses every public source `@example` with the existing TypeScript
development dependency. Examples execute as complete JavaScript statements, so
multiline calls and `//` inside strings or regular expressions are preserved.
Statements within an example share declarations; separate examples have separate
scopes. Missing or empty examples fail. Optional `<caption>` text is not executed.
The summary separates statement execution from exact JSON/`undefined` results and
expected exceptions. Other JSDoc descriptions remain execution-only, not asserted.

Both documentation checkers require a native error with the documented built-in
name for a `throws` annotation. Unknown or incomplete exception names fail;
name-shaped objects and VM watchdog timeouts cannot satisfy an expected error.
The supported names are `Error`, `TypeError`, `RangeError`, `SyntaxError`,
`ReferenceError`, `URIError` and `EvalError`. Cross-realm errors remain supported.
These tools verify synchronous trusted examples; they are not arbitrary Markdown
or JavaScript sandboxes. To illustrate invalid JavaScript syntax, throw a
`SyntaxError` from a valid statement rather than include an unparseable example.

`test:docs` checks all public function/constant sections, duplicate-aware heading
anchors and local Markdown links. JavaScript examples execute against the public
package. Exact `=>` literals and expected exceptions are asserted, and imports
resolve to real exported modules. TypeScript blocks compile with strict checks
and then execute. HTML scripts execute in isolated VM contexts with the browser
bundles and real ESM imports; `test:browser` runs Chrome/Chromium, and `test:browser:engines` exercises Chromium, Firefox and WebKit.

The checker runs trusted repository examples only. It recognises numeric ranges,
scalar alternatives, selected text alphabets and millisecond Date ranges in
result comments. Other prose remains execution-only. These are value checks, not
statistical tests. The checker reports exact results, recognised properties, expected exceptions and
execution-only statements separately. Scalar alternatives preserve signed zero,
just like exact result assertions. Tooling tests deliberately break examples, imports,
links, sections and types to ensure validation fails.

Remote links are not fetched, shell examples are not executed, and the checker
does not render Markdown. Inspect rendered layout when changing documentation
structure. `test:package` repeats README checks against the installed tarball, so
consumer-relative links must resolve. Maintainer guides use repository URLs and
stay outside the package, along with the authored type template. Module isolation
checks parse the actual emitted ESM imports rather than a separate build graph. Only generated consumer declarations ship.

Consumer fixtures enable `strict`, `noUncheckedIndexedAccess` and
`exactOptionalPropertyTypes` for CommonJS and ESM, with `skipLibCheck: false`,
ES2017 library declarations and no automatic ambient type packages. The no-emit
fixtures target ES2022 to parse bigint literals; emitted consumers target ES2017. `test:types` compiles the complete
fixture set with NodeNext and Preserve/Bundler using the pinned compiler. Packed
consumer checks also exercise Node16 and execute emitted default imports, including
receiver-free and explicitly bound random sources. The
fixtures import public root/subpaths without inspecting private runtime helpers. See the [coverage map](docs/test-coverage.md)
for the tested contracts and limits.

## CI and release review

`.github/workflows/ci.yml` builds and verifies one candidate on Node 22.16.0, the
minimum contributor runtime, and passes it, with its digest, to
Node 22/24/26 consumer jobs on Linux and Windows. Those jobs also run the installed
CommonJS contract matrix on Node 8.0.0. The producer runs all required browser checks on the same
candidate and checks that ordinary root packing is rejected. A local run does not establish
that CI passed. The workflow has read-only repository permission and no publication
credentials.

Before release:

1. Review the [migration guide](docs/migration.md) and supported environments.
2. Run `npm ci`, set `NODE8_BIN` to Node 8.0.0, then run `npm run verify:all`. Check
   the CI matrix and investigate failures or meaningful mutation survivors. Keep
   the reported tarball and digest together.
3. Review dependencies and security advisories. An offline installation is not a
   vulnerability audit.
4. Test that verified tarball in actual consuming applications. Measure bundle
   size with their bundlers if it matters; do not rebuild the release candidate.
5. After explicit release approval, publish the same archive with
   `npm publish /path/to/verified-package.tgz`. Publishing or deprecating an older
   version requires a separate maintainer action.

## References

- [Node package exports](https://nodejs.org/api/packages.html)
- [TypeScript declaration publishing](https://www.typescriptlang.org/docs/handbook/declaration-files/publishing.html)
- [GitHub checkout action](https://github.com/actions/checkout)
- [GitHub setup-node action](https://github.com/actions/setup-node)

## Executable code quality

Run `npm run lint` and `npm run format:check`; `npm run format` applies the owned formatter configuration. Verification and CI run the read-only checks before the release gate. The [development manifest](package.json) and [lockfile](package-lock.json) own the ESLint, TypeScript ESLint, globals and Prettier versions; [ESLint configuration](eslint.config.mjs) and [Prettier configuration](.prettierrc.json) own their rules. The pinned tools support the documented contributor runtime; they do not change consumer compatibility.

The baseline checks maintained JavaScript, tooling and tests, with explicit module/host environments, and parses TypeScript declarations and consumer fixtures. Compiler checks remain responsible for declaration semantics. Intentional public `any` types, import-equals declarations, structural empty-object types and unused compiler-only bindings retain narrow TypeScript-scope exceptions: changing those contracts solely for lint would alter supported consumers or remove negative cases. JavaScript still checks undefined and unused bindings; caught error bindings remain allowed for old-runtime syntax compatibility. Review these scopes when the related contracts change.

Prettier formats maintained JavaScript/TypeScript, configuration, Markdown and documentation templates. [Formatter exclusions](.prettierignore) cover generated distributions and documents, dependency/coverage output, locked or vendored data and historical evidence. Scoped `<!-- prettier-ignore -->` comments preserve aligned result examples; canonical documentation generation and executable-example checks still validate their results. Generated files must still pass their artefact freshness checks. No playbook modules or configuration dependency are imported.

## Local experiments

Keep disposable experiments in directories named `temp` or `.tmp` at any depth, including `src/temp/`. Git, lint and formatting ignore these directories; coverage and mutation discovery exclude them. The build leaves unused experiments untouched and rejects dependencies imported from them, so local experiments cannot become published runtime files. Keep maintained source and regression fixtures outside these reserved names.
