'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const tar = require('tar');
const root = path.resolve(__dirname, '../..');

function environment(temp) {
  const env = {
    ...process.env,
    NODE_PATH: path.join(root, 'node_modules'),
    TMP: temp,
    TEMP: temp,
    TMPDIR: temp,
    npm_config_cache: path.join(temp, 'npm-cache'),
    npm_config_dry_run: 'false'
  };
  for (const key of [
    'NODE_OPTIONS',
    'NODE_TEST_CONTEXT',
    'NODE_V8_COVERAGE',
    'NODE8_BIN',
    'GO_RANDOM_PACKAGE_ROOT',
    'GO_RANDOM_ENTRY'
  ])
    delete env[key];
  return env;
}

function run(script, args, env, nodeArgs = []) {
  const result = spawnSync(process.execPath, [...nodeArgs, script, ...args], {
    cwd: path.dirname(path.dirname(script)),
    env,
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024
  });
  if (result.error) throw result.error;
  assert.equal(result.signal, null, result.stdout + result.stderr);
  return result;
}

test('package consumer rejects invalid archive arguments before invoking npm', async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-package-arguments-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const marker = path.join(temp, 'npm-called');
  const fakeNpm = path.join(temp, 'npm.cjs');
  fs.writeFileSync(fakeNpm, `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'called');process.exit(73);`);
  const archive = path.join(temp, 'invalid.tgz');
  fs.writeFileSync(archive, 'not a tarball');
  const missing = path.join(temp, 'missing.tgz');
  const cases = [
    { name: 'absent archive', args: [], diagnostic: /Usage|Supply.*tarball/ },
    { name: 'missing named value', args: ['--tarball'], diagnostic: /argument|value|Usage/ },
    { name: 'empty named value', args: ['--tarball='], diagnostic: /Supply.*tarball/ },
    { name: 'missing named archive', args: ['--tarball', missing], diagnostic: /Tarball not found/ },
    { name: 'missing positional archive', args: [missing], diagnostic: /Tarball not found/ },
    { name: 'directory archive', args: ['--tarball', temp], diagnostic: /Tarball not found/ },
    { name: 'invalid archive bytes', args: ['--tarball', archive], diagnostic: /archive|tarball/i },
    {
      name: 'duplicate named archive',
      args: ['--tarball', archive, '--tarball', archive],
      diagnostic: /Duplicate|once/i
    },
    { name: 'mixed archive forms', args: ['--tarball', archive, archive], diagnostic: /one tarball|ambiguous/i },
    { name: 'multiple positionals', args: [archive, archive], diagnostic: /one tarball|Usage/i },
    { name: 'unknown option', args: ['--unknown', archive], diagnostic: /Unknown option/ },
    { name: 'missing runtime value', args: [archive, '--node'], diagnostic: /argument|value/ },
    { name: 'empty runtime value', args: [archive, '--node='], diagnostic: /executable|runtime/i },
    {
      name: 'duplicate runtime',
      args: [archive, '--node', process.execPath, '--node', process.execPath],
      diagnostic: /Duplicate|once/i
    }
  ];
  for (const item of cases) {
    await t.test(item.name, () => {
      const result = run(path.join(root, 'scripts/test-package.js'), item.args, {
        ...environment(temp),
        npm_execpath: fakeNpm
      });

      assert.notEqual(result.status, 0, 'Invalid supplied input must fail');
      assert.match(result.stderr, item.diagnostic);
      assert.equal(fs.existsSync(marker), false, 'Input rejection must precede installation, building or packing');
      assert.equal(
        fs.readdirSync(temp).some((name) => name.startsWith('go-random-consumer-')),
        false
      );
    });
  }
});

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-package-consumer-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const name of [
    'src',
    'scripts',
    'types',
    'docs',
    'index.js',
    'package.json',
    'package-lock.json',
    'README.md',
    'LICENSE.md',
    'CHANGELOG.md'
  ])
    fs.cpSync(path.join(root, name), path.join(directory, name), { recursive: true });
  // Copy only public test membership and its fixtures. Release tests must not
  // recursively invoke themselves through the installed-format test runner.
  fs.mkdirSync(path.join(directory, 'test'));
  for (const entry of fs.readdirSync(path.join(root, 'test'), { withFileTypes: true })) {
    if (entry.isDirectory() && ['release', 'tooling', 'build', 'package', 'docs'].includes(entry.name)) continue;
    if (entry.name === 'build.test.js') continue;
    fs.cpSync(path.join(root, 'test', entry.name), path.join(directory, 'test', entry.name), { recursive: true });
  }
  const env = environment(directory);
  const built = run(path.join(directory, 'scripts/build.js'), [], env);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const archive = path.join(directory, 'retained candidate.tgz');
  tar.createSync({ cwd: directory, file: archive, gzip: true, portable: true }, ['package']);
  const preload = path.join(directory, 'faults.cjs');
  fs.writeFileSync(
    preload,
    `
const fs = require('node:fs'), path = require('node:path');
const original = { temp: fs.mkdtempSync, read: fs.readFileSync, remove: fs.rmSync };
const consumers = new Set();
fs.mkdtempSync = function(prefix, ...args) {
  const directory = original.temp(prefix, ...args);
  if (path.basename(String(prefix)) === 'go-random-consumer-') {
    consumers.add(directory);
    fs.appendFileSync(process.env.CONSUMER_PATHS, JSON.stringify(directory) + '\\n');
  }
  return directory;
};
fs.readFileSync = function(file, ...args) {
  if (process.env.CONSUMER_PRIMARY && /[\\\\/]node_modules[\\\\/]go-random[\\\\/]package\\.json$/.test(String(file))) {
    if (process.env.CONSUMER_PRIMARY === 'error') throw Error('PRIMARY_CONSUMER_CHECK_FAILED');
    throw ({undefined: undefined, null: null, false: false, zero: 0, empty: ''})[process.env.CONSUMER_PRIMARY];
  }
  return original.read(file, ...args);
};
fs.rmSync = function(directory, ...args) {
  if (process.env.CONSUMER_CLEANUP === 'fail' && consumers.has(String(directory)))
    throw Error('CONSUMER_CLEANUP_FAILED');
  return original.remove(directory, ...args);
};
process.on('uncaughtExceptionMonitor', error => {
  fs.writeFileSync(process.env.CONSUMER_ERRORS, JSON.stringify({
    aggregate: error instanceof AggregateError,
    errors: (error instanceof AggregateError ? error.errors : [error]).map(value => ({
      type: typeof value, value: value instanceof Error ? value.message : String(value)
    }))
  }));
});
`
  );
  return {
    directory,
    check(args, { primary = '', cleanup = '' } = {}) {
      const paths = path.join(directory, 'consumer-paths.jsonl');
      const errors = path.join(directory, 'consumer-errors.json');
      fs.writeFileSync(paths, '');
      fs.rmSync(errors, { force: true });
      const result = run(
        path.join(directory, 'scripts/test-package.js'),
        args || ['--tarball', archive],
        {
          ...env,
          CONSUMER_PRIMARY: primary,
          CONSUMER_CLEANUP: cleanup,
          CONSUMER_PATHS: paths,
          CONSUMER_ERRORS: errors
        },
        ['--require', preload]
      );
      const consumers = fs.readFileSync(paths, 'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
      assert.equal(consumers.length, 1, 'The exact supplied archive must be installed once');
      const outcome = fs.existsSync(errors) ? JSON.parse(fs.readFileSync(errors, 'utf8')) : undefined;
      for (const consumer of consumers) {
        const relative = path.relative(directory, consumer);
        assert.ok(
          relative && !relative.startsWith('..') && !path.isAbsolute(relative),
          'Cleanup stays inside the fixture'
        );
        assert.equal(fs.existsSync(consumer), cleanup === 'fail', 'Successful cleanup must remove the consumer');
        fs.rmSync(consumer, { recursive: true, force: true });
      }
      return { ...result, outcome };
    },
    archive
  };
}

