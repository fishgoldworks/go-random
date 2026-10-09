'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const contracts = path.join(root, 'test/compatibility/capability-contracts.js');
const worker = fs.readFileSync(path.join(root, 'test/compatibility/capability-consumer.js'), 'utf8');
const { scenarios } = require(contracts);

function runScenario(entry, scenario, executable = process.execPath) {
  entry = path.resolve(entry);
  const mode =
    path.basename(path.dirname(entry)) === 'dist' ? 'umd' : path.basename(path.dirname(entry)) === 'es' ? 'esm' : 'cjs';
  const packageRoot = mode === 'cjs' ? path.dirname(entry) : path.resolve(entry, '../..');
  const installed = path.basename(path.dirname(packageRoot)) === 'node_modules';
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(
    executable,
    [
      '-e',
      worker,
      JSON.stringify({
        root: packageRoot,
        entry,
        mode,
        installed,
        scenario,
        contracts,
        functions: require('../../scripts/api.js').functions
      })
    ],
    {
      cwd: installed ? path.resolve(packageRoot, '../..') : root,
      env,
      encoding: 'utf8',
      timeout: 15000
    }
  );
  if (result.error) throw result.error;
  assert.equal(result.status, 0, scenario + ' / ' + entry + '\n' + result.stdout + result.stderr);
  const report = JSON.parse(result.stdout);
  assert(report.assertions > 0, 'Capability fixture must execute assertions');
  return report.assertions;
}
module.exports = { scenarios, runScenario };
