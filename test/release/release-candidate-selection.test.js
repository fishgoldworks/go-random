'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

// Execute the actual legacy-consumer run block, with only npm replaced by a
// recorder. This checks shell selection/quoting, not GitHub's hosted scheduler.
function commandFromWorkflow() {
  const text = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const job = text.slice(text.indexOf('\n  legacy-consumers:')).split('\n');
  const index = job.findLastIndex((line) => /^ {8}run:/.test(line));
  assert.notEqual(index, -1, 'The legacy-consumer verification step must exist');
  const inline = job[index].replace(/^ {8}run: /, '');
  if (inline !== '|') {
    return inline;
  }
  const lines = [];
  for (let i = index + 1; i < job.length && /^ {10}/.test(job[i]); i++) lines.push(job[i].slice(10));
  return lines.join('\n');
}
function writeCandidates(directory, archives, recordMode) {
  const bytes = 'fixture';
  const digest = createHash('sha256').update(bytes).digest('hex');
  for (const name of archives) {
    const archive = path.join(directory, name);
    fs.writeFileSync(archive, bytes);
    if (recordMode !== 'missing') {
      const expected = recordMode === 'mismatch' ? '0'.repeat(64) : digest;
      fs.writeFileSync(archive + '.sha256', recordMode === 'malformed' ? expected : expected + '  ' + name + '\n');
    }
  }
}

function runSelection(archives, npmExit = 0, recordMode) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-ci-candidate-'));
  try {
    const marker = path.join(temp, 'npm-call.json');
    const runtime = path.join(temp, 'runtime with spaces', 'node');
    fs.mkdirSync(path.join(temp, 'artifacts'));
    fs.mkdirSync(path.join(temp, 'bin'));
    fs.mkdirSync(path.join(temp, 'scripts'));
    fs.copyFileSync(path.join(root, 'scripts/check-ci-candidate.js'), path.join(temp, 'scripts/check-ci-candidate.js'));
    writeCandidates(path.join(temp, 'artifacts'), archives, recordMode);
    const npm = path.join(temp, 'bin', 'npm');
    fs.writeFileSync(
      npm,
      '#!' +
        process.execPath +
        '\n' +
        `
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(marker)}, JSON.stringify(args));
if (!fs.existsSync(args[4])) process.exit(72);
process.exit(${npmExit});
`
    );
    fs.chmodSync(npm, 0o755);
    const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', commandFromWorkflow()], {
      cwd: temp,
      env: { ...process.env, PATH: path.join(temp, 'bin') + path.delimiter + process.env.PATH, CONSUMER_NODE: runtime },
      encoding: 'utf8',
      timeout: 5000
    });
    if (result.error) throw result.error;
    return { ...result, args: fs.existsSync(marker) ? JSON.parse(fs.readFileSync(marker, 'utf8')) : null, runtime };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
