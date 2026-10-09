'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-benchmark-input-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'scripts'));
  fs.mkdirSync(path.join(directory, 'benchmarks'));
  fs.copyFileSync(path.join(root, 'benchmarks/seeded.js'), path.join(directory, 'benchmarks/seeded.js'));
  fs.copyFileSync(path.join(root, 'scripts/benchmark.js'), path.join(directory, 'scripts/benchmark.js'));
  fs.cpSync(path.join(root, 'scripts/lib'), path.join(directory, 'scripts/lib'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'index.js'), 'exports.randBool = () => true;\n');
  // Keep the real CLI's loading and reporting paths, with a bounded workload.
  fs.writeFileSync(
    path.join(directory, 'benchmarks/hot-paths.js'),
    'module.exports = [["randBool", 1, R => () => { if (R.randBool() !== true) throw Error("Wrong library entry"); return 1; }]];\n'
  );
  return directory;
}

function run(directory, input) {
  const environment = { ...process.env };
  delete environment.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [path.join(directory, 'scripts/benchmark.js'), input], {
    cwd: directory,
    env: environment,
    encoding: 'utf8',
    timeout: 10000
  });
}

for (const kind of ['file', 'declared main', 'directory fallback']) {
  test('benchmark loads ' + kind + ' beside package.json', (t) => {
    const directory = fixture(t);
    const packageDirectory = path.join(directory, 'package');
    fs.mkdirSync(packageDirectory);
    // Node's file-first resolution would otherwise load this metadata.
    fs.writeFileSync(path.join(directory, 'package.json'), '{"name":"metadata-is-not-the-library"}');
    const entryName = kind === 'directory fallback' ? 'index.js' : 'entry.js';
    const entry = path.join(packageDirectory, entryName);
    fs.writeFileSync(entry, 'exports.randBool = () => true;\n');
    if (kind === 'declared main') {
      fs.writeFileSync(path.join(packageDirectory, 'package.json'), '{"main":"entry.js"}');
      fs.writeFileSync(path.join(packageDirectory, 'index.js'), 'throw Error("Ignored declared main");\n');
    }
    const result = run(directory, kind === 'file' ? entry : packageDirectory);
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.results.length, 1);
    assert.equal(report.results[0].name, 'randBool');
    assert.equal(report.results[0].baselineSamplesMs.length, 7);
  });
}

test('benchmark reports library loading failures with a nonzero exit', (t) => {
  const directory = fixture(t);
  const entry = path.join(directory, 'broken.js');
  fs.writeFileSync(entry, 'throw Error("fixture library failed to load");\n');
  const result = run(directory, entry);
  if (result.error) throw result.error;
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /fixture library failed to load/);
});
