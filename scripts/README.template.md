# Go Random

**Random values, weighted selection, sampling and shuffling for JavaScript.**

[![Source line coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](#development)
[![Documentation](https://img.shields.io/badge/docs-100%25-brightgreen.svg)](docs/API.md)
[![Donate](https://img.shields.io/badge/donate-blue.svg)](https://www.paypal.com/donate/?business=T7Q29NNMZVW98&no_recurring=0&item_name=Support+Go+Random&currency_code=USD)

- **Version:** [{{VERSION}}](CHANGELOG.md)
- **Licence:** [{{LICENSE}}](LICENSE.md)

Generate numbers, strings and dates, select collection entries, or reuse a weighted picker. Supply a random source for repeatable tests. These utilities are **not cryptographically secure**: do not use them for passwords, authentication tokens, secrets or adversarially valuable selections.

No runtime dependencies. TypeScript declarations included.

**[View full API documentation](docs/API.md)**

## Contents

{{TOC}}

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
| CommonJS root | Node.js 8.0.0 or later. |
| Native ES modules and short function subpaths | Node.js 14.0.0 or later, or Node.js 12.17.0+ within 12.x. |
| Browser | ES2017 syntax and standard built-ins, including `Math.clz32`, `Number.isSafeInteger`, `String.prototype.repeat` and `Array.from` for iterable inputs. Use the standalone UMD bundle, or a browser with native module support and the `es/` directory served intact. |

`Symbol` and its `iterator` member are optional for loading and for arrays, Unicode strings, array-like inputs and ordinary records. Map/Set constructors are not used internally; supplied instances are consumed through their iterator protocol when available. Without that protocol, the normal array-like/record fallbacks apply, and unsupported instances behave as empty collections. The UMD global falls back to the script global when `globalThis` is absent or `null`. See [collection capabilities](docs/API.md#collection-capabilities) for the results and errors.

Capability-absence tests cover partial environments; they do not establish historical-browser compatibility. The browser release check runs in current Chrome/Chromium.

Older CommonJS runtimes can use the root exports or physical `src/` function paths. The source checkout is private; build `package/` or install a verified tarball for a consumer package.

## Usage

### ES modules

<!-- prettier-ignore -->
```javascript
import rand from "go-random";

rand.int(1, 6);                  // => an integer between 1 and 6
rand.pick(["a", "b"]);           // => "a" or "b"
```

Or import individual functions:

<!-- prettier-ignore -->
```javascript
import { randInt, randPick, randSample } from "go-random";

randInt(3);                      // => an integer between 0 and 3
randInt(1, 3);                   // => an integer between 1 and 3
randPick(["a", "b", "c"]);       // => "a", "b" or "c"
randSample(["a", "b", "c"], 2);  // => two entries, without replacement
```

### CommonJS

<!-- prettier-ignore -->
```javascript
const rand = require("go-random");

rand.int(1, 6);                  // => an integer between 1 and 6
rand.pick(["a", "b"]);           // => "a" or "b"
```

Or import individual functions:

<!-- prettier-ignore -->
```javascript
const { randInt, randPick, randSample } = require("go-random");

randInt(3);                      // => an integer between 0 and 3
randInt(1, 3);                   // => an integer between 1 and 3
randPick(["a", "b", "c"]);       // => "a", "b" or "c"
randSample(["a", "b", "c"], 2);  // => two entries, without replacement
```

### Browser

Serve the included `dist` directory and use the `Random` global.

<!-- prettier-ignore -->
```html
<script src="dist/go-random.min.js"></script>
<script>
  const rand = Random;

  rand.int(3);                 // => an integer between 0 and 3
  rand.int(1, 3);              // => an integer between 1 and 3
  rand.pick(['a', 'b']);       // => "a" or "b"
</script>
```

For native browser modules, serve the `es` directory with its structure intact.

```html
<script type="module">
  import { randInt } from './es/index.js';

  console.log(randInt(1, 6));
</script>
```

### Individual imports

Every public function also has its own import path. These short paths use package
exports; see [Runtime support](#runtime-support) for their Node.js requirements. Use
the appropriate style for your module system; these examples are alternatives.

<!-- prettier-ignore -->
```javascript
import randInt from "go-random/randInt";

randInt(1, 6);                 // => an integer between 1 and 6
```

<!-- prettier-ignore -->
```javascript
const randInt = require("go-random/randInt");

randInt(1, 6);                 // => an integer between 1 and 6
```

On older CommonJS runtimes, use the physical path `require("go-random/src/randInt.js")`
or select the function from `require("go-random")`. All public functions retain
these physical paths; private helpers are unsupported implementation details.

## API summary

See the **[full API documentation](docs/API.md)** for parameters, return values, errors and examples.

{{API_SUMMARY}}

## Behaviour

### Collections and weights

Arrays use indexed positions, including holes as `undefined`. Strings use Unicode code points; Maps yield `[key, value]` entry pairs. Other finite iterables are consumed and materialised. Inputs must remain unchanged during a call; infinite iterables and callbacks that never return have no built-in work budget. Accessor, iterator and conversion errors propagate.

Array weights must match the item count. Named weights apply to ordinary records. Only positive numbers and genuine boxed Numbers are eligible; positive infinities take precedence, and excluded weights can leave no selectable item. Floating-point precision can lose very small relative weights. See [collections and weights](docs/API.md#collections-and-weights).

### Random sources

The default source is `Math.random`. Callbacks receive no arguments or receiver; bind a method first if it needs `this`, or pass a closure. Custom sources must return primitive finite numbers in `[0, 1)`; invalid types or ranges throw, and source exceptions propagate. Some empty, singleton or endpoint results need no draw. Integer sampling can make repeated draws and throws after 128 rejected candidates. Exact sequences and draw counts are not upgrade contracts.

This library is **not cryptographically secure** and does not certify a source's entropy, independence or statistical quality. See [random sources](docs/API.md#random-sources) for source injection and validation.

### Namespace aliases

Default/CommonJS namespaces and `createRandom()` objects expose aliases such as `int`, `pick` and `shuffle`. Named ESM imports and individual subpaths keep canonical names such as `randInt`. See [namespace aliases](docs/API.md#namespace-aliases) for the complete mapping.

## TypeScript

Declarations are included for TypeScript 5.4 or later. Focused imports require `moduleResolution` set to `Node16`, `NodeNext` or `Bundler`. With legacy `node`/`node10` resolution, import from the bare `go-random` root; default-import interop follows your TypeScript settings. Collection calls infer item types; general arrays and array-like inputs include possible `undefined` holes. Guard results before use.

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

Typed consumers use the root or focused function imports; standalone UMD files and the browser global have no declaration entry. `RandomSource` rejects an explicitly required receiver; bind or wrap such methods before passing them.

Broad `unknown` or `object` inputs retain conservative types. Fixed tuples keep known slots. Runtime validation still applies, and types cannot describe undisclosed properties or concurrent mutation. See [TypeScript details](docs/API.md#typescript) for structural strings, iterators, enums and in-place array limitations.

## Performance

Unweighted array selection takes expected O(1) time. One-off weighted selection takes O(n) overall; use [`createPicker`](docs/API.md#createpickercollection-ratios-random) to preprocess repeated draws. Other supported collections are materialised for selection; convert a reused large iterable or array-like input once outside a hot loop. Weight arithmetic uses floating-point numbers, so very small weights relative to large ones can be lost to precision. From a source checkout, run `npm run benchmark` or `npm run benchmark:features` to measure current workloads.

## Migration

Version 2 changes the supported collection, weight and random-source contracts. Read the [migration guide](MIGRATION.md) and [changelog](CHANGELOG.md) before upgrading from version 1.

## Development

Contributor tools require Node.js **22.16.0 or later**, separately from [consumer runtime support](#runtime-support).

```sh
npm ci
npm run docs
npm run build
npm run verify
```

Edit the overview in `scripts/README.template.md` and the full API documentation in `scripts/API.template.md`. `npm run docs` fills metadata, shares the API summary and generates navigation for `README.md` and `docs/API.md`. The build assembles the complete consumer package under `package/`, including browser bundles and declarations.

`verify` checks documentation, executable examples, coverage, types, build recovery, tooling, bundles, modules, mutations and an installed package against one tarball. For the complete gate, set `NODE8_BIN` to Node.js 8.0.0 and run `npm run verify:all`; it adds real Chrome/Chromium checks. See the [development guide](https://github.com/koyote130708/go-random/blob/HEAD/docs/project-development.md) for exact-runtime and browser setup, local installation, build design and release procedures.

The `coverage` badge reports executable source-line coverage from `npm run coverage`. The `docs` badge reports checked reference sections for all {{CALLABLE_COUNT}} public functions and {{CONSTANT_COUNT}} constants, plus {{ALIAS_COUNT}} aliases and factory methods. These are verified values, not live badges; rerun the checks when updating the candidate. Neither percentage means every branch, example or possible input has been tested.

## Further reading

- [Full API documentation](docs/API.md): signatures, parameters, return values, errors, examples and complete behaviour.
- [Changelog](CHANGELOG.md): release changes.
- [Migration guide](MIGRATION.md): changes for callers upgrading from v1.
- [Development guide](https://github.com/koyote130708/go-random/blob/HEAD/docs/project-development.md): build design, commands, benchmarks and release checks.
- [Test coverage map](https://github.com/koyote130708/go-random/blob/HEAD/docs/test-coverage.md): tested contracts and validation limits.

The npm package contains runtime files, declarations, browser bundles and consumer
documentation, including `README.md` and `docs/API.md`. Tests, benchmarks, scripts and maintainer guides stay in the source
repository.

## Licence

[MIT](LICENSE.md).
