'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
function fixtureFor(source) {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-mutation-id-'));
  fs.mkdirSync(path.join(fixture, 'scripts/lib'), { recursive: true });
  fs.mkdirSync(path.join(fixture, 'src/utils'), { recursive: true });
  fs.copyFileSync(path.join(root, 'scripts/mutation.js'), path.join(fixture, 'scripts/mutation.js'));
  for (const name of fs.readdirSync(path.join(root, 'scripts/lib')).filter((name) => /^mutation.*\.js$/.test(name))) {
    fs.copyFileSync(path.join(root, 'scripts/lib', name), path.join(fixture, 'scripts/lib', name));
  }
  fs.writeFileSync(path.join(fixture, 'src/utils/value.js'), source);
  return fixture;
}
function run(fixture, args) {
  const environment = { ...process.env, NODE_PATH: path.join(root, 'node_modules') };
  delete environment.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [path.join(fixture, 'scripts/mutation.js'), ...args], {
    cwd: fixture,
    encoding: 'utf8',
    env: environment,
    timeout: 30000
  });
}
function list(fixture, args = []) {
  const result = run(fixture, ['--list', ...args]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return JSON.parse(result.stdout).selected;
}
test('mutation IDs for nested files can be replayed across operating systems', () => {
  const fixture = fixtureFor('module.exports = (a, b) => a + b;\n');
  try {
    const selected = list(fixture, ['--id=2c6575d326dc']);
    assert.equal(selected.length, 1);
    assert.equal(selected[0].file, 'src/utils/value.js');
    assert.equal(selected[0].original, '+');
    assert.equal(selected[0].replacement, '-');
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
const lfSource =
  "module.exports = function (a, b) {\n    const prefix = 'keep';\n    return (\n        a +\n        b\n    );\n};\n";
const lfChanged = "module.exports = function (a, b) {\n    const prefix = 'keep';\n    return undefined;\n};\n";
test('multiline mutation IDs stay stable when LF source is checked out as CRLF', () => {
  const lf = fixtureFor(lfSource),
    crlf = fixtureFor(lfSource.replaceAll('\n', '\r\n'));
  try {
    const before = list(lf),
      after = list(crlf);
    assert.equal(before.length, 2);
    assert.deepEqual(
      before.map((mutant) => mutant.id),
      ['bdb3db0ab3ab', 'f42761831a06'],
      'existing LF IDs must remain replayable'
    );
    assert.deepEqual(
      after.map((mutant) => mutant.id),
      before.map((mutant) => mutant.id)
    );
    for (let i = 0; i < before.length; i++) {
      assert.ok(after[i].start > before[i].start, 'CRLF reports must retain actual edit positions');
      assert.equal(after[i].original, lfSource.replaceAll('\n', '\r\n').slice(after[i].start, after[i].end));
    }
    const multiline = after.find((mutant) => mutant.kind === 'return');
    assert.match(multiline.original, /\r\n/);
    assert.equal(
      multiline.sourceSha256,
      crypto.createHash('sha256').update(lfSource.replaceAll('\n', '\r\n')).digest('hex')
    );
    assert.notEqual(multiline.sourceSha256, before.find((mutant) => mutant.kind === 'return').sourceSha256);
  } finally {
    for (const fixture of [lf, crlf]) fs.rmSync(fixture, { recursive: true, force: true });
  }
});
for (const [name, from, to] of [
  ['LF to CRLF', '\n', '\r\n'],
  ['CRLF to LF', '\r\n', '\n']
]) {
  test('a multiline mutant replays and edits the correct source from ' + name, () => {
    const source = lfSource.replaceAll('\n', to);
    const origin = fixtureFor(lfSource.replaceAll('\n', from)),
      target = fixtureFor(source);
    try {
      const mutant = list(origin).find((mutant) => mutant.kind === 'return');
      const replay = list(target, ['--id=' + mutant.id]);
      assert.equal(replay.length, 1);
      assert.equal(replay[0].id, mutant.id);
      fs.writeFileSync(path.join(target, 'index.js'), 'module.exports = require("./src/utils/value.js");\n');
      fs.writeFileSync(
        path.join(target, 'scripts/test.js'),
        [
          'const fs=require("node:fs"),path=require("node:path");',
          'const entry=process.env.GO_RANDOM_ENTRY;',
          'const source=fs.readFileSync(path.join(path.dirname(entry),"src/utils/value.js"),"utf8");',
          'fs.appendFileSync(path.join(__dirname,"../observed.jsonl"),JSON.stringify(source)+"\\n");',
          'process.exit(require(entry)(8,3)===11?0:1);'
        ].join('\n')
      );
      const reportFile = path.join(target, 'report.json');
      const result = run(target, ['--id=' + mutant.id, '--output=' + reportFile]);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
      assert.equal(report.selected, 1);
      assert.equal(report.results[0].status, 'killed');
      const observed = fs
        .readFileSync(path.join(target, 'observed.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      assert.deepEqual(observed, [source, lfChanged.replaceAll('\n', to)]);
      assert.equal(fs.readFileSync(path.join(target, 'src/utils/value.js'), 'utf8'), source);
    } finally {
      for (const fixture of [origin, target]) fs.rmSync(fixture, { recursive: true, force: true });
    }
  });
}

test('mutation discovery ignores preserved experiments at every source depth', () => {
  const fixture = fixtureFor('module.exports = (a, b) => a + b;\n');
  try {
    const before = list(fixture);
    for (const relative of [
      'src/temp/probe.js',
      'src/.tmp/probe.js',
      'src/utils/temp/probe.js',
      'src/utils/.tmp/probe.js'
    ]) {
      const file = path.join(fixture, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, 'module.exports = (a, b) => a * b;\n');
    }
    assert.deepEqual(list(fixture), before);
    assert.equal(
      fs.readFileSync(path.join(fixture, 'src/temp/probe.js'), 'utf8'),
      'module.exports = (a, b) => a * b;\n'
    );
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
