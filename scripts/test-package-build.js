'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function snapshot(directory) {
  const result = {};
  function visit(dir) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.isDirectory()) visit(file);
      else result[path.relative(directory, file)] = fs.readFileSync(file).toString('base64');
    }
  }
  visit(directory);
  return result;
}
test('complete package assembly preserves sources, replaces stale files and survives failed packing', (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-assembly-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const name of [
    'src',
    'types/api.d.ts',
    'index.js',
    'scripts',
    'package.json',
    'README.md',
    'docs/API.md',
    'LICENSE.md',
    'MIGRATION.md',
    'CHANGELOG.md'
  ]) {
    fs.mkdirSync(path.dirname(path.join(fixture, name)), { recursive: true });
    fs.cpSync(path.join(root, name), path.join(fixture, name), { recursive: true });
  }
  const environment = { ...process.env, NODE_PATH: path.join(root, 'node_modules') };
  delete environment.NODE_TEST_CONTEXT;
  delete environment.NODE_V8_COVERAGE;
  delete environment.GO_RANDOM_PACKAGE_ROOT;
  const run = (...args) => {
    const result = spawnSync(process.execPath, args, {
      cwd: fixture,
      env: environment,
      encoding: 'utf8',
      timeout: 60000
    });
    if (result.error) throw result.error;
    return result;
  };
  const before = snapshot(fixture);
  const build = run('scripts/build.js');
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const output = path.join(fixture, 'package');
  assert.ok(fs.existsSync(path.join(output, 'package.json')), 'build must assemble package/');
  for (const [name, content] of Object.entries(before))
    assert.equal(
      fs.readFileSync(path.join(fixture, name)).toString('base64'),
      content,
      'canonical input changed: ' + name
    );
  for (const name of ['es', 'dist', 'types/cjs', 'types/esm'])
    assert.equal(fs.existsSync(path.join(fixture, name)), false, 'generated root output: ' + name);
  const manifest = JSON.parse(fs.readFileSync(path.join(output, 'package.json'), 'utf8'));
  assert.equal(Object.keys(manifest.exports).length, 32);
  assert.equal(manifest.exports['.'][1], './index.js');
  assert.equal(manifest.exports['./randInt'][1], './src/randInt.js');
  assert.equal(manifest.exports['./src/randInt.js'][0].require.default, './src/randInt.js');
  assert.equal(manifest.exports['./randInt'][0].import.types, './types/esm/randInt.d.ts');
  for (const key of ['private', 'scripts', 'devDependencies'])
    assert.equal(manifest[key], undefined, key + ' must not ship');
  assert.equal(manifest.engines.node, '>=8');
  for (const file of ['README.md', 'docs/API.md'])
    assert.deepEqual(fs.readFileSync(path.join(output, file)), fs.readFileSync(path.join(fixture, file)));
  const expected = snapshot(output);
  fs.writeFileSync(path.join(output, 'obsolete.js'), 'stale');
  fs.writeFileSync(path.join(output, 'types/esm/obsolete.d.ts'), 'stale');
  const again = run('scripts/build.js');
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.deepEqual(snapshot(output), expected, 'rebuild must be deterministic and remove stale entries');
  const invalid = run('scripts/build.js', '--out-dir', path.join(fixture, 'src'));
  assert.notEqual(invalid.status, 0, 'unsupported destinations must be rejected');
  fs.appendFileSync(path.join(fixture, 'src/randInt.js'), '\nconst = invalid;\n');
  const failed = run('scripts/pack-package.js', '--out-dir', path.join(fixture, 'artifacts'));
  assert.notEqual(failed.status, 0, 'packing must fail if assembly fails');
  assert.deepEqual(snapshot(output), expected, 'failed assembly must preserve the previous complete package');
  assert.deepEqual(fs.readdirSync(path.join(fixture, 'artifacts')), [], 'failed build must not pack stale output');
  assert(!fs.readdirSync(fixture).some((name) => name.startsWith('.build-')), 'temporary staging must be cleaned');
});
test('development root rejects ordinary npm packing', () => {
  const manifest = require('../package.json');
  assert.equal(manifest.private, true);
  assert.equal(manifest.exports, undefined);
  const { npm } = require('./npm-command.js');
  assert.throws(() => npm(['pack', '--dry-run'], { cwd: root }), /pack:package/);
});
