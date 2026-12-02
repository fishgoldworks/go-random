'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
for (const failure of ['generation', 'replace', 'restore', null])
  test(`staged build ${failure || 'success'} preserves complete output`, async () => {
    const owner = path.join(__dirname, '../../scripts/lib/build-output.js');
    assert.ok(fs.existsSync(owner), 'A staged build owner is required');
    const publish = require(owner);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'library-build-'));
    try {
      for (const name of ['dist', 'es']) {
        fs.mkdirSync(path.join(root, name));
        fs.writeFileSync(path.join(root, name, 'value'), 'old-' + name);
      }
      fs.writeFileSync(path.join(root, 'README.md'), 'old-readme');
      const generate = async (stage) => {
        fs.writeFileSync(path.join(stage, 'README.md'), 'new-readme');
        for (const name of ['dist', 'es']) {
          fs.mkdirSync(path.join(stage, name));
          fs.writeFileSync(path.join(stage, name, 'value'), 'new-' + name);
        }
        await new Promise((resolve) => setTimeout(resolve, 5));
        assert.equal(fs.readFileSync(path.join(root, 'dist/value'), 'utf8'), 'old-dist');
        if (failure === 'generation') throw Error('generation failed');
      };
      let replacementFailed = false;
      const rename = (from, to) => {
        if (failure && failure !== 'generation' && from.includes('.build-stage-') && to === path.join(root, 'es')) {
          replacementFailed = true;
          throw Error('replace failed');
        }
        if (
          failure === 'restore' &&
          replacementFailed &&
          from.includes('.build-backup-') &&
          to === path.join(root, 'dist')
        )
          throw Error('restore failed');
        fs.renameSync(from, to);
      };
      if (failure)
        await assert.rejects(
          publish(root, ['README.md', 'dist', 'es'], generate, rename),
          failure === 'restore'
            ? /backup retained/
            : new RegExp(failure === 'replace' ? 'replace failed' : 'generation failed')
        );
      else await publish(root, ['README.md', 'dist', 'es'], generate, rename);
      assert.equal(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), failure ? 'old-readme' : 'new-readme');
      if (failure === 'restore') {
        const backup = fs.readdirSync(root).find((name) => name.startsWith('.build-backup-'));
        assert.ok(backup);
        assert.equal(fs.readFileSync(path.join(root, backup, 'dist/value'), 'utf8'), 'old-dist');
      } else {
        for (const name of ['dist', 'es'])
          assert.equal(fs.readFileSync(path.join(root, name, 'value'), 'utf8'), (failure ? 'old-' : 'new-') + name);
        assert.deepEqual(fs.readdirSync(root).sort(), ['README.md', 'dist', 'es']);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

// A thrown value is a failure even when it is falsy. Check the public staging
// operation and filesystem outcome rather than implementation state flags.
for (const failure of ['generation', 'replacement']) {
  for (const value of [undefined, null, false, 0, '', NaN]) {
    test(`staged build propagates ${failure} rejection ${String(value)}`, async (t) => {
      const publish = require('../../scripts/lib/build-output.js');
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-build-rejection-'));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      fs.mkdirSync(path.join(root, 'package'));
      fs.writeFileSync(path.join(root, 'package/value'), 'previous');
      const generate = async (stage) => {
        fs.mkdirSync(path.join(stage, 'package'));
        fs.writeFileSync(path.join(stage, 'package/value'), 'replacement');
        if (failure === 'generation') throw value;
      };
      const rename = (from, to) => {
        if (failure === 'replacement' && from.includes('.build-stage-')) throw value;
        fs.renameSync(from, to);
      };
      await assert.rejects(publish(root, ['package'], generate, rename), (error) => Object.is(error, value));
      assert.equal(fs.readFileSync(path.join(root, 'package/value'), 'utf8'), 'previous');
      assert.deepEqual(fs.readdirSync(root), ['package']);
    });
  }
}

test('staged build accepts a falsy successful result with no previous output', async (t) => {
  const publish = require('../../scripts/lib/build-output.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-build-first-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  await publish(root, ['package'], async (stage) => {
    fs.mkdirSync(path.join(stage, 'package'));
    fs.writeFileSync(path.join(stage, 'package/value'), 'new');
    return null;
  });
  assert.equal(fs.readFileSync(path.join(root, 'package/value'), 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(root), ['package']);
});

test('staged build preserves a falsy cause when cleanup also fails', async (t) => {
  const publish = require('../../scripts/lib/build-output.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-build-cleanup-'));
  const remove = fs.rmSync;
  const cleanupError = new Error('injected stage cleanup failure');
  const mock = t.mock.method(fs, 'rmSync', (file, options) => {
    if (path.basename(file).startsWith('.build-stage-')) throw cleanupError;
    return remove(file, options);
  });
  try {
    await assert.rejects(
      publish(root, ['package'], async () => {
        throw null;
      }),
      (error) => {
        assert(error instanceof AggregateError);
        assert.deepEqual(error.errors, [null, cleanupError]);
        assert.match(error.message, /stage cleanup failed/);
        return true;
      }
    );
    assert.equal(fs.readdirSync(root).filter((name) => name.startsWith('.build-stage-')).length, 1);
  } finally {
    mock.mock.restore();
    remove(root, { recursive: true, force: true });
  }
});

