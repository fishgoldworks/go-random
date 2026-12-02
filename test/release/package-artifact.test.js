'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

test('package verifier rejects a missing supplied tarball before invoking npm', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'random-missing-package-'));
  try {
    const marker = path.join(temp, 'npm-called');
    const fakeNpm = path.join(temp, 'npm.js');
    fs.writeFileSync(
      fakeNpm,
      `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'called');process.exit(73);`
    );
    const result = spawnSync(
      process.execPath,
      [path.join(root, 'scripts/test-package.js'), path.join(temp, 'missing.tgz')],
      {
        cwd: temp,
        encoding: 'utf8',
        env: { ...process.env, npm_execpath: fakeNpm }
      }
    );
    assert.notEqual(result.status, 0, 'A missing archive must fail');
    assert.match(result.stderr, /Tarball not found/);
    assert.equal(fs.existsSync(marker), false, 'Do not rebuild or repack a missing supplied archive');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('package consumers install the supplied bytes without packing the checkout', () => {
  const { installArtifact, digest } = require('../../scripts/lib/package-artifact.js');
  const { npm } = require('../../scripts/npm-command.js');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'random-supplied-package-'));
  let consumer;
  try {
    const source = path.join(temp, 'source');
    fs.mkdirSync(source);
    fs.writeFileSync(
      path.join(source, 'package.json'),
      JSON.stringify({ name: 'go-random', version: '0.0.0-fixture', main: 'index.js' })
    );
    fs.writeFileSync(path.join(source, 'index.js'), "module.exports = 'packed value';\n");
    const packed = JSON.parse(
      npm(['pack', '--ignore-scripts', '--json', '--pack-destination', temp], { cwd: source }).stdout
    )[0];
    const archive = path.join(temp, packed.filename);
    const before = digest(archive);
    fs.writeFileSync(path.join(source, 'index.js'), "module.exports = 'changed after packing';\n");
    consumer = installArtifact(archive);
    assert.equal(require(consumer.installed), 'packed value');
    assert.equal(consumer.sha256, before);
    assert.equal(digest(archive), before);
    assert.deepEqual(consumer.files, ['index.js', 'package.json']);
  } finally {
    if (consumer) consumer.cleanup();
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('candidate reuse rejects a changed tarball against its recorded digest', () => {
  const { requireArchive, digest } = require('../../scripts/lib/package-artifact.js');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'random-digest-'));
  try {
    const archive = path.join(temp, 'candidate.tgz');
    fs.writeFileSync(archive, 'original bytes');
    fs.writeFileSync(archive + '.sha256', digest(archive) + '  candidate.tgz\n');
    assert.equal(requireArchive(archive), archive);
    fs.appendFileSync(archive, 'changed');
    assert.throws(() => requireArchive(archive), /SHA256 does not match/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

for (const extra of [
  { path: 'package/unexpected-symlink', type: 'SymbolicLink', linkpath: 'index.js' },
  { path: 'package/unexpected-hardlink', type: 'Link', linkpath: 'package/index.js' },
  { path: 'package/unexpected-link-field', type: 'File', linkpath: 'index.js' },
  { path: 'package/index.js', type: 'File' },
  { path: 'outside/file.js', type: 'File' },
  { path: 'package/windows\\separator.js', type: 'File' },
  { path: 'package/unused/', type: 'Directory' },
  { path: 'package/unexpected-fifo', type: 'FIFO' },
  { path: 'package/unexpected-volume', type: 'TapeVolumeHeader' }
])
  test('raw archive inspection rejects ' + extra.path + ' (' + extra.type + ')', () => {
    const { Header } = require('tar'),
      { gzipSync } = require('node:zlib');
    const { installArtifact } = require('../../scripts/lib/package-artifact.js');
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'random-raw-archive-'));
    let consumer;
    try {
      function block(entry, contents = '') {
        const body = Buffer.from(contents);
        const header = new Header({ mode: 0o644, uid: 0, gid: 0, mtime: new Date(0), ...entry, size: body.length });
        header.encode();
        return Buffer.concat([header.block, body, Buffer.alloc((512 - (body.length % 512)) % 512)]);
      }
      const archive = path.join(temp, 'fixture.tgz');
      fs.writeFileSync(
        archive,
        gzipSync(
          Buffer.concat([
            block(
              { path: 'package/package.json', type: 'File' },
              JSON.stringify({ name: 'go-random', version: '0.0.0', main: 'index.js' })
            ),
            block({ path: 'package/index.js', type: 'File' }, 'module.exports = true;'),
            block(extra),
            Buffer.alloc(1024)
          ])
        )
      );
      assert.throws(() => {
        consumer = installArtifact(archive);
      }, /Unexpected tar entry|Duplicate tar entry|Invalid tar path|Empty tar directory/);
    } finally {
      if (consumer) consumer.cleanup();
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