const posix = { skip: process.platform === 'win32' && 'These fixtures exercise the Ubuntu legacy job in bash.' };
for (const version of ['2.0.0', '2.0.1', '2.0.0-rc.1', '3.0.0']) {
  test('legacy consumer CI selects the supplied ' + version + ' candidate without rebuilding', posix, () => {
    const filename = 'go-random-' + version + '.tgz';
    const result = runSelection([filename]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(result.args, [
      'run',
      'test:package',
      '--',
      '--tarball',
      'artifacts/' + filename,
      '--node',
      result.runtime
    ]);
  });
}
for (const archives of [[], ['go-random-2.0.0.tgz', 'go-random-2.0.1.tgz']]) {
  test('legacy consumer CI rejects ' + archives.length + ' archives before invoking npm', posix, () => {
    const result = runSelection(archives);
    assert.notEqual(result.status, 0);
    assert.equal(result.args, null, 'An ambiguous/missing candidate must not be guessed');
  });
}
test('legacy consumer CI propagates a consumer-check failure', posix, () => {
  const result = runSelection(['go-random-2.0.0.tgz'], 73);
  assert.equal(result.status, 73, result.stdout + result.stderr);
});

for (const mode of ['missing', 'malformed', 'mismatch']) {
  test('legacy consumer CI rejects a ' + mode + ' record before invoking npm', posix, () => {
    const result = runSelection(['go-random-2.0.0.tgz'], 0, mode);
    assert.notEqual(result.status, 0);
    assert.equal(result.args, null);
  });
}

test('the portable CI candidate check requires a matching record and selects the verified file', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-ci-check-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const name = 'go-random-2.0.1.tgz';
  const run = () =>
    spawnSync(process.execPath, [path.join(root, 'scripts/check-ci-candidate.js'), directory], { encoding: 'utf8' });

  for (const mode of ['missing', 'malformed', 'mismatch', 'wrong filename', 'valid']) {
    if (mode === 'wrong filename') {
      const other = 'different-file.txt';
      const bytes = 'valid bytes belonging to a different file';
      fs.writeFileSync(path.join(directory, other), bytes);
      const digest = createHash('sha256').update(bytes).digest('hex');
      fs.writeFileSync(path.join(directory, name + '.sha256'), digest + '  ' + other + '\n');
    } else writeCandidates(directory, [name], mode);
    const result = run();
    if (mode === 'valid') {
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.trim(), path.join(directory, name));
    } else {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /candidate SHA-256 record/);
    }
  }

  writeCandidates(directory, ['second.tgz']);
  const ambiguous = run();
  assert.notEqual(ambiguous.status, 0);
  assert.match(ambiguous.stderr, /exactly one release-candidate archive/);
});

test('TypeScript CI installs the exact archive selected by the mandatory digest check', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const typescript = workflow.slice(workflow.indexOf('\n  typescript:'), workflow.indexOf('\n  consumers:'));
  assert.match(
    typescript,
    /archive=\$\(node scripts\/check-ci-candidate\.js "\$PWD\/artifacts"\)\r?\n +npm install .* "\$archive"/
  );
});

function immutableAction(reference) {
  return /^[^/\s]+\/[^@\s]+@[a-f0-9]{40}$/.test(reference);
}

test('upstream action pin checks distinguish full commits from mutable or abbreviated refs', () => {
  assert.equal(immutableAction('actions/checkout@' + 'a'.repeat(40)), true);
  assert.equal(immutableAction('actions/checkout@v7'), false);
  assert.equal(immutableAction('actions/checkout@main'), false);
  assert.equal(immutableAction('actions/checkout@abcdef0'), false);
});

test('every upstream workflow action uses an immutable full commit reference', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const actions = [...workflow.matchAll(/^\s*- uses: (\S+)/gm)].map((match) => match[1]);
  assert(actions.length > 0, 'The release workflow must select its upstream actions');
  for (const action of actions) {
    assert(immutableAction(action), 'Mutable or incomplete action reference: ' + action);
  }
});

test('the candidate job reads the canonical contributor pin without changing its tested floor', () => {
  const pin = path.join(root, '.nvmrc');
  assert(fs.existsSync(pin), 'Missing canonical contributor pin .nvmrc');
  assert.equal(fs.readFileSync(pin, 'utf8').trim(), '22.16.0');
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const candidate = workflow.slice(workflow.indexOf('  release-candidate:'), workflow.indexOf('\n  typescript:'));
  const selections = [...candidate.matchAll(/- uses: actions\/setup-node@[^\n]+\n([\s\S]*?)(?=\n {6}- |$)/g)];
  assert.equal(selections.length, 2, 'Capture the consumer minimum before selecting the contributor host');
  const contributor = selections.at(-1)[1];
  assert.match(contributor, /node-version-file: \.nvmrc/);
  assert.doesNotMatch(contributor, /\bnode-version:/);
  assert.match(candidate, /node-version: 8\.0\.0/);
});
