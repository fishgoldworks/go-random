'use strict';

// Executed with `node -e` from an installed consumer so package-name resolution
// cannot fall back to the checkout. Keep this fixture parseable by Node 8.0.0.
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var installed = process.argv[1];
var contractsPath = process.argv[2];
var api = JSON.parse(process.argv[3]);
var R = require('go-random');
var resolved = fs.realpathSync(require.resolve('go-random'));
assert.strictEqual(resolved, fs.realpathSync(path.join(installed, 'index.js')));
assert.strictEqual(require('go-random/index.js'), R);
api.functions.forEach(function (name) {
  assert.strictEqual(typeof R[name], 'function', name);
  assert.strictEqual(require('go-random/src/' + name + '.js'), R[name], name);
  assert.strictEqual(require('go-random/' + name), R[name], name);
});
Object.keys(api.aliases).forEach(function (alias) {
  assert.strictEqual(R[alias], R[api.aliases[alias]], alias);
  var route = 'go-random/' + alias;
  var legacy = process.versions.node === '8.0.0';
  if (legacy && alias === 'index') {
    // Without package exports, Node 8 resolves this spelling to index.js.
    assert.strictEqual(require(route), R);
  } else {
    assert.throws(
      function () {
        require(route);
      },
      function (error) {
        return error.code === (legacy ? 'MODULE_NOT_FOUND' : 'ERR_PACKAGE_PATH_NOT_EXPORTED');
      },
      route
    );
  }
});
var context = { window: {} };
vm.runInNewContext(fs.readFileSync(contractsPath, 'utf8'), context, { filename: contractsPath });
var entries = ['go-random', 'go-random/dist/go-random.js', 'go-random/dist/go-random.min.js'];
var total = 0;
entries.forEach(function (entry) {
  var library = require(entry);
  assert.deepStrictEqual(
    Object.keys(library).sort(),
    api.functions.concat(api.constants, Object.keys(api.aliases)).sort(),
    entry
  );
  api.constants.forEach(function (name) {
    assert.strictEqual(library[name], R[name], entry + ': ' + name);
  });
  var assertions = context.window.runBrowserContracts(library);
  assert(assertions > 0, 'Contract fixture must execute assertions');
  total += assertions;
  console.log(process.version + ' ' + entry + ': ' + assertions + ' public contract assertions');
});
console.log(
  process.version +
    ': installed root, ' +
    api.functions.length +
    ' physical subpaths and both CommonJS bundles passed (' +
    total +
    ' contract assertions)'
);
