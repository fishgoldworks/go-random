'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { parseArgs, inspect } = require('node:util');
const { npm } = require('./npm-command.js');
const { packPackage } = require('./pack-package.js');
const { requireArchive, digest, installArtifact, archiveInventory, inventory } = require('./lib/package-artifact.js');
const { outsidePackage } = require('./lib/package-path.js');
const { root, packageRoot } = require('./package-layout.js');

async function main() {
  const usage = 'Usage: node scripts/verify.js [--all] [--tarball path | positional-tarball]';
  const { values, positionals, tokens } = parseArgs({
    allowPositionals: true,
    tokens: true,
    options: { all: { type: 'boolean' }, tarball: { type: 'string' } }
  });
  if (
    positionals.length > 1 ||
    tokens.filter((token) => token.kind === 'option' && token.name === 'tarball').length > 1 ||
    (values.tarball !== undefined && positionals.length) ||
    values.tarball === ''
  ) {
    throw new Error(usage);
  }
  const supplied = values.tarball ?? positionals[0];
  let archive;
  let sha256;
  if (supplied !== undefined) {
    archive = outsidePackage(requireArchive(supplied));
    sha256 = digest(archive);
    archiveInventory(archive);
  }
  if (values.all && !process.env.NODE8_BIN) {
    throw new Error('verify:all requires NODE8_BIN pointing to Node 8.0.0, plus installed Chrome/Chromium.');
  }
  if (archive) npm(['run', 'build'], { cwd: root, stdio: 'inherit' });
  else ({ archive, sha256 } = await packPackage());
  const checkUnchanged = () => {
    if (digest(archive) !== sha256) throw new Error('Release tarball changed: ' + archive);
  };
  checkUnchanged();
  const candidate = installArtifact(archive);
  let failed = false;
  let failure;
  try {
    assert.equal(candidate.sha256, sha256, 'Release tarball changed during installation: ' + archive);
    const files = inventory(packageRoot);
    assert.deepEqual(candidate.files, files, 'Candidate inventory differs from the fresh build');
    for (const file of files) {
      assert(
        fs.readFileSync(path.join(packageRoot, file)).equals(fs.readFileSync(path.join(candidate.installed, file))),
        'Candidate differs from fresh build: ' + file
      );
    }
    console.log('Candidate matches the complete fresh build.');
    for (const command of [
      'test:docs',
      'test:examples',
      'coverage',
      'test:types',
      'test:build',
      'test:tooling',
      'test:artifacts',
      'test:loaders',
      'test:mutations',
      'test:package',
      'test:release',
      ...(values.all ? ['test:browser', 'test:browser:engines'] : [])
    ]) {
      checkUnchanged();
      const artifactArgs =
        command === 'test:package'
          ? ['--', '--tarball', archive]
          : ['test:browser', 'test:browser:engines'].includes(command)
            ? ['--', archive]
            : [];
      npm(['run', command, ...artifactArgs], {
        cwd: root,
        stdio: 'inherit',
        env: { ...process.env, GO_RANDOM_PACKAGE_ROOT: candidate.installed }
      });
    }
    checkUnchanged();
  } catch (error) {
    failed = true;
    failure = error;
  } finally {
    try {
      candidate.cleanup();
    } catch (cleanupError) {
      failure = failed
        ? new AggregateError([failure, cleanupError], 'Verification and cleanup failed at ' + candidate.consumer)
        : cleanupError;
      failed = true;
    }
  }
  if (failed) throw failure;
  console.log(
    JSON.stringify({ verified: values.all ? 'verify:all' : 'verify', archive, sha256, sourceMatch: true }, null, 2)
  );
}
main().catch((error) => {
  console.error(inspect(error, { depth: null, colors: false, customInspect: false }));
  process.exitCode = 1;
});
