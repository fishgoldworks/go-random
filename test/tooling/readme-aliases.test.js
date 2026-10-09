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
const table = [
  '| Alias | Existing function |',
  '| --- | --- |',
  ...Object.entries(aliases).map(([alias, name]) => '| `' + alias + '` | [' + name + '](#' + signatures[name] + ') |')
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
  ['missing mapping', (text) => text.replace('| `int` | [randInt](#randintmin-max-random) |\n', ''), /alias mapping/i],
  [
    'wrong mapping',
    (text) =>
      text.replace(
        '| `int` | [randInt](#randintmin-max-random) |',
        '| `int` | [randFloat](#randfloatmin-max-decimalplaces-random) |'
      ),
    /alias mapping/i
  ],
  ['duplicate mapping', (text) => text + '\n| `int` | [randInt](#randintmin-max-random) |\n', /alias mapping/i],
  ['unintended synonym', (text) => text + '\n| `integer` | [randInt](#randintmin-max-random) |\n', /alias mapping/i],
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

function conciseBoundSummary(text, identifier = 'rand') {
  const shortNames = Object.fromEntries(Object.entries(aliases).map(([alias, name]) => [name, alias]));
  return text.replace(
    /\[`(?:random|rand)\.(\w+)\(/g,
    (_, name) => '[`' + identifier + '.' + (shortNames[name] || name) + '('
  );
}

test('README: source-bound summary accepts concise rand methods without losing canonical coverage', async (t) => {
  const { root, document } = fixture(t);
  const result = await checkReadme(conciseBoundSummary(document), { root });
  assert.equal(result.functions, 13);
  assert.equal(result.aliases, 11);
});

test('README: a source-bound summary validates methods rather than a chosen local identifier', async (t) => {
  const { root, document } = fixture(t);
  const result = await checkReadme(conciseBoundSummary(document, 'stream'), { root });
  assert.equal(result.functions, 13);
});

for (const method of ['int', 'createPicker'])
  test('README: rejects a missing concise bound method ' + method, async (t) => {
    const { root, document } = fixture(t);
    const renamed = conciseBoundSummary(document);
    const changed = renamed.replace(new RegExp('^\\| \\[\\x60rand\\.' + method + '\\([^\\n]*\\n', 'gm'), '');
    assert.notEqual(changed, renamed, 'The fixture must remove the bound-method row');
    await assert.rejects(
      checkReadme(changed, { root }),
      new RegExp('missing bound method ' + (aliases[method] || method))
    );
  });
