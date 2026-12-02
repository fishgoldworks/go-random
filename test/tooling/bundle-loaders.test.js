'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
for (const file of ['go-random.js', 'go-random.min.js']) {
  for (const globals of [{ module: null }, { exports: null }, { module: null, exports: null }]) {
    test(file + ': nullable loader globals ' + JSON.stringify(globals), () => {
      const existingRandom = {};
      const scope = { ...globals, Random: existingRandom };
      vm.runInNewContext(
        fs.readFileSync(path.join(require('../../scripts/package-layout.js').consumerRoot(), 'dist', file), 'utf8'),
        scope
      );
      assert.equal(scope.goRandom?.randInt(2, 2), 2);
      assert.equal(scope.Random, existingRandom);
    });
  }
}
