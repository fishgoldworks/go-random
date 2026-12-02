'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
function campaign(killed, timeout, survived, invalid = 0) {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-mutation-score-'));
  try {
    fs.mkdirSync(path.join(fixture, 'scripts/lib'), { recursive: true });
    fs.mkdirSync(path.join(fixture, 'src'));
    fs.copyFileSync(path.join(root, 'scripts/mutation.js'), path.join(fixture, 'scripts/mutation.js'));
    for (const name of fs.readdirSync(path.join(root, 'scripts/lib')).filter((name) => /^mutation.*\.js$/.test(name))) {
      fs.copyFileSync(path.join(root, 'scripts/lib', name), path.join(fixture, 'scripts/lib', name));
    }
    fs.writeFileSync(
      path.join(fixture, 'src/values.js'),
      'module.exports = [' +
        Array(killed + timeout + survived)
          .fill('true')
          .join(',') +
        '];\n'
    );
    if (invalid) fs.writeFileSync(path.join(fixture, 'src/unused.js'), 'true )\n');
    fs.writeFileSync(path.join(fixture, 'index.js'), 'module.exports = require("./src/values.js");\n');
    // Exceed the real 8s limit, but finish even if this environment blocks process termination.
    fs.writeFileSync(
      path.join(fixture, 'scripts/test.js'),
      [
        'const values=require(process.env.GO_RANDOM_ENTRY);',
        'const changed=values.indexOf(false);',
        'if(changed>=0&&changed<' + killed + ') process.exit(1);',
        'if(changed>=' + killed + '&&changed<' + (killed + timeout) + ') setTimeout(()=>{},12000);'
      ].join('\n')
    );
    const environment = { ...process.env, NODE_PATH: path.join(root, 'node_modules') };
    delete environment.NODE_TEST_CONTEXT;
    const reportFile = path.join(fixture, 'report.json');
    const result = spawnSync(
      process.execPath,
      [path.join(fixture, 'scripts/mutation.js'), '--all', '--output=' + reportFile],
      { cwd: fixture, encoding: 'utf8', env: environment, timeout: 30000 }
    );
    assert.ok(fs.existsSync(reportFile), result.stdout + result.stderr);
    return { result, report: JSON.parse(fs.readFileSync(reportFile, 'utf8')) };
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}
test('mutation score gives no kill credit to a timed-out test process', () => {
  const { result, report } = campaign(3, 1, 1);
  assert.deepEqual(report.counts, { killed: 3, survived: 1, timeout: 1, invalid: 0 });
  assert.equal(report.score, 60);
  assert.equal(report.threshold, 80);
  assert.equal(result.status, 1, result.stdout + result.stderr);
});

test('a timeout fails the mutation gate even when killed-only score meets 80 percent', () => {
  const { result, report } = campaign(4, 1, 0);
  assert.deepEqual(report.counts, { killed: 4, survived: 0, timeout: 1, invalid: 0 });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(report.score, 80);
  assert.equal(report.threshold, 80);
});

test('mutation gate accepts 80 percent without timeouts or invalid results', () => {
  const { result, report } = campaign(4, 0, 1);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(report.score, 80);
  assert.deepEqual(report.counts, { killed: 4, survived: 1, timeout: 0, invalid: 0 });
  assert.match(result.stdout, /"threshold": 80/);
});

test('mutation gate rejects a killed-only score below 80 percent', () => {
  const { result, report } = campaign(3, 0, 2);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(report.score, 60);
});

test('an invalid mutant fails the mutation gate even with every valid mutant killed', () => {
  const { result, report } = campaign(4, 0, 0, 1);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(report.score, 100);
  assert.deepEqual(report.counts, { killed: 4, survived: 0, timeout: 0, invalid: 1 });
});

test('60 killed, 20 timeouts and 20 survivors produce a 60 percent score', () => {
  const { summarizeMutations } = require('../../scripts/lib/mutation-results');
  const results = [
    ...Array.from({ length: 60 }, () => ({ status: 'killed' })),
    ...Array.from({ length: 20 }, () => ({ status: 'timeout' })),
    ...Array.from({ length: 20 }, () => ({ status: 'survived' }))
  ];
  const summary = summarizeMutations(results);
  assert.deepEqual(summary.counts, { killed: 60, survived: 20, timeout: 20, invalid: 0 });
  assert.equal(summary.score, 60);
  assert.equal(summary.threshold, 80);
  assert.equal(summary.passed, false);
});
