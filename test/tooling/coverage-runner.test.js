'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

function fixture(t, source, body, parent = os.tmpdir()) {
  const temp = fs.mkdtempSync(path.join(parent, 'random-coverage-test-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  for (const dir of ['scripts/lib', 'src', 'test']) fs.mkdirSync(path.join(temp, dir), { recursive: true });
  fs.copyFileSync(path.join(root, 'scripts/test.js'), path.join(temp, 'scripts/test.js'));
  fs.copyFileSync(
    path.join(root, 'scripts/lib/execution-reporter.js'),
    path.join(temp, 'scripts/lib/execution-reporter.js')
  );
  for (const name of fs.readdirSync(path.join(root, 'scripts/lib')).filter((name) => /^coverage.*\.js$/.test(name))) {
    fs.copyFileSync(path.join(root, 'scripts/lib', name), path.join(temp, 'scripts/lib', name));
  }
  fs.writeFileSync(path.join(temp, 'src/fixture.js'), source);
  fs.writeFileSync(path.join(temp, 'index.js'), 'module.exports = require("./src/fixture.js");\n');
  fs.writeFileSync(
    path.join(temp, 'test/fixture.test.js'),
    'const {test} = require("node:test"); const assert = require("node:assert/strict");\n' +
      'test("coverage fixture", () => {' +
      body +
      '});\n'
  );
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  return {
    temp,
    run: (...flags) => {
      const result = spawnSync(process.execPath, [path.join(temp, 'scripts/test.js'), ...flags], {
        cwd: temp,
        encoding: 'utf8',
        env
      });
      assert.ifError(result.error);
      assert.equal(result.signal, null, result.stdout + result.stderr);
      return result;
    }
  };
}

function branchFixture(t, count = 1, missed = 0) {
  return fixture(
    t,
    'module.exports = values => [' + Array.from({ length: count }, (_, i) => `values[${i}] ? 1 : 0`).join(',') + '];',
    `const fn = require("../index.js"); fn(Array(${count}).fill(true)); ` +
      `fn(Array(${count}).fill(false).fill(true, ${count - missed}));`
  );
}

test('coverage gate rejects one missed branch even when all lines and functions are covered', (t) => {
  const { run } = branchFixture(t, 500, 1);
  const result = run('--coverage');
  assert.match(result.stdout, /^TAP version 13/m);
  assert.match(result.stdout, /^# tests 1$/m);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /branch coverage \d+\/\d+ is below 100%/i);
});

test('coverage gate rejects absent source coverage', (t) => {
  const { run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(1, 1);');
  const result = run('--coverage');
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
});

test('coverage gate preserves failing test status with fully covered source', (t) => {
  const { run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(require("../index.js")(), 2);');
  const result = run('--coverage');
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /^not ok 1 - coverage fixture$/m);
  assert.match(result.stdout, /^# fail 1$/m);
});

test('coverage gate retains the 100% line floor', (t) => {
  const { run } = fixture(
    t,
    'module.exports = [' +
      Array(499).fill('() => 1').join(',') +
      ', value => {\nif (value) {\nreturn 2;\n}\nreturn 1;\n}];',
    'for (const fn of require("../index.js")) fn(false);'
  );
  const result = run('--coverage');
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /line coverage/i);
});

test('coverage gate retains the 100% function floor', (t) => {
  const { run } = fixture(
    t,
    'module.exports = [' + Array(500).fill('() => 1').join(',') + '];',
    'const functions = require("../index.js"); for (const fn of functions.slice(0, -1)) fn();'
  );
  const result = run('--coverage');
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /function coverage/i);
});

test('coverage gate preserves a caller reporter with an implicit stdout destination', (t) => {
  const { run } = branchFixture(t);
  const result = run('--coverage', '--test-reporter', 'spec');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout, /^TAP version 13/m);
  assert.match(result.stdout, /coverage fixture/);
});

test('coverage gate preserves multiple caller reporters and destinations', (t) => {
  const { temp, run } = branchFixture(t);
  const tap = path.join(temp, 'results.tap');
  const result = run(
    '--coverage',
    '--test-reporter=tap',
    '--test-reporter-destination',
    tap,
    '--test-reporter',
    'spec',
    '--test-reporter-destination=stdout'
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /coverage fixture/);
  assert.match(fs.readFileSync(tap, 'utf8'), /^# tests 1$/m);
});

test('ordinary test runs retain default TAP output', (t) => {
  const { run } = fixture(t, '', 'assert.equal(1, 1);');
  const result = run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^TAP version 13/m);
  assert.match(result.stdout, /^# tests 1$/m);
});

test('coverage gate rejects an unimported root entry', (t) => {
  const { temp, run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(require("../src/fixture.js")(), 1);');
  const result = run('--coverage');
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /missing source coverage/i);
  assert(result.stderr.includes(path.join(temp, 'index.js')), result.stderr);
});

for (const name of ['uncovered.js', 'nested/uncovered.js']) {
  test(`coverage gate rejects an unimported source file: ${name}`, (t) => {
    const { temp, run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(require("../index.js")(), 1);');
    const file = path.join(temp, 'src', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'module.exports = () => 2;');
    const result = run('--coverage');
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, /missing source coverage/i);
    assert(result.stderr.includes(file), result.stderr);
  });
}

test('coverage gate accepts complete nested source coverage and ignores non-JavaScript files', (t) => {
  const { temp, run } = fixture(
    t,
    'module.exports = () => 1;',
    'assert.equal(require("../index.js")(), 1); assert.equal(require("../src/nested/fixture.js")(), 2);'
  );
  fs.mkdirSync(path.join(temp, 'src/nested'));
  fs.writeFileSync(path.join(temp, 'src/nested/fixture.js'), 'module.exports = () => 2;');
  fs.writeFileSync(path.join(temp, 'src/nested/README.md'), 'Not executable source.');
  const result = run('--coverage');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('coverage gate cannot hide an unimported source by adding a coverage exclusion', (t) => {
  const { temp, run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(require("../index.js")(), 1);');
  fs.writeFileSync(path.join(temp, 'src/excluded.js'), 'module.exports = () => 2;');
  const result = run('--coverage', '--test-coverage-exclude=src/excluded.js');
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /missing source coverage/i);
});

test('coverage gate rejects extra files that would change the source-only denominator', (t) => {
  const { temp, run } = fixture(
    t,
    'module.exports = () => 1;',
    'assert.equal(require("../index.js")(), 1); assert.equal(require("../scripts/extra.js")(), 2);'
  );
  // Node can exclude test files from coverage even when they are explicitly included.
  fs.writeFileSync(path.join(temp, 'scripts/extra.js'), 'module.exports = () => 2;');
  const result = run('--coverage', '--test-coverage-include=scripts/extra.js');
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /unexpected file in source coverage/i);
});

test('coverage ignores preserved experiments at every source depth', (t) => {
  const { temp, run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(require("../index.js")(), 1);');
  for (const relative of [
    'src/temp/probe.js',
    'src/.tmp/probe.js',
    'src/nested/temp/probe.js',
    'src/nested/.tmp/probe.js'
  ]) {
    const file = path.join(temp, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'module.exports = () => 7;');
  }
  const result = run('--coverage');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.readFileSync(path.join(temp, 'src/temp/probe.js'), 'utf8'), 'module.exports = () => 7;');
});

test('coverage excludes experiments relative to the checkout, not its ancestors', (t) => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'random-coverage-location-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const directory = path.join(parent, '.tmp');
  fs.mkdirSync(directory);
  const { run } = fixture(t, 'module.exports = () => 1;', 'assert.equal(require("../index.js")(), 1);', directory);
  const result = run('--coverage');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