test('installed package command preserves consumer and cleanup failures', async (t) => {
  const consumer = fixture(t);
  for (const named of [false, true]) {
    await t.test(
      (named ? 'named archive' : 'positional alias') + ' preserves --node and a primary consumer error',
      () => {
        const args = [...(named ? ['--tarball', consumer.archive] : [consumer.archive]), '--node', process.execPath];
        const result = consumer.check(args, { primary: 'error' });

        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /PRIMARY_CONSUMER_CHECK_FAILED/);
        assert.doesNotMatch(result.stderr, /CONSUMER_CLEANUP_FAILED/);
        assert.deepEqual(result.outcome.errors, [{ type: 'object', value: 'PRIMARY_CONSUMER_CHECK_FAILED' }]);
      }
    );
  }

  for (const primary of ['error', 'undefined', 'null', 'false', 'zero', 'empty']) {
    await t.test('reports primary ' + primary + ' together with cleanup failure', () => {
      const result = consumer.check(undefined, { primary, cleanup: 'fail' });
      const expected = {
        error: { type: 'object', value: 'PRIMARY_CONSUMER_CHECK_FAILED' },
        undefined: { type: 'undefined', value: 'undefined' },
        null: { type: 'object', value: 'null' },
        false: { type: 'boolean', value: 'false' },
        zero: { type: 'number', value: '0' },
        empty: { type: 'string', value: '' }
      }[primary];

      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /CONSUMER_CLEANUP_FAILED/);
      if (primary === 'error') assert.match(result.stderr, /PRIMARY_CONSUMER_CHECK_FAILED/);
      assert.equal(result.outcome.aggregate, true);
      assert.deepEqual(result.outcome.errors, [expected, { type: 'object', value: 'CONSUMER_CLEANUP_FAILED' }]);
      assert.match(result.stderr, /go-random-consumer-/);
      assert.match(result.stderr, /\[errors\]/, 'CLI output must expose the retained thrown value');
    });
  }

  await t.test('an undefined primary failure still fails after successful cleanup', () => {
    const result = consumer.check(undefined, { primary: 'undefined' });

    assert.notEqual(result.status, 0);
    assert.deepEqual(result.outcome.errors, [{ type: 'undefined', value: 'undefined' }]);
  });

  for (const cleanup of ['', 'fail']) {
    await t.test(
      cleanup ? 'fails when only final consumer cleanup fails' : 'passes all installed consumers and cleans up',
      () => {
        const result = consumer.check(undefined, { cleanup });

        assert.match(
          result.stdout,
          /Packed consumer checks, \d+ installed-package type fixtures/,
          result.stdout + result.stderr
        );
        if (cleanup) {
          assert.notEqual(result.status, 0);
          assert.match(result.stderr, /CONSUMER_CLEANUP_FAILED/);
          assert.match(result.stderr, /go-random-consumer-/);
          assert.deepEqual(result.outcome.errors, [{ type: 'object', value: 'CONSUMER_CLEANUP_FAILED' }]);
        } else {
          assert.equal(result.status, 0, result.stdout + result.stderr);
          assert.equal(result.outcome, undefined);
        }
      }
    );
  }
});
