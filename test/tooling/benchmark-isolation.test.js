'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

function execute(body, environment = {}) {
  const env = { ...process.env, ...environment };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, ['-e', body], { cwd: root, env, encoding: 'utf8', timeout: 10000 });
}

for (const kind of ['unresolvable', 'side effects']) {
  test('feature benchmarks ignore the unit-test entry override: ' + kind, (t) => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-benchmark-isolation-'));
    t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
    const entry = path.join(temp, 'unrelated.js');
    const marker = path.join(temp, 'loaded');
    if (kind === 'side effects') {
      fs.writeFileSync(
        entry,
        `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'loaded'); module.exports = {};\n`
      );
    }
    // Exercise real workload factories, not their iteration counts or a timing assertion.
    const result = execute(
      `
      const cases = require('./benchmarks/features.js');
      for (const [, , make] of cases) {
        const op = make();
        const value = op();
        require('node:assert/strict').equal(typeof value, 'number');
      }
    `,
      { GO_RANDOM_ENTRY: entry }
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(fs.existsSync(marker), false, 'benchmark must not load the unrelated test entry');
  });
}

test('feature workload factories restart deterministic inputs for each batch', () => {
  const cases = require('../../benchmarks/features.js');
  for (const [name, , make] of cases) {
    const first = make();
    const second = make();
    for (let i = 0; i < 8; i++) assert.equal(first(), second(), name);
  }
});

function featureRunnerFixture(t, shouldThrow) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-benchmark-batch-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  fs.mkdirSync(path.join(temp, 'scripts'));
  fs.mkdirSync(path.join(temp, 'benchmarks'));
  fs.copyFileSync(path.join(root, 'scripts/benchmark-features.js'), path.join(temp, 'scripts/benchmark-features.js'));
  fs.writeFileSync(
    path.join(temp, 'clock.cjs'),
    `
    global.clock = 0;
    Object.defineProperty(require('node:perf_hooks').performance, 'now', { value: () => global.clock });
  `
  );
  fs.writeFileSync(
    path.join(temp, 'benchmarks/features.js'),
    `
    module.exports = [['bounded setup workload', 3, () => {
      let count = 0;
      const operation = () => { global.clock += 2; count++; return 1; };
      operation.afterBatch = () => {
        if (count !== 3) throw Error('incomplete batch');
        if (${shouldThrow}) throw Error('invalid setup result');
        global.clock += 1000;
        return 7;
      };
      return operation;
    }]];
  `
  );
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(
    process.execPath,
    ['--require', path.join(temp, 'clock.cjs'), path.join(temp, 'scripts/benchmark-features.js')],
    {
      cwd: temp,
      env,
      encoding: 'utf8',
      timeout: 10000
    }
  );
}

test('feature benchmark consumes setup results after, not during, each timed batch', (t) => {
  const result = featureRunnerFixture(t, false);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.results[0].samplesMs, Array(7).fill(6));
  assert.equal(report.sink, 90); // 9 batches x (3 operation results + 7 post-batch observation).
});

test('feature benchmark fails when a post-batch result observation fails', (t) => {
  const result = featureRunnerFixture(t, true);
  assert.equal(result.error, undefined);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /invalid setup result/);
});

test('direct, alias and bound feature batches receive equal restarted source sequences', () => {
  const cases = require('../../benchmarks/features.js');
  const selected = cases.filter(([name]) => name.endsWith('0..100') || name.endsWith('0..100 (setup excluded)'));
  assert.equal(selected.length, 4);
  const sequences = selected.map(([, , make]) => {
    const op = make();
    return Array.from({ length: 32 }, () => op());
  });
  for (const values of sequences) assert.deepEqual(values, sequences[0]);
});
