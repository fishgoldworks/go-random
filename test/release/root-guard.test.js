'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
test('development root rejects ordinary npm packing', () => {
  const manifest = require('../../package.json');
  assert.equal(manifest.private, true);
  assert.equal(manifest.exports, undefined);
  const { npm } = require('../../scripts/npm-command.js');
  assert.throws(() => npm(['pack', '--dry-run'], { cwd: root }), /pack:package/);
});
