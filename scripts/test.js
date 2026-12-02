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

// NODE_OPTIONS uses double quotes and quoted backslash escapes, rather than
// shell expansion. Inspect it only after Node has accepted the inherited value.
function environmentOptions(value) {
  const args = [];
  let token = '',
    quoted = false;

  for (let index = 0; index < value.length; index++) {
    let character = value[index];
    if (quoted && character === '\\') {
      character = value[++index];
    } else if (character === '"') {
      quoted = !quoted;
      continue;
    } else if (character === ' ' && !quoted) {
      if (token) args.push(token);
      token = '';
      continue;
    }
    token += character;
  }

  if (token) args.push(token);
  return args;
}

// Artifact/package/mutation consumers parse TAP totals, independent of Node defaults.
if (flagCount('--test-reporter') === 0) flags.push('--test-reporter=tap');
const files = fs
  .readdirSync(path.join(root, 'test'))
  // Build assembly belongs to test:build, not public API/bundle/coverage runs.
  .filter((name) => name.endsWith('.test.js') && name !== 'build.test.js')
  .sort()
  .map((name) => path.join(root, 'test', name));
if (files.length === 0) throw new Error('No unit test files found');
// Node reports loaded files only. Snapshot the intended source set separately so
// unimported modules or caller coverage filters cannot shrink the denominator.
const sourceRoot = path.join(root, 'src');
const rootEntry = 'index.js';
const sourceFiles = coverage
  ? [
      path.join(root, rootEntry),
      ...fs
        .readdirSync(sourceRoot, { recursive: true })
        .filter((name) => !name.split(path.sep).some((part) => part === 'temp' || part === '.tmp'))
        .filter((name) => name.endsWith('.js') && fs.statSync(path.join(sourceRoot, name)).isFile())
        .map((name) => path.join(sourceRoot, name))
        .sort()
    ]
  : null;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), coverage ? 'random-coverage-' : 'random-test-run-'));
let status;
try {
  // Multiple reporters need a destination each; preserve caller output while
  // keeping the execution and coverage records out of TAP/custom reports.
  if (flagCount('--test-reporter') === 1 && flagCount('--test-reporter-destination') === 0) {
    flags.push('--test-reporter-destination=stdout');
  }
  if (coverage) {
    flags.push(
      '--experimental-test-coverage',
      '--test-coverage-include=' + rootEntry,
      '--test-coverage-include=src/**/*.js',
      '--test-coverage-exclude=src/**/temp/**',
      '--test-coverage-exclude=src/**/.tmp/**',
      '--test-coverage-lines=100',
      '--test-coverage-functions=100',
      '--test-reporter=' + pathToFileURL(path.join(__dirname, 'lib/coverage-reporter.js')).href,
      '--test-reporter-destination=' + path.join(temp, 'coverage.json')
    );
  }
  flags.push(
    '--test-reporter=' + pathToFileURL(path.join(__dirname, 'lib/execution-reporter.js')).href,
    '--test-reporter-destination=' + path.join(temp, 'execution.json')
  );
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;

  const result = spawnSync(process.execPath, ['--test', ...flags, ...files], {
    cwd: root,
    env,
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  status = result.status === null ? 1 : result.status;
  if (status === 0) {
    try {
      const execution = JSON.parse(fs.readFileSync(path.join(temp, 'execution.json'), 'utf8'));
      if (!execution.summary) throw new Error('Test harness did not finish');
      let isolation = 'process';
      const effectiveFlags = [...environmentOptions(env.NODE_OPTIONS || ''), ...flags];
      for (let index = 0; index < effectiveFlags.length; index++) {
        const match = /^--(?:experimental[-_])?test[-_]isolation(?:=(.*))?$/.exec(effectiveFlags[index]);
        if (match) isolation = match[1] ?? effectiveFlags[index + 1];
      }
      const summaries =
        isolation === 'none'
          ? [execution.summary]
          : files
              .filter((file) => execution.workers.includes(file))
              .map((file) => {
                if (!execution.files[file]) throw new Error('Test worker did not finish: ' + file);
                return execution.files[file];
              });
      if (!summaries.some((summary) => summary.tests > 0 || summary.skipped > 0 || summary.todo > 0)) {
        throw new Error('No selected test cases completed');
      }
    } catch (error) {
      console.error('Test execution gate failed: ' + error.message);
      status = 1;
    }
  }
  if (coverage && status === 0) {
    try {
      checkCoverage(JSON.parse(fs.readFileSync(path.join(temp, 'coverage.json'), 'utf8')), sourceFiles);
    } catch (error) {
      console.error('Coverage gate failed: ' + error.message);
      status = 1;
    }
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
process.exit(status);
