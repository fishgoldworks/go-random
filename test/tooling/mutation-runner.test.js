'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '../..');

function fixture(t, runner = 'process.exit(require(process.env.GO_RANDOM_ENTRY)(8, 3) === 11 ? 0 : 1);') {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-mutation-runner-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'scripts/lib'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'src'));
  fs.mkdirSync(path.join(directory, 'temp'));
  fs.copyFileSync(path.join(root, 'scripts/mutation.js'), path.join(directory, 'scripts/mutation.js'));
  for (const name of fs.readdirSync(path.join(root, 'scripts/lib')).filter((name) => /^mutation.*\.js$/.test(name))) {
    fs.copyFileSync(path.join(root, 'scripts/lib', name), path.join(directory, 'scripts/lib', name));
  }
  fs.writeFileSync(path.join(directory, 'src/value.js'), 'module.exports = (a, b) => a + b;\n');
  fs.writeFileSync(path.join(directory, 'index.js'), 'module.exports = require("./src/value.js");\n');
  fs.writeFileSync(path.join(directory, 'scripts/test.js'), runner + '\n');
  const env = {
    ...process.env,
    NODE_PATH: path.join(root, 'node_modules'),
    TMPDIR: path.join(directory, 'temp'),
    TMP: path.join(directory, 'temp'),
    TEMP: path.join(directory, 'temp')
  };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  return { directory, env };
}

function run(input, args = [], { nodeArgs = [], ...options } = {}) {
  return spawnSync(process.execPath, [...nodeArgs, path.join(input.directory, 'scripts/mutation.js'), ...args], {
    cwd: input.directory,
    env: input.env,
    encoding: 'utf8',
    timeout: 30000,
    ...options
  });
}

function noWorkspace(input) {
  assert.deepEqual(fs.readdirSync(path.join(input.directory, 'temp')), [], 'mutation workspace must be removed');
}

for (const args of [
  ['--limt=1'],
  ['--id'],
  ['--id='],
  ['--limit=1.5'],
  ['--limit=Infinity'],
  ['--limit=1', '--limit=2'],
  ['--id=123456789abc', '--id=abcdef012345'],
  ['--output=one.json', '--output=two.json']
]) {
  test('mutation selection rejects invalid options before execution: ' + args.join(' '), (t) => {
    const input = fixture(
      t,
      'require("node:fs").writeFileSync("executed", "unexpected");' +
        'process.exit(require(process.env.GO_RANDOM_ENTRY)(8, 3) === 11 ? 0 : 1);'
    );
    const result = run(input, args);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /(?:option|--id|--limit|--output)/i);
    assert.equal(fs.existsSync(path.join(input.directory, 'executed')), false);
    noWorkspace(input);
  });
}

test('unknown mutation IDs fail without testing or leaving a workspace', (t) => {
  const input = fixture(
    t,
    'require("node:fs").writeFileSync("executed", "unexpected");' +
      'process.exit(require(process.env.GO_RANDOM_ENTRY)(8, 3) === 11 ? 0 : 1);'
  );
  const result = run(input, ['--id=123456789abc']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /No matching mutants/);
  assert.equal(fs.existsSync(path.join(input.directory, 'executed')), false);
  noWorkspace(input);
});

test('listing does not run tests or create a mutation workspace', (t) => {
  const input = fixture(t, 'throw new Error("must not execute");');
  const result = run(input, ['--list', '--limit=1']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).selected.length, 1);
  noWorkspace(input);
});

test('single-ID replay reports its actual scope even alongside --all', (t) => {
  const input = fixture(t);
  fs.writeFileSync(path.join(input.directory, 'src/other.js'), 'module.exports = true;\n');
  const listed = run(input, ['--list']);
  assert.equal(listed.status, 0, listed.stderr);
  const listing = JSON.parse(listed.stdout);
  assert.ok(listing.total > 1);
  const id = listing.selected.find((mutant) => mutant.file === 'src/value.js').id;
  const output = path.join(input.directory, 'report.json');
  const result = run(input, ['--all', '--id=' + id, '--output=' + output], { cwd: os.tmpdir() });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.equal(report.scope, 'single candidate replay');
  assert.equal(report.selected, 1);
  assert.equal(report.results[0].id, id);
  assert.equal(report.results[0].status, 'killed');
  noWorkspace(input);
});

