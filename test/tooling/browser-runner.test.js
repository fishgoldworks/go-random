'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function alive(pid) {
  try {
    process.kill(pid, 0);
    if (process.platform === 'linux' && fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ')[1][0] === 'Z') {
      return false;
    }
    return true;
  } catch (error) {
    if (error.code === 'ESRCH' || error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}
async function runFixture(mode, { archive = false, signal, taskkill } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-browser-fixture-'));
  const scratch = path.join(temp, 'scratch');
  const pids = path.join(temp, 'pids');
  let runner, outcome, failure;
  let failed = false;
  const cleanupErrors = [];
  function stopProcess(pid) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch (error) {
      if (error.code !== 'ESRCH') cleanupErrors.push(error);
    }
  }
  try {
    fs.mkdirSync(scratch);
    fs.mkdirSync(path.join(temp, 'scripts/lib'), { recursive: true });
    fs.mkdirSync(path.join(temp, 'test/browser'), { recursive: true });
    fs.mkdirSync(path.join(temp, 'test/compatibility'), { recursive: true });
    fs.copyFileSync(
      path.join(root, 'test/compatibility/capability-contracts.js'),
      path.join(temp, 'test/compatibility/capability-contracts.js')
    );
    fs.mkdirSync(path.join(temp, 'package/dist'), { recursive: true });
    fs.mkdirSync(path.join(temp, 'package/es'), { recursive: true });
    fs.copyFileSync(path.join(root, 'scripts/test-browser.js'), path.join(temp, 'scripts/test-browser.js'));
    fs.copyFileSync(path.join(root, 'scripts/api.js'), path.join(temp, 'scripts/api.js'));
    fs.copyFileSync(path.join(root, 'test/fixtures/browser-peer.js'), path.join(temp, 'peer.cjs'));
    // This lifecycle fixture stubs installation and browser results. Separate
    // package/browser checks must exercise the real archive and rendering engine.
    fs.writeFileSync(
      path.join(temp, 'scripts/lib/package-artifact.js'),
      `
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
exports.installArtifact = function () {
  const consumer = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-consumer-'));
  return { installed: ${JSON.stringify(path.join(temp, 'package'))}, sha256: 'fixture-only',
    cleanup() { fs.rmSync(consumer, {recursive:true,force:true}); } };
};`
    );
    fs.writeFileSync(
      path.join(temp, 'scripts/package-layout.js'),
      `exports.consumerRoot = () => ${JSON.stringify(path.join(temp, 'package'))};`
    );
    for (const name of ['go-random.js', 'go-random.min.js'])
      fs.writeFileSync(path.join(temp, 'package/dist', name), '/* fixture */');
    fs.writeFileSync(path.join(temp, 'package/es/index.js'), 'export default {};');
    fs.writeFileSync(path.join(temp, 'test/browser/contracts.js'), '/* fixture contracts */');
    const preload = path.join(temp, 'preload.cjs');
    fs.writeFileSync(
      preload,
      `
const cp = require('node:child_process');
const spawnSync = cp.spawnSync;
cp.spawnSync = function(file,args,options) {
  if (file === 'taskkill' && process.env.BROWSER_FIXTURE_TASKKILL === 'race') {
    // Let the real peer exit while the controller cannot process its exit event.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500);
  }
  if (file === 'taskkill' && process.env.BROWSER_FIXTURE_TASKKILL === 'failure')
    return {status:1,stdout:'',stderr:'fixture taskkill failure'};
  if (file === 'taskkill' && process.env.BROWSER_FIXTURE_TASKKILL === 'timeout')
    return spawnSync(process.execPath,['-e',${JSON.stringify("require('node:fs').appendFileSync(process.env.BROWSER_FIXTURE_PIDS,process.pid+String.fromCharCode(10));setInterval(() => {},1000);")}],options);
  return spawnSync(file,args,options);
};
// Shorten only the documented CDP watchdog in this process fixture.
const setTimer = global.setTimeout;
const shortWatchdog = ['hang','closed-input','early-exit','close-no-reply'].includes(process.env.BROWSER_FIXTURE_MODE);
global.setTimeout = (fn,ms,...args) => setTimer(fn,ms === 10000 && shortWatchdog ? 1000 : ms,...args);
const spawn = cp.spawn;
cp.spawn = function(file,args,options) {
  if (file !== 'fixture-chrome') return spawn(file,args,options);
  const child = spawn(process.execPath,[${JSON.stringify(path.join(temp, 'peer.cjs'))},...args],options);
  require('node:fs').appendFileSync(process.env.BROWSER_FIXTURE_PIDS,child.pid+'\\n');
  return child;
};`
    );
    const environment = {
      ...process.env,
      TMPDIR: scratch,
      TMP: scratch,
      TEMP: scratch,
      CHROME_BIN: mode === 'missing-executable' ? path.join(temp, 'missing-browser') : 'fixture-chrome',
      BROWSER_FIXTURE_MODE: mode,
      BROWSER_FIXTURE_PIDS: pids,
      BROWSER_FIXTURE_TASKKILL: taskkill || '',
      NODE_PATH: path.dirname(path.dirname(require.resolve('typescript/package.json')))
    };
    for (const key of ['NODE_OPTIONS', 'NODE_TEST_CONTEXT', 'NODE_V8_COVERAGE', 'GO_RANDOM_PACKAGE_ROOT'])
      delete environment[key];
    if (taskkill === 'missing') {
      for (const key of Object.keys(environment)) if (key.toLowerCase() === 'path') delete environment[key];
      environment.PATH = temp;
    }
    runner = spawn(
      process.execPath,
      ['--require', preload, path.join(temp, 'scripts/test-browser.js'), ...(archive ? ['fixture.tgz'] : [])],
      { cwd: temp, env: environment, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let stdout = '',
      stderr = '';
    runner.stdout.on('data', (text) => {
      stdout += text;
    });
    runner.stderr.on('data', (text) => {
      stderr += text;
    });
    const completion = new Promise((resolve, reject) => {
      runner.once('error', reject);
      runner.once('close', (code, exitSignal) => resolve({ code, signal: exitSignal }));
    });
    if (signal) {
      for (let n = 0; n < 500; n++) {
        if (fs.existsSync(pids) && fs.readFileSync(pids, 'utf8').trim().split('\n').length >= 2) break;
        await delay(20);
      }
      assert.ok(
        fs.existsSync(pids) && fs.readFileSync(pids, 'utf8').trim().split('\n').length >= 2,
        'Browser and descendant must start before cancellation'
      );
      runner.kill(signal);
    }
    const watchdog = setTimeout(() => {
      stopProcess(runner.pid);
      if (fs.existsSync(pids)) {
        for (const pid of fs.readFileSync(pids, 'utf8').trim().split('\n').map(Number)) {
          stopProcess(pid);
        }
      }
    }, 12000);
    const result = await completion.finally(() => clearTimeout(watchdog));
    const children = fs.existsSync(pids) ? fs.readFileSync(pids, 'utf8').trim().split('\n').map(Number) : [];
    outcome = { ...result, stdout, stderr, leftovers: fs.readdirSync(scratch), liveChildren: children.filter(alive) };
  } catch (error) {
    failed = true;
    failure = error;
  } finally {
    if (runner && runner.pid && runner.exitCode === null && runner.signalCode === null) stopProcess(runner.pid);
    try {
      if (fs.existsSync(pids)) {
        for (const pid of fs.readFileSync(pids, 'utf8').trim().split('\n').map(Number)) {
          if (alive(pid)) stopProcess(pid);
        }
      }
    } catch (error) {
      cleanupErrors.push(error);
    }
    try {
      fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch (error) {
      cleanupErrors.push(error);
    }
  }
  if (cleanupErrors.length)
    throw new AggregateError(failed ? [failure, ...cleanupErrors] : cleanupErrors, 'Browser fixture cleanup failed');
  if (failed) throw failure;
  return outcome;
}
function assertClean(result) {
  assert.deepEqual(result.liveChildren, [], 'The owned browser processes must be stopped');
  assert.deepEqual(result.leftovers, [], 'The browser profile and fixture consumer must be removed');
}
const windows = { skip: process.platform !== 'win32', timeout: 18000 };
test('browser runner accepts a successful Windows close before taskkill starts', windows, async () => {
  const result = await runFixture('close-exit', { archive: true, taskkill: 'race' });
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /"ok": true/);
  assertClean(result);
});
for (const taskkill of ['missing', 'failure', 'timeout']) {
  test('browser runner exits after ' + taskkill + ' Windows taskkill and preserves both errors', windows, async () => {
    const result = await runFixture('protocol-error', { archive: true, taskkill });
    assert.equal(result.signal, null, 'Cleanup must finish without the fixture watchdog: ' + result.stderr);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /fixture protocol failure/);
    const errors = { missing: /taskkill ENOENT/, failure: /fixture taskkill failure/, timeout: /ETIMEDOUT/ };
    assert.match(result.stderr, errors[taskkill]);
    assertClean(result);
  });
}
for (const mode of ['ok', 'fragmented', 'close-no-reply']) {
  test('browser runner accepts ' + mode + ' CDP replies and cleans its consumer/profile', async () => {
    const result = await runFixture(mode, { archive: true });
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /"ok": true/);
    assertClean(result);
  });
}
for (const [mode, message] of [
  ['malformed', /JSON|CDP|Unexpected token/],
  ['null', /CDP|message|protocol/i],
  ['closed-input', /EPIPE|CDP|pipe|closed/i],
  ['early-exit', /exited|closed/i],
  ['protocol-error', /fixture protocol failure/],
  ['evaluation-error', /fixture evaluation failure/],
  ['hang', /CDP timeout/],
  ['stubborn', /JSON|CDP|Unexpected token/],
  ['missing-executable', /ENOENT/]
]) {
  test('browser runner rejects ' + mode + ' and cleans all owned resources', { timeout: 18000 }, async () => {
    const result = await runFixture(mode, { archive: true });
    assert.equal(result.signal, null, result.stderr);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, message);
    if (mode === 'closed-input') assert.doesNotMatch(result.stderr, /CDP timeout/);
    assertClean(result);
  });
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  test(
    'browser runner cleans its process tree on handled ' + signal,
    {
      skip: process.platform === 'win32' && 'POSIX delivery; Windows taskkill requires Windows execution.',
      timeout: 18000
    },
    async () => {
      const result = await runFixture('cancel', { archive: true, signal });
      assert.equal(result.signal, null, 'Cancellation must pass through the cleanup handler');
      assert.equal(result.code, signal === 'SIGINT' ? 130 : 143, result.stderr);
      assertClean(result);
    }
  );
}
