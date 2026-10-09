'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
for (const file of ['go-random.js', 'go-random.min.js']) {
  for (const globals of [{ module: null }, { exports: null }, { module: null, exports: null }]) {
    test(file + ': nullable loader globals ' + JSON.stringify(globals), () => {
      const scope = { ...globals };
      vm.runInNewContext(
        fs.readFileSync(path.join(require('../../scripts/package-layout.js').consumerRoot(), 'dist', file), 'utf8'),
        scope
      );
      assert.equal(scope.Random.randInt(2, 2), 2);
    });
  }
}
