'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process');
// Invoke npm through Node so paths and Windows npm.cmd wrappers need no shell.
const candidates = [
  process.env.npm_execpath,
  path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js'),
  path.resolve(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')
].filter(Boolean);
const executable = candidates.find((file) => fs.existsSync(file));
exports.npm = function (args, options = {}) {
  if (!executable) throw new Error('Cannot locate npm CLI. Run this script through npm run.');
  const result = spawnSync(process.execPath, [executable, ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    ...options
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`npm ${args.join(' ')} failed:\n${result.stdout || ''}\n${result.stderr || ''}`);
  return result;
};
