'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const files = fs
  .readdirSync(path.join(root, 'test/tooling'))
  .filter((n) => n.endsWith('.test.js'))
  .sort()
  .map((n) => path.join(root, 'test/tooling', n));
if (files.length === 0) throw new Error('No tooling test files found');
const result = spawnSync(process.execPath, ['--test', ...files], { cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status === null ? 1 : result.status);