test('staged build retains backups and causes after failed restoration of a falsy rejection', async (t) => {
  const publish = require('../../scripts/lib/build-output.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-build-recovery-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'package'));
  fs.writeFileSync(path.join(root, 'package/value'), 'previous');
  const recoveryError = new Error('injected recovery failure');
  const rename = (from, to) => {
    if (from.includes('.build-stage-')) throw false;
    if (from.includes('.build-backup-')) throw recoveryError;
    fs.renameSync(from, to);
  };
  await assert.rejects(
    publish(root, ['package'], async (stage) => fs.mkdirSync(path.join(stage, 'package')), rename),
    (error) => {
      assert(error instanceof AggregateError);
      assert.deepEqual(error.errors, [false, recoveryError]);
      assert.match(error.message, /backup retained/);
      return true;
    }
  );
  const backups = fs.readdirSync(root).filter((name) => name.startsWith('.build-backup-'));
  assert.equal(backups.length, 1);
  assert.equal(fs.readFileSync(path.join(root, backups[0], 'package/value'), 'utf8'), 'previous');
  assert(!fs.readdirSync(root).some((name) => name.startsWith('.build-stage-')));
});

test('staged build rejects a missing output before replacing any previous output', async (t) => {
  const publish = require('../../scripts/lib/build-output.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-build-missing-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'first'), 'old-first');
  fs.writeFileSync(path.join(root, 'second'), 'old-second');
  await assert.rejects(
    publish(root, ['first', 'second'], async (stage) => fs.writeFileSync(path.join(stage, 'first'), 'new-first')),
    /Missing staged output: second/
  );
  assert.equal(fs.readFileSync(path.join(root, 'first'), 'utf8'), 'old-first');
  assert.equal(fs.readFileSync(path.join(root, 'second'), 'utf8'), 'old-second');
  assert.deepEqual(fs.readdirSync(root).sort(), ['first', 'second']);
});

for (const cleanup of ['stage', 'backup']) {
  for (const previous of [false, true]) {
    test(`staged build reports installed outputs after ${cleanup} cleanup failure, previous=${previous}`, async (t) => {
      const publish = require('../../scripts/lib/build-output.js');
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-installed-cleanup-'));
      assert.equal(path.dirname(fs.realpathSync(root)), fs.realpathSync(os.tmpdir()));
      const remove = fs.rmSync;
      const cleanupError = Object.assign(new Error('injected cleanup denial'), { code: 'EPERM' });
      if (previous) {
        fs.mkdirSync(path.join(root, 'package'));
        fs.writeFileSync(path.join(root, 'package/value'), 'previous');
      }
      const mock = t.mock.method(fs, 'rmSync', (file, options) => {
        if (path.dirname(file) === root && path.basename(file).startsWith('.build-' + cleanup + '-')) {
          throw cleanupError;
        }
        return remove(file, options);
      });
      try {
        await assert.rejects(
          publish(root, ['package'], async (stage) => {
            fs.mkdirSync(path.join(stage, 'package'));
            fs.writeFileSync(path.join(stage, 'package/value'), 'replacement');
          }),
          (error) => {
            assert.equal(error.cause, cleanupError);
            assert.match(error.message, /outputs installed/);
            assert.ok(error.message.includes(root), 'Report the installed output location');
            const retained = fs.readdirSync(root).filter((name) => name.startsWith('.build-'));
            for (const name of retained)
              assert.ok(error.message.includes(path.join(root, name)), 'Report retained directory ' + name);
            if (!retained.some((name) => name.startsWith('.build-backup-'))) {
              assert.doesNotMatch(error.message, /backup directory remains/i);
            }
            return true;
          }
        );
        assert.equal(fs.readFileSync(path.join(root, 'package/value'), 'utf8'), 'replacement');
        const backups = fs.readdirSync(root).filter((name) => name.startsWith('.build-backup-'));
        if (previous) {
          assert.equal(backups.length, 1);
          assert.equal(fs.readFileSync(path.join(root, backups[0], 'package/value'), 'utf8'), 'previous');
        } else if (cleanup === 'stage') {
          assert.equal(backups.length, 0);
        }
      } finally {
        mock.mock.restore();
        remove(root, { recursive: true, force: true });
      }
    });
  }
}
