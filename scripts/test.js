'use strict';

// Enumerate tests explicitly rather than relying on shell globs or Node's
// automatic discovery of utility scripts. This works from Windows shells too.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const { checkCoverage } = require('./lib/coverage.js');
const root = path.resolve(__dirname, '..');
const options = process.argv.slice(2);
const coverage = options.includes('--coverage');
const flags = options.filter((value) => value !== '--coverage');
const flagCount = (name) => flags.filter((value) => value === name || value.startsWith(name + '=')).length;
// Artifact/package/mutation consumers parse TAP totals, independent of Node defaults.
if (flagCount('--test-reporter') === 0) flags.push('--test-reporter=tap');
const files = fs
  .readdirSync(path.join(root, 'test'))
  .filter((name) => name.endsWith('.test.js'))
  .sort()
  .map((name) => path.join(root, 'test', name));
if (files.length === 0) throw new Error('No unit test files found');
// Node reports loaded files only. Snapshot the intended source set separately so
// unimported modules or caller coverage filters cannot shrink the denominator.
const sourceRoot = path.join(root, 'src');
const sourceFiles = coverage
  ? fs
      .readdirSync(sourceRoot, { recursive: true })
      .filter((name) => name.endsWith('.js') && fs.statSync(path.join(sourceRoot, name)).isFile())
      .map((name) => path.join(sourceRoot, name))
      .sort()
  : null;
const temp = coverage ? fs.mkdtempSync(path.join(os.tmpdir(), 'random-coverage-')) : null;
let status;
try {
  if (coverage) {
    // With multiple reporters Node requires an explicit destination per reporter.
    if (flagCount('--test-reporter') === 1 && flagCount('--test-reporter-destination') === 0) {
      flags.push('--test-reporter-destination=stdout');
    }
    flags.push(
      '--experimental-test-coverage',
      '--test-coverage-include=src/**/*.js',
      '--test-coverage-lines=100',
      '--test-coverage-functions=100',
      '--test-reporter=' + pathToFileURL(path.join(__dirname, 'lib/coverage-reporter.js')).href,
      '--test-reporter-destination=' + path.join(temp, 'coverage.json')
    );
  }
  const result = spawnSync(process.execPath, ['--test', ...flags, ...files], {
    cwd: root,
    env: process.env,
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  status = result.status === null ? 1 : result.status;
  if (coverage && status === 0) {
    try {
      checkCoverage(JSON.parse(fs.readFileSync(path.join(temp, 'coverage.json'), 'utf8')), sourceFiles);
    } catch (error) {
      console.error('Coverage gate failed: ' + error.message);
      status = 1;
    }
  }
} finally {
  if (temp) fs.rmSync(temp, { recursive: true, force: true });
}
process.exit(status);
