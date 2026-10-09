'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');

for (const corruption of [false, true]) {
  test(
    corruption
      ? 'artifact verification rejects corrupted embedded source'
      : 'artifact verification accepts equivalent source-map line endings',
    (t) => {
      const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-source-map-'));
      t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
      for (const name of [
        'src',
        'types',
        'test',
        'scripts',
        'index.js',
        'LICENSE.md',
        'package.json',
        'package-lock.json'
      ])
        fs.cpSync(path.join(root, name), path.join(fixture, name), { recursive: true });
      fs.cpSync(require('../../scripts/package-layout.js').consumerRoot(), path.join(fixture, 'package'), {
        recursive: true
      });
      const mapFile = path.join(fixture, 'package/dist/go-random.min.js.map');
      const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
      map.sourcesContent[0] = corruption
        ? map.sourcesContent[0] + '\n// Corrupted embedded source\n'
        : map.sourcesContent[0].replace(/\r\n|\r|\n/g, '\r\n');
      fs.writeFileSync(mapFile, JSON.stringify(map));
      const environment = {
        ...process.env,
        GO_RANDOM_PACKAGE_ROOT: path.join(fixture, 'package'),
        NODE_PATH: path.join(root, 'node_modules')
      };
      delete environment.NODE_TEST_CONTEXT;
      delete environment.GO_RANDOM_ENTRY;
      delete environment.NODE_V8_COVERAGE;
      const result = spawnSync(process.execPath, [path.join(fixture, 'scripts/test-artifacts.js')], {
        cwd: fixture,
        env: environment,
        encoding: 'utf8',
        timeout: 30000,
        maxBuffer: 16 * 1024 * 1024
      });
      if (result.error) throw result.error;
      if (corruption) {
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /sourcesContent must match packaged/);
      } else assert.equal(result.status, 0, result.stdout + result.stderr);
    }
  );
}
