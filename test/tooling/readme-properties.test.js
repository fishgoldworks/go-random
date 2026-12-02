'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readDocumentation, checkDocumentation: checkReadme } = require('./documentation-fixture.js');
const root = require('../../scripts/package-layout.js').consumerRoot();
const document = readDocumentation(root);
// Insert before the TypeScript block so broken property claims fail promptly.
function withExample(line) {
  return document.replace('## Usage', '```javascript\n' + line + '\n```\n\n## Usage');
}
for (const [name, example] of [
  ['integer range', '99; // => an integer between 0 and 3'],
  ['integer type', '"2"; // => an integer between 0 and 3'],
  ['fractional integer', '1.5; // => an integer between 0 and 3'],
  ['finite number', 'Infinity; // => a number between 0 and Number.MAX_VALUE'],
  ['negative number range', '-5; // => a number between -2.3 and 0'],
  ['boolean alternatives', '0; // => true or false'],
  ['number alternatives', '3; // => 0, 1 or 2'],
  ['string alternatives', '"missing"; // => "a", "b" or "c"'],
  ['string length', '"123"; // => a string of 5 digits'],
  ['string characters', '"x"; // => a string of 1 digits'],
  ['binary alphabet', '"2"; // => a string of 1 binary digits'],
  ['ASCII alphabet', '"😀"; // => a string of 2 ASCII letters and digits'],
  ['date range', 'new Date(8); // => a timestamp between 0 and 7 ms'],
  ['date type', '4; // => a timestamp between 0 and 7 ms']
]) {
  test(`README: rejects an incorrect ${name} description`, async () => {
    await assert.rejects(checkReadme(withExample(example), { root }), /README/);
  });
}
test('README: validates positive property descriptions without interpreting quoted delimiters', async () => {
  const lines = [
    '2; // => an integer between 0 and 3',
    '-0.5; // => a number between -2.3 and 0',
    'false; // => true or false',
    '0.2; // => 0, 0.1, 0.2 or 0.3',
    '"a, or b"; // => "a, or b" or "c"',
    '"a"; // => "a" or "b", not a key',
    '"a0"; // => a string of 2 ASCII letters and digits',
    '"01"; // => a string of 2 binary digits',
    '"12"; // => a string of 2 digits',
    'new Date(2); // => a timestamp between 0 and 3 ms'
  ];
  const result = await checkReadme(withExample(lines.join('\n')), { root });
  assert(result.propertyAssertions >= 40);
});

for (const [name, example] of [
  ['positive zero for negative zero', '0; // => -0 or 1'],
  ['negative zero for positive zero', '-0; // => 0 or 1']
])
  test('README: scalar alternatives reject ' + name, async () => {
    await assert.rejects(checkReadme(withExample(example), { root }), /expected one of/);
  });

test('README: scalar alternatives preserve the sign of zero for valid outcomes', async () => {
  const baseline = await checkReadme(document, { root });
  const result = await checkReadme(withExample('-0; // => -0 or 1\n0; // => 0 or 1'), { root });
  assert.equal(result.propertyAssertions - baseline.propertyAssertions, 2);
});
