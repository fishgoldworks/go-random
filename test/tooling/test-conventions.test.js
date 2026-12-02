'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { files, inspect } = require('./test-conventions.js');

for (const declaration of ['test', 'it', 'suite', 'describe', 'test.skip', 'test.only', 'await t.test']) {
  test(`case separators recognise ${declaration} declarations`, () => {
    const first = `${declaration}("first", () => {});`,
      second = `${declaration}("second", () => {});`;
    assert.equal(inspect(first + '\n' + second).adjacentCases.length, 1);
    assert.equal(inspect(first + '\n\n' + second).adjacentCases.length, 0);
  });
}

test('conditional-return checks distinguish braces, else branches and fixture text', () => {
  assert.equal(inspect('function f(x) { if (x) return 1; }').conditionalReturns.length, 1);
  assert.equal(inspect('function f(x) { if (x) { return 1; } else return 2; }').conditionalReturns.length, 1);
  assert.equal(inspect('function f(x) { if (x) { return 1; } }').conditionalReturns.length, 0);
  const fixture = 'const source = "test(1);\\ntest(2); if (x) return 1;";';
  assert.deepEqual(inspect(fixture), { adjacentCases: [], conditionalReturns: [] });
});

test('maintained test/helper/browser code separates cases and braces conditional returns', () => {
  const root = path.resolve(__dirname, '..');
  const problems = [];
  for (const file of files(root)) {
    const result = inspect(fs.readFileSync(file, 'utf8'), file);
    for (const [rule, locations] of Object.entries(result)) {
      for (const location of locations) {
        problems.push(path.relative(root, file) + ':' + location.line + ' ' + rule);
      }
    }
  }
  assert.deepEqual(problems, []);
});