test('setup failure removes a workspace created before a source copy fails', (t) => {
  const input = fixture(t);
  fs.rmSync(path.join(input.directory, 'index.js'));
  const result = run(input);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ENOENT/);
  noWorkspace(input);
});

test('failing baseline stops before mutations and removes its workspace', (t) => {
  const input = fixture(t, 'process.exit(1);');
  const output = path.join(input.directory, 'report.json');
  const result = run(input, ['--output=' + output]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Mutation baseline did not pass/);
  assert.equal(fs.existsSync(output), false);
  noWorkspace(input);
});

test('report write failure removes the workspace and preserves caller source', (t) => {
  const input = fixture(t);
  const original = fs.readFileSync(path.join(input.directory, 'src/value.js'));
  const result = run(input, ['--output=' + path.join(input.directory, 'missing/report.json')]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ENOENT/);
  assert.deepEqual(fs.readFileSync(path.join(input.directory, 'src/value.js')), original);
  noWorkspace(input);
});

async function waitFor(predicate, description) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await delay(20);
  }
  assert.fail(description);
}

// SIGINT/SIGTERM delivery and POSIX process groups are not emulated on Windows.
for (const signal of ['SIGINT', 'SIGTERM']) {
  test(
    'cancelling a campaign with ' + signal + ' stops descendants and cleans up',
    {
      skip: process.platform === 'win32',
      timeout: 15000
    },
    async (t) => {
      const input = fixture(
        t,
        [
          'const fs = require("node:fs"), path = require("node:path");',
          'const entry = process.env.GO_RANDOM_ENTRY;',
          'if (require(entry)(8, 3) === 11) process.exit(0);',
          'const child = require("node:child_process").spawn(process.execPath, ["-e",',
          '  "require(\\"node:fs\\").writeFileSync(\\"descendant.json\\", JSON.stringify({pid:process.pid}));setInterval(()=>{},1000);"',
          '], {stdio:"inherit"});',
          'fs.writeFileSync("ready.json", JSON.stringify({pid:process.pid, workspace:path.dirname(entry)}));',
          'setInterval(()=>{},1000);'
        ].join('\n')
      );
      const child = spawn(process.execPath, [path.join(input.directory, 'scripts/mutation.js')], {
        cwd: input.directory,
        env: input.env,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let output = '';
      child.stdout.on('data', (chunk) => {
        output += chunk;
      });
      child.stderr.on('data', (chunk) => {
        output += chunk;
      });
      const completion = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, exitSignal) => resolve({ code, exitSignal }));
      });
      let observed;
      t.after(() => {
        if (observed) {
          try {
            process.kill(-observed.pid, 'SIGKILL');
          } catch (_) {
            /* Task-owned group already gone. */
          }
        }
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      });
      await waitFor(
        () =>
          fs.existsSync(path.join(input.directory, 'ready.json')) &&
          fs.existsSync(path.join(input.directory, 'descendant.json')),
        'mutated test process never started: ' + output
      );
      observed = JSON.parse(fs.readFileSync(path.join(input.directory, 'ready.json'), 'utf8'));
      const descendant = JSON.parse(fs.readFileSync(path.join(input.directory, 'descendant.json'), 'utf8'));
      assert.equal(fs.existsSync(observed.workspace), true);
      child.kill(signal);
      const result = await Promise.race([
        completion,
        delay(5000, undefined, { ref: false }).then(() => {
          throw new Error('cancellation did not finish: ' + output);
        })
      ]);
      assert.notEqual(result.code, 0, 'interruption must never pass the mutation gate');
      noWorkspace(input);
      assert.equal(result.code, signal === 'SIGINT' ? 130 : 143);
      for (const pid of [observed.pid, descendant.pid]) {
        // A terminated orphan can remain a zombie until the host reaps it.
        await waitFor(() => {
          try {
            process.kill(pid, 0);
            if (process.platform === 'linux') {
              return fs
                .readFileSync('/proc/' + pid + '/stat', 'utf8')
                .split(') ')[1]
                .startsWith('Z');
            }
            return false;
          } catch (error) {
            return error.code === 'ESRCH' || error.code === 'ENOENT';
          }
        }, 'task-owned process remains running: ' + pid);
      }
    }
  );
}

