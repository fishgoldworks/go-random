'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { installArtifact } = require('./lib/package-artifact.js');
const { consumerRoot, root } = require('./package-layout.js');
if (process.argv.length > 3) throw new Error('Usage: node scripts/test-browser-engines.js [tarball]');
const artifact = process.argv[2] ? installArtifact(process.argv[2]) : undefined;
try {
  const result = spawnSync(process.execPath, ['--test', path.join(root, 'test/browser/engines.test.cjs')], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, GO_RANDOM_BROWSER_PACKAGE: artifact ? artifact.installed : consumerRoot() }
  });
  if (result.error) throw result.error;
  process.exitCode = result.status === null ? 1 : result.status;
} finally {
  if (artifact) artifact.cleanup();
}
