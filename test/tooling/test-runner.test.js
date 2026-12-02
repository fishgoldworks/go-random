'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const inheritedIsolation = {
  skip: process.allowedNodeEnvironmentFlags.has('--experimental-test-isolation')
    ? false
    : 'Native runtime disallows test isolation in NODE_OPTIONS'
};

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
    'scripts/lib/execution-reporter.js',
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
    run(script, flags = [], overrides = {}, nodeFlags = []) {
      const result = spawnSync(process.execPath, [...nodeFlags, path.join(temp, script), ...flags], {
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
      'test/build.test.js': 'throw new Error("Build suites have their own gate");',
      [`${otherDir}/outside.test.js`]: 'require("node:test")("OUTSIDE THE SELECTED SUITE", () => {});'
    });
    const result = run(script);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert(result.stderr.includes(message), result.stderr);
    assert.doesNotMatch(result.stdout, /OUTSIDE THE SELECTED SUITE/);
  });

  test(`${script} selects only its direct test files and works outside the checkout cwd`, (t) => {
    const { run } = fixture(t, {
      'test/build.test.js': 'throw new Error("Build suites have their own gate");',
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

for (const flags of [['--test-name-pattern=missing'], ['--test-skip-pattern=selected']]) {
  test(`unit runner rejects a filter selecting no callbacks: ${flags[0]}`, (t) => {
    const { temp, run } = fixture(t, {
      'test/one.test.js': 'require("node:test")("selected", () => require("node:fs").writeFileSync("executed", "yes"));'
    });
    const result = run('scripts/test.js', flags);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.equal(fs.existsSync(path.join(temp, 'executed')), false);
    assert.match(result.stderr, /No selected test cases completed/);
  });
}

for (const [name, source] of [
  ['before registration', 'process.exit(0);'],
  ['with pending callbacks', 'require("node:test")("pending", () => {}); process.exit(0);'],
  ['inside a callback', 'require("node:test")("unfinished", () => {process.exit(0);});']
]) {
  test(`unit runner rejects premature zero exit ${name}, even when another file passes`, (t) => {
    const { temp, run } = fixture(t, {
      'test/early.test.js': source,
      'test/valid.test.js':
        'require("node:test")("completed sibling", () => require("node:fs").writeFileSync("sibling-executed", "yes"));'
    });
    const result = run('scripts/test.js');
    assert.equal(fs.readFileSync(path.join(temp, 'sibling-executed'), 'utf8'), 'yes');
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /Test worker did not finish: .*early\.test\.js/);
  });
}

for (const isolation of [[], ['--experimental-test-isolation=none']]) {
  test(`unit runner preserves a valid filtered run ${isolation.join(' ')}`, (t) => {
    const { temp, run } = fixture(t, {
      'test/one.test.js':
        'require("node:test")("selected", () => require("node:fs").writeFileSync("executed", "yes"));',
      'test/two.test.js': 'require("node:test")("excluded", () => {throw Error("must be filtered");});'
    });
    const result = run('scripts/test.js', [...isolation, '--test-name-pattern', '^selected$']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(fs.readFileSync(path.join(temp, 'executed'), 'utf8'), 'yes');
    assert.match(result.stdout, /selected/);
  });
}

test('unit runner preserves explicit skip/todo outcomes and caller reporter destinations', (t) => {
  const { temp, run } = fixture(t, {
    'test/one.test.js':
      'const {test}=require("node:test"); test.skip("optional capability",()=>{throw Error("skip body");}); test.todo("planned");'
  });
  const report = path.join(temp, 'custom-report.txt');
  const result = run('scripts/test.js', ['--test-reporter=spec', '--test-reporter-destination', report]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const text = fs.readFileSync(report, 'utf8');
  assert.match(text, /optional capability/);
  assert.match(text, /planned/);
  assert.match(text, /skipped 1/);
  assert.match(text, /todo 1/);
});

test('unit runner preserves native file sharding and verifies only the selected workers', (t) => {
  const { temp, run } = fixture(t, {
    'test/one.test.js':
      'require("node:test")("first", () => require("node:fs").writeFileSync("first-executed", "yes"));',
    'test/two.test.js':
      'require("node:test")("second", () => require("node:fs").writeFileSync("second-executed", "yes"));'
  });
  const result = run('scripts/test.js', ['--test-shard=1/2']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(['first-executed', 'second-executed'].filter((name) => fs.existsSync(path.join(temp, name))).length, 1);
});

for (const option of [
  '--experimental-test-isolation=none',
  '"--experimental-test-isolation=none"',
  '--experimental-test-isolation="none"',
  '--experimental-test-isolation none',
  '--experimental_test_isolation=none'
]) {
  test(`unit runner preserves isolation inherited through NODE_OPTIONS: ${option}`, inheritedIsolation, (t) => {
    const { temp, run } = fixture(t, {
      'test/one.test.js': 'require("node:test")("selected", () => require("node:fs").writeFileSync("executed", "yes"));'
    });
    const result = run('scripts/test.js', [], { NODE_OPTIONS: option });
    assert.equal(fs.readFileSync(path.join(temp, 'executed'), 'utf8'), 'yes');
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}

test('unit runner honours CLI isolation precedence over NODE_OPTIONS', inheritedIsolation, (t) => {
  const { run } = fixture(t, {
    'test/early.test.js': 'process.exit(0);',
    'test/valid.test.js': 'require("node:test")("completed", () => {});'
  });
  const result = run('scripts/test.js', ['--experimental-test-isolation=process'], {
    NODE_OPTIONS: '--experimental-test-isolation=none'
  });
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Test worker did not finish: .*early\.test\.js/);
});

test('unit runner does not treat an isolation spelling inside a quoted preload path as an option', (t) => {
  const { temp, run } = fixture(t, {
    'preload --experimental-test-isolation=none.cjs': '',
    'test/early.test.js': 'process.exit(0);',
    'test/valid.test.js': 'require("node:test")("completed", () => {});'
  });
  const preload = path.join(temp, 'preload --experimental-test-isolation=none.cjs').replaceAll('\\', '\\\\');
  const result = run('scripts/test.js', [], { NODE_OPTIONS: `--require="${preload}"` });
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Test worker did not finish: .*early\.test\.js/);
});

test('unit runner executes callbacks from a real outer node:test worker and retains API/environment overrides', (t) => {
  const { temp, run } = fixture(t, {
    'candidate.cjs': 'module.exports = {marker:"candidate"};',
    'test/one.test.js':
      'const {assert,library}=require("./helpers/helpers.js"); require("node:test")("independent",()=>{' +
      'assert.equal(library.marker,"candidate"); assert.equal(process.env.CUSTOM_RUNNER_VALUE,"retained");' +
      'require("node:fs").writeFileSync("nested-executed","yes");});',
    'outer.cjs':
      'const {test}=require("node:test"), assert=require("node:assert/strict"), cp=require("node:child_process"), path=require("node:path"),fs=require("node:fs");' +
      'test("real outer worker",()=>{assert(process.env.NODE_TEST_CONTEXT);' +
      'const child=cp.spawnSync(process.execPath,[path.join(__dirname,"scripts/test.js")],{cwd:__dirname,encoding:"utf8",env:{...process.env,GO_RANDOM_ENTRY:path.join(__dirname,"candidate.cjs"),CUSTOM_RUNNER_VALUE:"retained"}});' +
      'assert.equal(child.status,0,child.stdout+child.stderr); assert.equal(fs.readFileSync(path.join(__dirname,"nested-executed"),"utf8"),"yes");' +
      'assert.doesNotMatch(child.stderr,/recursive.*test|node:test.*within/i);});'
  });
  const result = run('outer.cjs', [], {}, ['--test']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.readFileSync(path.join(temp, 'nested-executed'), 'utf8'), 'yes');
});