// Killing the test runner is an interrupted check, not evidence of a failed assertion.
test(
  'an unexpectedly signalled test runner cannot earn mutation kill credit',
  {
    skip: process.platform === 'win32'
  },
  (t) => {
    const input = fixture(
      t,
      [
        'if (require(process.env.GO_RANDOM_ENTRY)(8, 3) !== 11) {',
        '  process.kill(process.pid, "SIGTERM");',
        '  setInterval(()=>{},1000);',
        '}'
      ].join('\n')
    );
    const result = run(input);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /SIGTERM/);
    noWorkspace(input);
  }
);

test('capped selection takes turns across source files and preserves full-list order', (t) => {
  const input = fixture(t, 'throw new Error("listing must not test");');
  fs.mkdirSync(path.join(input.directory, 'src/nested'));
  fs.writeFileSync(
    path.join(input.directory, 'src/nested/other.js'),
    'module.exports = function (a, b) { return a * b + 1; };\n'
  );
  const all = run(input, ['--list', '--all']);
  assert.equal(all.status, 0, all.stderr);
  const listing = JSON.parse(all.stdout);
  assert.ok(listing.total > 2);
  assert.notEqual(listing.selected[0].file, listing.selected[1].file);
  const subset = run(input, ['--list', '--limit=2']);
  assert.equal(subset.status, 0, subset.stderr);
  assert.deepEqual(JSON.parse(subset.stdout).selected, listing.selected.slice(0, 2));
  const ids = listing.selected.map((candidate) => candidate.id);
  assert.equal(new Set(ids).size, ids.length);
  noWorkspace(input);
});

