'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawnSync } = require('node:child_process');
const parserModules = path.dirname(path.dirname(require.resolve('typescript/package.json')));
function runChecker(script) {
  return spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    timeout: 10000,
    env: { ...process.env, NODE_PATH: [parserModules, process.env.NODE_PATH].filter(Boolean).join(path.delimiter) }
  });
}
test('JSDoc result arrows retain literal and exception assertions', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'random-jsdoc-'));
  try {
    fs.mkdirSync(path.join(temp, 'scripts'));
    fs.mkdirSync(path.join(temp, 'src'));
    fs.copyFileSync(
      path.resolve(__dirname, '../../scripts/check-examples.js'),
      path.join(temp, 'scripts/check-examples.js')
    );
    fs.writeFileSync(path.join(temp, 'scripts/api.js'), 'exports.functions = ["randBool"];');
    fs.writeFileSync(
      path.join(temp, 'index.js'),
      'exports.randBool = function (value) { if (value === "error") throw new TypeError("bad input"); return false; };'
    );
    const check = (examples) => {
      fs.writeFileSync(
        path.join(temp, 'src/randBool.js'),
        '/**\n * @example\n' + examples.map((line) => ' * ' + line).join('\n') + '\n * @since 1.0.0\n */'
      );
      return runChecker(path.join(temp, 'scripts/check-examples.js'));
    };
    let result = check(['randBool(); // => true']);
    assert.notEqual(result.status, 0, 'An incorrect arrow result must fail');
    result = check(['randBool(); // => false', 'randBool("error"); // => throws TypeError']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    result = check(['randBool(); // => throws TypeError']);
    assert.notEqual(result.status, 0, 'A missing expected exception must fail');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

function publicExamples(t) {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'random-jsdoc-values-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture, 'scripts'));
  fs.mkdirSync(path.join(fixture, 'src'));
  fs.copyFileSync(
    path.resolve(__dirname, '../../scripts/check-examples.js'),
    path.join(fixture, 'scripts/check-examples.js')
  );
  fs.writeFileSync(path.join(fixture, 'scripts/api.js'), 'exports.functions = ["probe"];');
  fs.writeFileSync(
    path.join(fixture, 'index.js'),
    'module.exports = require(' + JSON.stringify(path.resolve(__dirname, '../../index.js')) + ');'
  );
  return (examples) => {
    fs.writeFileSync(
      path.join(fixture, 'src/probe.js'),
      '/**\n * @example\n' + examples.map((line) => ' * ' + line).join('\n') + '\n * @since 2.0.0\n */'
    );
    return runChecker(path.join(fixture, 'scripts/check-examples.js'));
  };
}

for (const [name, example] of [
  ['undefined array entries as null', 'randShuffle([undefined]); // => [null]'],
  ['NaN as null', 'randPick([NaN]); // => null'],
  ['Infinity as null', 'randPick([Infinity]); // => null'],
  ['negative zero as positive zero', 'randFloat(-0, -0); // => 0'],
  ['sparse entries as null', 'randPick([new Array(1)]); // => [null]'],
  ['missing undefined properties', 'randPick([{value: undefined}]); // => {}']
])
  test('JSDoc rejects ' + name, (t) => {
    const result = publicExamples(t)([example]);
    assert.notEqual(result.status, 0, 'A lossy result comparison accepted: ' + example);
    assert.match(result.stderr, /AssertionError/, result.stdout + result.stderr);
  });

test('JSDoc accepts exact values and objects returned across VM contexts', (t) => {
  const result = publicExamples(t)([
    'randFloat(-0, -0); // => -0',
    'randPick([null]); // => null',
    'randPick([undefined]); // => undefined',
    'randPick([{items: [1, null], label: "a"}]); // => {"items":[1,null],"label":"a"}',
    'const source = () => 0;',
    'const rand = createRandom(source);',
    'rand.shuffle(["a", "b"]); // => ["b", "a"]'
  ]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

// Exercise the real checker in an isolated documentation fixture, not its parser internals.
function documentedBlocks(t) {
  const run = publicExamples(t);
  return (...blocks) => run(blocks.flatMap((block, index) => (index ? ['@example', ...block] : block)));
}

test('JSDoc checks later example blocks rather than accepting only the first', (t) => {
  const result = documentedBlocks(t)(['randBool(() => 0); // => false'], ['randBool(() => 0); // => true']);
  assert.notEqual(result.status, 0, 'The incorrect second example must fail');
  assert.match(result.stderr, /AssertionError/);
});

test('JSDoc isolates examples while preserving declarations within each example', (t) => {
  const result = documentedBlocks(t)(
    ['<caption>First example</caption>', 'const value = randBool(() => 0);', 'value; // => false'],
    ['const value = randBool(() => 0.5);', 'value; // => true']
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /"exampleBlocks":\s*2/);
  assert.match(result.stdout, /"exactAssertions":\s*2/);
});

test('JSDoc executes multiline calls and ignores comment delimiters inside text', (t) => {
  const result = publicExamples(t)([
    'const address = "https://example.test/item";',
    'randPick([address]); // => "https://example.test/item"',
    'randPick([',
    '  "first",',
    '  "second"',
    '], undefined, () => 0); // => "first"',
    'const pattern = /\\/\\//;',
    'pattern.test(address); // => true'
  ]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('JSDoc checks complete statements independently on a shared line', (t) => {
  const result = publicExamples(t)(['randBool(() => 0); randBool(() => 0.5); // => false']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /AssertionError/);
});

test('JSDoc stops examples at the next documentation tag, not just since', (t) => {
  const result = publicExamples(t)(['randBool(() => 0); // => false', '@returns {boolean} The result.']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('JSDoc rejects an empty example rather than reporting success', (t) => {
  const result = publicExamples(t)(['// No executable example.']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no executable statements/i);
});

test('JSDoc reports exact, error and execution-only statements separately', (t) => {
  const result = publicExamples(t)([
    '// Setup does not itself count as an example statement.',
    'const value = randBool(() => 0);',
    'value; // => false',
    'randBool(() => 0.5); // => a boolean',
    'randBool(null); // => throws TypeError'
  ]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /"statements":\s*4/);
  assert.match(result.stdout, /"exactAssertions":\s*1/);
  assert.match(result.stdout, /"errorAssertions":\s*1/);
  assert.match(result.stdout, /"executionOnlyStatements":\s*2/);
});

for (const [name, example] of [
  ['an unknown exception name', 'randBool(() => 0); // => throws ImaginaryError'],
  ['a missing ReferenceError', 'randBool(() => 0); // => throws ReferenceError'],
  ['a missing Error', 'randBool(() => 0); // => throws Error'],
  ['an error-shaped non-error object', 'randBool(() => { throw {name: "TypeError"}; }); // => throws TypeError']
])
  test('JSDoc rejects ' + name, (t) => {
    const result = publicExamples(t)([example]);
    assert.notEqual(result.status, 0, 'An invalid exception claim must fail: ' + example);
    assert.match(result.stderr, /AssertionError/);
  });

test('JSDoc accepts native exceptions from the host and example realms', (t) => {
  const result = publicExamples(t)([
    'randBool(null); // => throws TypeError',
    'randBool(() => { throw new ReferenceError("source"); }); // => throws ReferenceError',
    'randBool(() => { throw new Error("source"); }); // => throws Error'
  ]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('JSDoc watchdog timeouts cannot satisfy expected Error annotations', (t) => {
  const result = publicExamples(t)(['randBool(() => { while (true) {} }); // => throws Error']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /timed out|ERR_SCRIPT_EXECUTION_TIMEOUT/);
});
