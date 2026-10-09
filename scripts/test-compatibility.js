'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
if (args.length !== 1) throw new Error('Usage: node scripts/test-compatibility.js <installed-package-directory>');
if (!process.env.NODE8_BIN) throw new Error('NODE8_BIN must point to the Node.js 8.0.0 executable');
const installed = fs.realpathSync(path.resolve(args[0]));
const consumer = path.resolve(installed, '../..');
if (path.basename(installed) !== 'go-random' || path.basename(path.dirname(installed)) !== 'node_modules') {
  throw new Error('Expected an installed node_modules/go-random directory');
}
if (installed === fs.realpathSync(root))
  throw new Error('Compatibility checks must use an installed package outside the checkout');
const metadata = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8'));
if (metadata.name !== 'go-random') throw new Error('Expected the installed go-random package');
function run(executable, options) {
  const result = spawnSync(executable, options, {
    cwd: consumer,
    env: process.env,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Compatibility check failed with ${executable}:\n${result.stdout || ''}\n${result.stderr || ''}`);
  }
  if (result.stderr) process.stderr.write(result.stderr);
  return result.stdout;
}
const version = run(process.env.NODE8_BIN, ['--version']).trim();
if (version !== 'v8.0.0') throw new Error(`Expected NODE8_BIN to run v8.0.0, received ${version}`);
const { scenarios, runScenario } = require('../test/helpers/capabilities.js');
let capabilityAssertions = 0;
for (const entry of ['index.js', 'dist/go-random.js', 'dist/go-random.min.js']) {
  for (const scenario of scenarios)
    capabilityAssertions += runScenario(path.join(installed, entry), scenario, process.env.NODE8_BIN);
}
console.log(version + ': fresh optional-capability checks passed (' + capabilityAssertions + ' assertions)');
const fixture = fs.readFileSync(path.join(root, 'test/compatibility/consumer.js'), 'utf8');
const fixtureArgs = [
  '-e',
  fixture,
  installed,
  path.join(root, 'test/browser/contracts.js'),
  JSON.stringify(require('./api.js'))
];
// Both runtimes consume the same installed bytes and assert package resolution.
for (const executable of [process.execPath, process.env.NODE8_BIN]) {
  process.stdout.write(run(executable, fixtureArgs));
}
