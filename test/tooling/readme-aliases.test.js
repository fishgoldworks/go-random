'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { readDocumentation, checkDocumentation: checkReadme } = require('./documentation-fixture.js');
const consumer = require('../../scripts/package-layout.js').consumerRoot();
const aliases = {
  int: 'randInt',
  float: 'randFloat',
  bool: 'randBool',
  string: 'randStr',
  date: 'randDate',
  index: 'randIndex',
  pick: 'randPick',
  chance: 'randChance',
  shuffle: 'randShuffle',
  shuffleInPlace: 'randShuffleInPlace',
  sample: 'randSample'
};
const signatures = Object.fromEntries(
  [...fs.readFileSync(path.join(consumer, 'docs/API.md'), 'utf8').matchAll(/^### `(\w+)\(([^\n]*)\)`$/gm)].map(
    (match) => [
      match[1],
      (match[1] + match[2])
        .toLowerCase()
        .replace(/[^\w -]/g, '')
        .replace(/ /g, '-')
    ]
  )
);
function aliasRow(alias, name) {
  const target = '](#' + signatures[name] + ')';
  return '| [`' + alias + '`' + target + ' | [`' + name + '`' + target + ' |';
}
const table = [
  '| Alias | Existing function |',
  '| --- | --- |',
  ...Object.entries(aliases).map(([alias, name]) => aliasRow(alias, name))
].join('\n');
function fixture(t, mutation = '') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'readme-aliases-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(consumer, root, { recursive: true });
  fs.appendFileSync(
    path.join(root, 'index.js'),
    '\n' +
      Object.entries(aliases)
        .map(([alias, name]) => 'exports.' + alias + ' = exports.' + name + ';')
        .join('\n') +
      '\n' +
      mutation
  );
  const document = readDocumentation(root);
  return {
    root,
    document: document.includes('| Alias | Existing function |') ? document : document + '\n' + table + '\n'
  };
}
test('README: the complete alias mapping verifies without counting aliases as functions', async (t) => {
  const { root, document } = fixture(t);
  const result = await checkReadme(document, { root });
  assert.equal(result.aliases, 11);
  assert.equal(result.functions, 13);
});
for (const [name, transform, pattern] of [
  ['missing mapping', (text) => text.replace(aliasRow('int', 'randInt') + '\n', ''), /alias mapping/i],
  ['wrong mapping', (text) => text.replace(aliasRow('int', 'randInt'), aliasRow('int', 'randFloat')), /alias mapping/i],
  [
    'wrong alias link',
    (text) => text.replace('[`int`](#randintmin-max-random) |', '[`int`](#randfloatmin-max-decimalplaces-random) |'),
    /alias mapping/i
  ],
  ['duplicate mapping', (text) => text + '\n' + aliasRow('int', 'randInt') + '\n', /alias mapping/i],
  ['unintended synonym', (text) => text + '\n' + aliasRow('integer', 'randInt') + '\n', /alias mapping/i],
  [
    'inflated function count',
    (text) => text.replace(/all 13 public\s+functions/, 'all 24 public functions'),
    /function count/i
  ]
])
  test('README: rejects ' + name, async (t) => {
    const { root, document } = fixture(t);
    const changed = transform(document);
    assert.notEqual(changed, document, 'Fixture must change the relevant documentation');
    await assert.rejects(checkReadme(changed, { root }), pattern);
  });
for (const [name, mutation, pattern] of [
  ['missing alias', 'delete exports.int;', /alias int/],
  ['wrapped alias', 'exports.int = function () { return exports.randInt.apply(null, arguments); };', /alias int/],
  ['wrong alias target', 'exports.int = exports.randFloat;', /alias int/],
  ['extra callable', 'exports.unintended = function () {};', /function count/i]
])
  test('README: rejects public API ' + name, async (t) => {
    const { root, document } = fixture(t, mutation);
    await assert.rejects(checkReadme(document, { root }), pattern);
  });

test('README: generator method index preserves the canonical function count', async (t) => {
  const { root, document } = fixture(t);
  const result = await checkReadme(document, { root });
  assert.equal(result.functions, 13);
  assert.equal(result.aliases, 11);
});

test('README: generator method index accepts canonical names and other local identifiers', async (t) => {
  const { root, document } = fixture(t);
  const changed = document.replace(
    /^\| \[`rand\.(\w+)\(/gm,
    (_, name) => '| [`stream.' + (aliases[name] || name) + '('
  );
  assert.notEqual(changed, document);
  const result = await checkReadme(changed, { root });
  assert.equal(result.functions, 13);
});

for (const [name, transform, pattern] of [
  [
    'missing short overload',
    (text) => text.replace(/^\| \[`rand\.int\(max\?\)`[^\n]*\n/m, ''),
    /missing generator call randInt\(max\?\)/
  ],
  [
    'missing method',
    (text) => text.replace(/^\| \[`rand\.createPicker\([^\n]*\n/m, ''),
    /missing generator call createPicker/
  ],
  [
    'wrong method name',
    (text) => text.replace('| [`rand.bool()`]', '| [`rand.chance()`]'),
    /incorrect generator method.*chance/
  ],
  [
    'wrong reference target',
    (text) =>
      text.replace(
        '| [`rand.bool()`](docs/API.md#randboolrandom) | [`randBool(random?)`](docs/API.md#randboolrandom)',
        '| [`rand.bool()`](docs/API.md#randboolrandom) | [`randBool(random?)`](docs/API.md#randchanceprobability-random)'
      ),
    /incorrect generator link.*randBool/
  ],
  [
    'wrong method target',
    (text) =>
      text.replace(
        '[`rand.bool()`](docs/API.md#randboolrandom)',
        '[`rand.bool()`](docs/API.md#randchanceprobability-random)'
      ),
    /incorrect generator method link.*bool/
  ]
])
  test('README: rejects generator method index with ' + name, async (t) => {
    const { root, document } = fixture(t);
    const changed = transform(document);
    assert.notEqual(changed, document, 'The fixture must change the generator method index');
    await assert.rejects(checkReadme(changed, { root }), pattern);
  });
