'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

function fixture(t, files = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'random-test-runner-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  for (const dir of ['scripts/lib', 'test/tooling', 'test/helpers']) {
    fs.mkdirSync(path.join(temp, dir), { recursive: true });
  }
  for (const name of [
    'scripts/test.js',
    'scripts/test-tooling.js',
    'scripts/lib/coverage.js',
    'test/helpers/helpers.js'
  ]) {
    fs.copyFileSync(path.join(root, name), path.join(temp, name));
  }
  fs.writeFileSync(path.join(temp, 'index.js'), 'module.exports = {};');
  for (const [name, source] of Object.entries(files)) {
    const dest = path.join(temp, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, source);
  }
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  delete env.GO_RANDOM_ENTRY;
  return {
    temp,
    run(script, flags = [], overrides = {}) {
      const result = spawnSync(process.execPath, [path.join(temp, script), ...flags], {
        cwd: os.tmpdir(),
        env: { ...env, ...overrides },
        encoding: 'utf8',
        timeout: 10000
      });
      assert.ifError(result.error);
      assert.equal(result.signal, null, result.stdout + result.stderr);
      return result;
    }
  };
}

for (const [script, dir, message] of [
  ['scripts/test.js', 'test', 'No unit test files found'],
  ['scripts/test-tooling.js', 'test/tooling', 'No tooling test files found']
]) {
  test(`${script} fails closed when its intended test set is empty`, (t) => {
    const otherDir = dir === 'test' ? 'test/tooling' : 'test';
    const { run } = fixture(t, {
      [`${otherDir}/outside.test.js`]: 'require("node:test")("OUTSIDE THE SELECTED SUITE", () => {});'
    });
    const result = run(script);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert(result.stderr.includes(message), result.stderr);
    assert.doesNotMatch(result.stdout, /OUTSIDE THE SELECTED SUITE/);
  });

  test(`${script} selects only its direct test files and works outside the checkout cwd`, (t) => {
    const { run } = fixture(t, {
      [`${dir}/one.test.js`]: 'require("node:test")("DIRECT TEST ONE", () => {});',
      [`${dir}/two.test.js`]: 'require("node:test")("DIRECT TEST TWO", () => {});',
      [`${dir}/helper.js`]: 'throw new Error("A helper must not be auto-discovered");',
      [`${dir}/nested/not-selected.test.js`]: 'throw new Error("Nested suites have their own runner");'
    });
    const result = run(script);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /DIRECT TEST ONE/);
    assert.match(result.stdout, /DIRECT TEST TWO/);
    assert.match(result.stdout, /(?:#|\u2139) tests 2\b/);
  });

  test(`${script} propagates a test failure`, (t) => {
    const { run } = fixture(t, {
      [`${dir}/fail.test.js`]:
        'require("node:test")("EXPECTED FAILURE", () => { throw new Error("failure control"); });'
    });
    const result = run(script);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /failure control/);
  });
}

test('unit runner rejects invalid Node flags instead of silently dropping them', (t) => {
  const { run } = fixture(t, { 'test/one.test.js': 'require("node:test")("one", () => {});' });
  const result = run('scripts/test.js', ['--not-a-real-node-option']);
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /bad option|unknown option/i);
});

for (const [name, value] of [
  ['root', 'root'],
  ['CommonJS candidate', 'cjs'],
  ['ESM candidate', 'esm']
]) {
  test(`unit helper routes the public API to the ${name}`, (t) => {
    const { temp, run } = fixture(t, {
      'index.js': 'module.exports = { marker: "root" };',
      'candidate.cjs': 'module.exports = { marker: "cjs" };',
      'candidate.mjs': 'export default { marker: "esm" };',
      'test/entry.test.js':
        'const {library, assert}=require("./helpers/helpers.js"); ' +
        'require("node:test")("entry route", () => assert.equal(library.marker, process.env.EXPECTED_ENTRY));'
    });
    const env = { EXPECTED_ENTRY: value };
    if (value !== 'root') env.GO_RANDOM_ENTRY = path.join(temp, `candidate.${value === 'esm' ? 'mjs' : 'cjs'}`);
    const result = run('scripts/test.js', [], env);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}

test('unit helper does not silently fall back when an explicit candidate is missing', (t) => {
  const { temp, run } = fixture(t, {
    'index.js': 'module.exports = { marker: "root" };',
    'test/entry.test.js': 'require("./helpers/helpers.js");'
  });
  const result = run('scripts/test.js', [], { GO_RANDOM_ENTRY: path.join(temp, 'missing.js') });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /MODULE_NOT_FOUND|Cannot find module/);
});
