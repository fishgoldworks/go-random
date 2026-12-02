'use strict';
const assert = require('node:assert/strict');
const path = require('node:path'),
  fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');
const { functions, constants, aliases } = require('./api.js');
const root = path.resolve(__dirname, '..');
const fixture = require('./lib/consumer.js').createConsumer();
function run(args, options = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: fixture.consumer,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    ...options
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
try {
  fs.copyFileSync(path.join(root, 'test/modules/consumer.cjs'), path.join(fixture.consumer, 'modules.cjs'));
  run(['modules.cjs', JSON.stringify({ functions, constants, aliases, version: require('../package.json').version })]);
  const execution = run([path.join(root, 'scripts/test.js')], {
    cwd: root,
    env: { ...process.env, GO_RANDOM_ENTRY: path.join(fixture.installed, 'es/index.js') }
  });
  console.log('ESM: ' + execution.match(/# tests (\d+)/)[1] + ' public API tests passed');
  // Inspect the actual emitted modules, so the installed tarball needs no
  // development-only module graph and cannot rely on a stale graph file.
  const esmRoot = path.join(fixture.installed, 'es'),
    reached = new Set();
  function visit(file) {
    if (!file.startsWith(esmRoot + path.sep)) throw new Error('Nonlocal ESM dependency: ' + file);
    if (reached.has(file)) return;
    reached.add(file);
    const ast = ts.createSourceFile(
      file,
      fs.readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS
    );
    assert.equal(ast.parseDiagnostics.length, 0, 'Invalid emitted ESM: ' + file);
    for (const statement of ast.statements) {
      if ((ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) && statement.moduleSpecifier) {
        const specifier = statement.moduleSpecifier.text;
        assert(specifier.startsWith('.'), 'Expected static local dependency');
        visit(path.resolve(path.dirname(file), specifier));
      }
    }
  }
  visit(path.join(esmRoot, 'randInt.js'));
  assert(!reached.has(path.join(esmRoot, 'randStr.js')));
  assert(!reached.has(path.join(esmRoot, 'createRandom.js')));
  assert.equal(reached.size, 4);
  const bytes = [...reached].reduce((sum, file) => sum + fs.statSync(file).size, 0);
  console.log(
    'All ' +
      functions.length +
      ' canonical subpaths and legacy paths passed. Namespace aliases stay on the root object.'
  );
  console.log(
    'randInt ESM dependency graph: ' +
      reached.size +
      ' modules, ' +
      bytes +
      ' uncompressed bytes (not a bundle/minifier measurement).'
  );
} finally {
  fixture.cleanup();
}
