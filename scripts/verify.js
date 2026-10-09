'use strict';
const path = require('node:path');
const { npm } = require('./npm-command.js');
const { packPackage } = require('./pack-package.js');
const { requireArchive, digest, installArtifact } = require('./lib/package-artifact.js');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2),
  all = args.includes('--all');
const positional = args.filter((value) => value !== '--all');
if (positional.length > 1 || positional.some((value) => value.startsWith('--'))) {
  throw new Error('Usage: node scripts/verify.js [--all] [tarball]');
}
if (all && !process.env.NODE8_BIN)
  throw new Error('verify:all requires NODE8_BIN pointing to Node 8.0.0, plus installed Chrome/Chromium.');
const archive = positional.length ? requireArchive(positional[0]) : packPackage().archive;
const sha256 = digest(archive);
const candidate = installArtifact(archive);
try {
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
    ...(all ? ['test:browser'] : [])
  ]) {
    if (digest(archive) !== sha256) throw new Error('Release tarball changed: ' + archive);
    const artifactArgs = ['test:package', 'test:browser'].includes(command) ? ['--', archive] : [];
    npm(['run', command, ...artifactArgs], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, GO_RANDOM_PACKAGE_ROOT: candidate.installed }
    });
  }
  if (digest(archive) !== sha256) throw new Error('Release tarball changed: ' + archive);
  console.log(JSON.stringify({ verified: all ? 'verify:all' : 'verify', archive, sha256 }, null, 2));
} finally {
  candidate.cleanup();
}
