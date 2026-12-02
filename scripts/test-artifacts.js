'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const distribution = require('./package-layout.js').consumerRoot();
const source = require(path.join(distribution, 'index.js'));
const license = fs.readFileSync(path.join(distribution, 'LICENSE.md'), 'utf8').replace(/\r\n/g, '\n').trim();

for (const name of ['go-random.js', 'go-random.min.js']) {
  const entry = path.join(distribution, 'dist', name);
  if (!fs.existsSync(entry)) throw new Error(`Missing ${entry}; run npm run build first.`);
  const execution = spawnSync(process.execPath, [path.join(root, 'scripts', 'test.js')], {
    cwd: root,
    env: { ...process.env, GO_RANDOM_ENTRY: entry },
    encoding: 'utf8'
  });
  if (execution.error) throw execution.error;
  if (execution.status !== 0) {
    process.stderr.write(execution.stdout || '');
    process.stderr.write(execution.stderr || '');
    process.exit(execution.status || 1);
  }
  const match = execution.stdout.match(/# tests (\d+)/);
  console.log(`${name}: ${match ? match[1] : 'all'} public-API tests passed`);

  const text = fs.readFileSync(entry, 'utf8');
  assert.ok(text.includes(license), 'Standalone bundle must preserve the full licence notice: ' + name);
  const browserGlobal = {};
  vm.runInNewContext(text, browserGlobal, { filename: name, timeout: 5000 });
  let amdExports;
  const define = (dependencies, factory) => {
    assert.equal(dependencies.length, 0);
    amdExports = factory();
  };
  define.amd = {};
  vm.runInNewContext(text, { define }, { filename: name, timeout: 5000 });
  const exportsOnly = { exports: {} };
  vm.runInNewContext(text, exportsOnly, { filename: name, timeout: 5000 });
  assert.equal(Object.hasOwn(browserGlobal, 'Random'), false);
  assert.equal(Object.hasOwn(exportsOnly.exports, 'Random'), false);
  for (const api of [browserGlobal.goRandom, amdExports, exportsOnly.exports.goRandom]) {
    assert.deepEqual(Object.keys(api).sort(), Object.keys(source).sort());
    assert.equal(
      api.randBool(() => 0.5),
      true
    );
    assert.equal(
      api.randInt(0, 7, () => 0.5),
      4
    );
    assert.equal(api.randFloat(0.29, 0.29, 2), 0.29);
    assert.equal(api.randDate(0, 7, () => 0.5).getTime(), 4);
    assert.equal(api.randStr(3, '😀'), '😀😀😀');
    assert.equal(
      api.randIndex(['a', 'b'], [0, 1], () => 0),
      1
    );
    assert.equal(
      api.randPick({ a: 'a', b: 'b' }, { b: 1 }, () => 0),
      'b'
    );
  }
  console.log(`${name}: browser-global, AMD and exports-only VM smoke tests passed`);
}
const { readableLength, minifiedLength } = require('./lib/artifact-contract.js').checkSourceMap(distribution);
console.log(
  'Compression: ' +
    readableLength +
    ' -> ' +
    minifiedLength +
    ' characters; browser source maps match authored sources.'
);
