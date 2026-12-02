'use strict';

// Runs via node -e from the consumer directory; no test-runner or module cache.
var fs = require('fs');
var path = require('path');
var vm = require('vm');
// Older Node versions lazily load stdio through net, which requires Symbol.
// Binding console.log alone does not initialise those streams on every version.
// Prepare host diagnostics before disabling capabilities; no library code is loaded.
var log = console.log.bind(console);
process.stdout.write('');
process.stderr.write('');
var toURL = require('url').pathToFileURL;
var options = JSON.parse(process.argv[1]);
var contracts = require(options.contracts);
var source = fs.readFileSync(options.contracts, 'utf8');
var assertions = 0;
function checked(api, state) {
  assertions += contracts.check(api.default || api, state);
}
function freshRequire(entry) {
  Object.keys(require.cache).forEach(function (file) {
    if (file.indexOf(options.root + path.sep) === 0) delete require.cache[file];
  });
  return require(entry);
}
if (options.mode === 'umd') {
  ['global', 'amd', 'exports', 'commonjs'].forEach(function (loader) {
    var context = vm.createContext({});
    var setup = '(function(){var module={exports:{}};' + source + ';return module.exports;})()';
    var local = vm.runInContext(setup, context);
    var realm = vm.runInContext('this', context);
    var state = local.prepare(realm, options.scenario);
    var api;
    if (loader === 'amd') {
      context.define = function (deps, factory) {
        api = factory();
      };
      context.define.amd = {};
    }
    if (loader === 'exports') context.exports = {};
    if (loader === 'commonjs') context.module = { exports: {} };
    vm.runInContext(fs.readFileSync(options.entry, 'utf8'), context, { filename: options.entry, timeout: 5000 });
    api =
      api ||
      (loader === 'exports'
        ? context.exports.goRandom
        : loader === 'commonjs'
          ? context.module.exports
          : context.goRandom);
    assertions += local.check(api, state);
  });
  log(JSON.stringify({ assertions: assertions }));
} else {
  var state = contracts.prepare(global, options.scenario);
  var focused = {};
  if (options.mode === 'esm') {
    var load = new Function('specifier', 'return import(specifier)');
    (async function () {
      for (var i = 0; i < options.functions.length; i++) {
        var name = options.functions[i];
        var specifier = options.installed
          ? 'go-random/' + name
          : toURL(path.join(path.dirname(options.entry), name + '.js')).href;
        var imported = await load(specifier);
        if (imported[name] !== imported.default) throw new Error('Named/default identity: ' + name);
        focused[name] = imported.default;
      }
      checked(focused, state);
      checked(await load(options.installed ? 'go-random' : toURL(options.entry).href), state);
      log(JSON.stringify({ assertions: assertions }));
    })().catch(function (error) {
      console.error(error);
      process.exitCode = 1;
    });
  } else {
    options.functions.forEach(function (name) {
      var entry = options.installed ? 'go-random/' + name : path.join(options.root, 'src', name + '.js');
      focused[name] = freshRequire(entry);
    });
    checked(focused, state);
    checked(freshRequire(options.installed ? 'go-random' : options.entry), state);
    log(JSON.stringify({ assertions: assertions }));
  }
}