test('each mutation starts from the original file and the campaign leaves source unchanged', (t) => {
  const input = fixture(
    t,
    [
      'const fs = require("node:fs"), path = require("node:path");',
      'const entry = process.env.GO_RANDOM_ENTRY;',
      'fs.appendFileSync("observed.jsonl", JSON.stringify(fs.readFileSync(path.join(path.dirname(entry), "src/value.js"), "utf8")) + "\\n");',
      'process.exit(require(entry).every(Boolean) ? 0 : 1);'
    ].join('\n')
  );
  const source = 'module.exports = [true, true];\n';
  fs.writeFileSync(path.join(input.directory, 'src/value.js'), source);
  const output = path.join(input.directory, 'report.json');
  const result = run(input, ['--all', '--output=' + output]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(output, 'utf8')).counts, {
    killed: 2,
    survived: 0,
    timeout: 0,
    invalid: 0
  });
  const observed = fs
    .readFileSync(path.join(input.directory, 'observed.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.deepEqual(observed, [source, 'module.exports = [false, true];\n', 'module.exports = [true, false];\n']);
  assert.equal(fs.readFileSync(path.join(input.directory, 'src/value.js'), 'utf8'), source);
  noWorkspace(input);
});

// Accelerate the controller clock, keeping real fixture processes and their
// exit codes. Child scripts are not preloaded, so their delays represent work.
function withFastClock(input) {
  const preload = path.join(input.directory, 'clock.cjs');
  fs.writeFileSync(
    preload,
    `
const timer = global.setTimeout;
const now = performance.now.bind(performance);
Object.defineProperty(performance, 'now', {value: () => now() * 20});
global.setTimeout = (fn, ms, ...args) => timer(fn, ms / 20, ...args);
`
  );
  return { nodeArgs: ['--require', preload] };
}

for (const [label, baselineDelay, mutantDelay] of [
  ['a slow valid baseline', 550, 600],
  ['a mutant slower than the former fixed deadline', 250, 600]
]) {
  test('mutation timing accommodates ' + label, (t) => {
    const input = fixture(
      t,
      `const valid = require(process.env.GO_RANDOM_ENTRY)(8, 3) === 11;
setTimeout(() => process.exit(valid ? 0 : 1), valid ? ${baselineDelay} : ${mutantDelay});`
    );
    const output = path.join(input.directory, 'report.json');
    const result = run(input, ['--limit=1', '--output=' + output], withFastClock(input));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const report = JSON.parse(fs.readFileSync(output));
    assert.deepEqual(report.counts, { killed: 1, survived: 0, timeout: 0, invalid: 0 });
    assert.ok(report.baselineDurationMs > 0);
    assert.ok(report.timeoutMs > report.baselineDurationMs);
    noWorkspace(input);
  });
}

test('a hung mutant still times out, fails the gate and cleans its workspace', (t) => {
  const input = fixture(
    t,
    'if (require(process.env.GO_RANDOM_ENTRY)(8, 3) === 11) process.exit(0);setInterval(() => {}, 1000);'
  );
  const output = path.join(input.directory, 'report.json');
  const result = run(input, ['--limit=1', '--output=' + output], withFastClock(input));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const report = JSON.parse(fs.readFileSync(output));
  assert.deepEqual(report.counts, { killed: 0, survived: 0, timeout: 1, invalid: 0 });
  assert.equal(report.passed, false);
  noWorkspace(input);
});

test('a hung baseline remains bounded and cannot produce a mutation report', (t) => {
  const input = fixture(t, 'setInterval(() => {}, 1000);');
  const output = path.join(input.directory, 'report.json');
  const result = run(input, ['--limit=1', '--output=' + output], withFastClock(input));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /Mutation baseline did not pass/);
  assert.equal(fs.existsSync(output), false);
  noWorkspace(input);
});

for (const mode of ['race', 'failure', 'missing']) {
  test('Windows mutation shutdown handles ' + mode, { skip: process.platform !== 'win32' }, (t) => {
    const input = fixture(
      t,
      `if (require(process.env.GO_RANDOM_ENTRY)(8, 3) === 11) process.exit(0);
${mode === 'race' ? 'setTimeout(() => process.exit(1), 350);' : 'setInterval(() => {}, 1000);'}`
    );
    const preload = path.join(input.directory, 'windows.cjs');
    fs.writeFileSync(
      preload,
      `
const cp = require('node:child_process');
const sync = cp.spawnSync, exec = cp.execFile, timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => timer(fn, ms >= 8000 ? 200 : ms, ...args);
const mode = ${JSON.stringify(mode)};
cp.spawnSync = function(file, args, options) {
  if (file !== 'taskkill') return sync(file, args, options);
  if (mode === 'race') {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    return sync(file, args, options);
  }
  return mode === 'missing' ? {error: Object.assign(new Error('fixture missing taskkill'), {code:'ENOENT'})} : {status:1};
};
cp.execFile = function(file, args, options, callback) {
  if (file !== 'taskkill') return exec(file, args, options, callback);
  if (mode === 'race') return timer(() => exec(file, args, options, callback), 500);
  const error = Object.assign(new Error('fixture taskkill ' + mode), {code: mode === 'missing' ? 'ENOENT' : 1});
  return timer(() => callback(error, '', ''), 0);
};
`
    );
    const output = path.join(input.directory, 'report.json');
    const result = run(input, ['--limit=1', '--output=' + output], { nodeArgs: ['--require', preload] });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    if (mode === 'race') {
      assert.ok(fs.existsSync(output), 'An already-closed child must retain the timeout report: ' + result.stderr);
      assert.equal(JSON.parse(fs.readFileSync(output)).counts.timeout, 1);
    } else {
      assert.match(result.stderr, /taskkill/);
      assert.equal(fs.existsSync(output), false, 'Genuine cleanup errors must abort the campaign');
    }
    noWorkspace(input);
  });
}
