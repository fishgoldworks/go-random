'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readDocumentation, checkDocumentation: checkReadme } = require('./documentation-fixture.js');
const root = require('../../scripts/package-layout.js').consumerRoot();
const document = readDocumentation(root);
function replace(oldText, newText) {
  assert(
    oldText instanceof RegExp ? oldText.test(document) : document.includes(oldText),
    `Fixture precondition missing: ${oldText}`
  );
  return document.replace(oldText, newText);
}
const options = { root };
test('README: current document verifies all public functions, constants, examples and imports', async () => {
  const result = await checkReadme(document, options);
  assert.equal(result.functions, 13);
  assert.equal(result.constants, 3);
  assert(result.anchors >= 70);
  assert(result.javascriptBlocks >= 37);
  assert(result.exactAssertions >= 100);
  assert(result.errorAssertions >= 30);
  assert(result.typescriptBlocks >= 1);
  assert(result.browserBlocks >= 2);
});
for (const [name, oldText, newText, pattern] of [
  [
    'cross-document Contents link',
    '- [API summary](#api-summary)',
    '- [API summary](#api-summary)\n- [Full API documentation](docs/API.md)',
    /Contents must link within the current document/
  ],
  ['missing public section', '### `randPick(collection?, ratios?, random?)`\n', '### `Pick a value`\n', /randPick/],
  ['missing constant section', '### `DEFAULT_STRING_LENGTH`\n', '### `Missing constant`\n', /DEFAULT_STRING_LENGTH/],
  ['broken anchor', '(#randintmin-max-random)', '(#missing-function)', /missing-function/],
  [
    'wrong exact result',
    /randBool\(\(\) => 0\);[ \t]+\/\/ => false/,
    'randBool(() => 0);       // => true',
    /randBool/
  ],
  ['bad import', 'from "go-random/randInt"', 'from "go-random/not-an-export"', /not-an-export/],
  [
    'JavaScript error',
    /randBool\(\);[ \t]+\/\/ => true or false/,
    'notAnExport();           // => true or false',
    /notAnExport/
  ],
  [
    'TypeScript error',
    'const selectedUsers = randSample(users, 2);',
    'const selectedUsers: string = randSample(users, 2);',
    /TypeScript/
  ],
  ['broken browser script path', 'src="dist/go-random.min.js"', 'src="dist/missing.js"', /missing.js/]
])
  test(`README: detects ${name}`, async () => {
    await assert.rejects(checkReadme(replace(oldText, newText), options), pattern);
  });
test('README: missing expected exception fails rather than being counted', async () => {
  await assert.rejects(
    checkReadme(document + '\n```javascript\nrandBool(() => 0); // => throws TypeError\n```\n', options),
    /TypeError/
  );
});
test('README: unsupported expected-error name fails explicitly', async () => {
  await assert.rejects(
    checkReadme(document + '\n```javascript\nrandBool(); // => throws ImaginaryError\n```\n', options),
    /ImaginaryError/
  );
});
test('README: deterministic undefined results are checked', async () => {
  await assert.rejects(
    checkReadme(document + '\n```javascript\nrandBool(() => 0); // => undefined\n```\n', options),
    /undefined/
  );
});
test('README: multiline statements are executed with their shared block context', async () => {
  const result = await checkReadme(
    document + '\n```javascript\nconst list = [\n "a",\n "b"\n];\nrandPick(list, undefined, () => 0); // => "a"\n```\n',
    options
  );
  assert(result.exactAssertions >= 101);
});
test('README: local links must resolve', async () => {
  await assert.rejects(
    checkReadme(document + '\n[Missing local file](DOES-NOT-EXIST.md)\n', options),
    /DOES-NOT-EXIST/
  );
});

test('README: missing named exports fail even when an import is not called', async () => {
  await assert.rejects(
    checkReadme(document + '\n```javascript\nimport { definitelyNotExported } from "go-random";\n```\n', options),
    /definitelyNotExported/
  );
});
test('README: unclosed example fences fail explicitly', async () => {
  await assert.rejects(checkReadme(document + '\n```javascript\nrandInt(1, 6);\n', options), /fence/);
});

test('README: API summary must include return types', async () => {
  await assert.rejects(
    checkReadme(document.replaceAll('| API | Description | Returns |', '| API | Description |'), options),
    /summary schema/
  );
});
test('README: changed signatures cannot conceal duplicate function sections', async () => {
  await assert.rejects(
    checkReadme(document + '\n### `randBool(other)`\n', options),
    /duplicate public section randBool/
  );
});
test('README: alias summary coverage is independent of its mapping table', async () => {
  const changed = document.replace(/^\| \[\x60int\x60\]\(docs\/API\.md#[^)]+\).*\n/m, '');
  assert.notEqual(changed, document);
  await assert.rejects(checkReadme(changed, options), /missing alias summary int/);
});

test('README: error-shaped values are not accepted as built-in exceptions', async () => {
  const example = 'randBool(() => { throw {name: "TypeError"}; }); // => throws TypeError';
  const changed = document.replace('## Usage', '```javascript\n' + example + '\n```\n\n## Usage');
  await assert.rejects(checkReadme(changed, options), /expected TypeError/);
});

test('README: native exceptions across VM realms remain accepted', async () => {
  const example = [
    'randBool(null); // => throws TypeError',
    'randBool(() => { throw new ReferenceError("source"); }); // => throws ReferenceError'
  ].join('\n');
  const changed = document.replace('## Usage', '```javascript\n' + example + '\n```\n\n## Usage');
  const result = await checkReadme(changed, options);
  assert(result.errorAssertions >= 34);
});

test('README: an incomplete throws annotation fails explicitly', async () => {
  const changed = document.replace('## Usage', '```javascript\nrandBool(() => 0); // => throws\n```\n\n## Usage');
  await assert.rejects(checkReadme(changed, options), /unsupported expected exception/);
});

test('README: execution-only statements are reported separately from asserted statements', async () => {
  const result = await checkReadme(document, options);
  assert(result.executionOnlyStatements > 0);
  assert.equal(
    result.statements,
    result.exactAssertions + result.propertyAssertions + result.errorAssertions + result.executionOnlyStatements
  );
});

test('README: watchdog timeouts cannot satisfy expected Error annotations', async () => {
  const example = 'randBool(() => { while (true) {} }); // => throws Error';
  const changed = document.replace('## Usage', '```javascript\n' + example + '\n```\n\n## Usage');
  await assert.rejects(checkReadme(changed, options), /timed out|ERR_SCRIPT_EXECUTION_TIMEOUT/);
});
