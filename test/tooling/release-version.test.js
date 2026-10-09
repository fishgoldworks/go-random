'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

for (const version of ['2.0.1', '2.0.0-rc.1', '3.0.0']) {
  test(`release verification accepts current manifest version ${version}`, () => {
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-version-'));
    try {
      // Exercise the actual module verification CLI in a new package.
      // No production source text or private runtime helper is inspected.
      for (const name of ['src', 'test', 'scripts', 'package.json', 'package-lock.json', 'index.js'])
        fs.cpSync(path.join(root, name), path.join(fixture, name), { recursive: true });
      for (const name of ['package.json', 'package-lock.json']) {
        const file = path.join(fixture, name),
          json = JSON.parse(fs.readFileSync(file, 'utf8'));
        json.version = version;
        if (json.packages && json.packages['']) json.packages[''].version = version;
        fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
      }
      fs.cpSync(require('../../scripts/package-layout.js').consumerRoot(), path.join(fixture, 'package'), {
        recursive: true
      });
      const publishedFile = path.join(fixture, 'package/package.json');
      const published = JSON.parse(fs.readFileSync(publishedFile, 'utf8'));
      published.version = version;
      fs.writeFileSync(publishedFile, JSON.stringify(published));
      const environment = {
        ...process.env,
        GO_RANDOM_PACKAGE_ROOT: path.join(fixture, 'package'),
        NODE_PATH: path.join(root, 'node_modules')
      };
      // A subprocess must not inherit the parent node:test worker protocol.
      delete environment.NODE_TEST_CONTEXT;
      delete environment.GO_RANDOM_ENTRY;
      delete environment.NODE_V8_COVERAGE;
      const result = spawnSync(process.execPath, [path.join(fixture, 'scripts/test-modules.js')], {
        cwd: fixture,
        env: environment,
        encoding: 'utf8',
        timeout: 30000,
        maxBuffer: 16 * 1024 * 1024
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
      fs.rmSync(fixture, { recursive: true, force: true });
    }
  });
}
