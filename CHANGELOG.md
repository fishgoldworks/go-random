# Changelog

## 2.0.1

### Documentation

- Shortened the README introduction and highlighted weighted picks, repeatable tests
  and the limitations of the default random source.

## 2.0.0

Changes since the published 1.0.3 release. See the
[migration guide](docs/migration.md) before upgrading.

### Breaking changes

- Required finite numeric bounds and safe integer endpoints; rejected empty
  inward-rounded intervals instead of returning an out-of-range value.
- Returned numbers from fixed-precision float generation, selecting valid decimal
  ticks instead of returning formatted strings. Random mapping and draw counts
  changed, so mocked or seeded sequences are not preserved.
- Required array weights to match collection length and restricted named weights
  to ordinary records. Rejected extra weight keys.
- Counted string lengths and positions by Unicode code points, rejected lone
  surrogates and invalid lengths, and capped output at 1,000,000 code points.
- Made public import paths explicit; private helpers and undeclared deep imports
  are unsupported. Established format-specific runtime requirements in
  [Runtime support](README.md#runtime-support).
- Renamed the script-tag global to `goRandom` and the exports-only UMD property to
  `exports.goRandom`. See the [browser migration instructions](docs/migration.md#browser-global).

### Added

- Added reusable weighted pickers, non-mutating shuffle and sample operations,
  explicit in-place shuffle, probability checks and source-bound random APIs.
- Added optional random-source callbacks and concise namespace aliases while
  retaining the longer methods and their function identity.
- Added generic TypeScript declarations, native ESM and typed function subpaths
  using canonical names. Each subpath supports named and default ESM imports
  and CommonJS from Node.js 8.

### Changed

- Licensed the current library under MIT and included the complete notice in
  both standalone browser bundles. Earlier releases retain their original licences.
- Shipped a complete consumer package without development tools or tests, with
  readable/minified browser bundles, a source map and exact-version CDN metadata.

### Fixed

- Corrected wide integer and extreme float sampling, date validation, empty-token
  string generation and the missing uppercase H in the default alphabet.
- Consumed one-shot collections once and preserved acquired iterators when their
  getters change optional capabilities. Handled cross-realm, sparse, boxed-string
  and null-prototype inputs consistently.
- Preserved unrelated operations when optional native constructors or methods are
  absent, including loading browser bundles without a usable globalThis binding.
- Aligned declarations with sparse and union-valued collections, enum reverse keys,
  callback receivers and structural iterator/string inputs.
- Retained indexed and record fallback types when optional iterator capabilities
  are unavailable, including focused imports and source-bound calls.

### Performance

- Added constant-time unweighted array selection and reusable weighted-picker
  preprocessing. Reduced avoidable integer and decimal conversion work.

### Documentation

- Clarified root import examples, namespace aliases, API error descriptions, sample results and contributor runtime requirements.
- Added the complete API reference, usage examples, migration guidance and
  compatibility limits. Documented the default random source, custom sources
  and their suitability for security-sensitive use.
- Added version-pinned browser links and checks of the packaged examples in
  Chromium, Firefox and WebKit.

### Maintenance

- Added installed-package, declaration, optional-capability, coverage, mutation
  and build-recovery verification. Kept local experiment directories outside
  build, lint, formatting, coverage and mutation inputs.

## 1.0.3 — 2022-10-19

### Changed

- Converted to CommonJS module format.

### Added

- Added a build script.
- Added a changelog file.
- Added the bundle files.

## 1.0.0 — 2022-10-10

### Added

- Initial release.
