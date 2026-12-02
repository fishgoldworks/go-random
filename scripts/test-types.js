'use strict';
const path = require('node:path'),
  fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const assert = require('node:assert/strict'),
  ts = require('typescript');
const { functions, constants, aliases } = require('./api.js');
function checkDocumentation(installed) {
  let descriptions = 0,
    signatures = 0;
  for (const format of ['cjs', 'esm']) {
    const file = path.join(installed, 'types', format, 'index.d.ts');
    const program = ts.createProgram([file], { noEmit: true, skipLibCheck: true });
    const checker = program.getTypeChecker(),
      source = program.getSourceFile(file);
    const exports = checker.getExportsOfModule(checker.getSymbolAtLocation(source));
    function inspect(symbol, label) {
      assert.ok(symbol, 'Missing documented symbol: ' + label);
      assert.ok(ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim(), 'Missing tooltip: ' + label);
      const tags = symbol.getJsDocTags(checker);
      assert.ok(
        tags.some((tag) => tag.name === 'see' && ts.displayPartsToString(tag.text || []).includes('docs/API.md#')),
        'Missing reference link: ' + label
      );
      descriptions++;
      const type = checker.getTypeOfSymbolAtLocation(symbol, source);
      for (const signature of type.getCallSignatures()) {
        assert.ok(
          ts.displayPartsToString(signature.getDocumentationComment(checker)).trim(),
          'Missing overload tooltip: ' + label
        );
        assert.ok(
          signature.getJsDocTags().some((tag) => tag.name === 'returns'),
          'Missing result meaning: ' + label
        );
        for (const parameter of signature.getParameters()) {
          assert.ok(
            ts.displayPartsToString(parameter.getDocumentationComment(checker)).trim(),
            'Missing parameter description: ' + label + '.' + parameter.name
          );
        }
        signatures++;
      }
    }
    for (const name of [...functions, ...constants])
      inspect(
        exports.find((symbol) => symbol.name === name),
        format + ':' + name
      );
    if (format === 'cjs') {
      for (const name of Object.keys(aliases))
        inspect(
          exports.find((symbol) => symbol.name === name),
          'CommonJS alias:' + name
        );
    } else {
      const namespace = checker.getTypeOfSymbolAtLocation(
        exports.find((symbol) => symbol.name === 'default'),
        source
      );
      for (const name of [...functions, ...constants, ...Object.keys(aliases)])
        inspect(namespace.getProperty(name), 'default:' + name);
    }
    const bound = checker.getDeclaredTypeOfSymbol(exports.find((symbol) => symbol.name === 'Random'));
    for (const property of bound.getProperties()) inspect(property, format + ':Random.' + property.name);
    const stringFunction = checker.getTypeOfSymbolAtLocation(
      exports.find((symbol) => symbol.name === 'randStr'),
      source
    );
    for (const name of constants) inspect(stringFunction.getProperty(name), format + ':randStr.' + name);
  }
  console.log(
    descriptions + ' public declaration tooltips and ' + signatures + ' callable signatures retain documentation'
  );
}
const fixture = require('./lib/consumer.js').createConsumer();
try {
  const directory = path.join(fixture.consumer, 'test/types');
  fs.cpSync(path.join(root, 'test/types'), directory, { recursive: true });
  const files = fs
    .readdirSync(directory)
    .filter((n) => /\.[cm]ts$/.test(n))
    .map((n) => path.join(directory, n));
  const typeRoots = path.join(fixture.consumer, 'empty-types');
  fs.mkdirSync(typeRoots);
  const compiler = require.resolve('typescript/bin/tsc');
  for (const [label, moduleOptions] of [
    ['NodeNext', ['--module', 'NodeNext']],
    ['Preserve/Bundler', ['--module', 'Preserve', '--moduleResolution', 'Bundler']]
  ]) {
    const result = spawnSync(
      process.execPath,
      [
        compiler,
        '--strict',
        '--noUncheckedIndexedAccess',
        '--exactOptionalPropertyTypes',
        '--noEmit',
        ...moduleOptions,
        '--target',
        'ES2022',
        '--lib',
        'ES2017',
        '--typeRoots',
        typeRoots,
        '--skipLibCheck',
        'false',
        ...files
      ],
      { cwd: fixture.consumer, stdio: 'inherit' }
    );
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(label + ' consumer type checks failed');
    console.log(
      files.length + ' CommonJS/ESM consumer type fixtures passed (' + label + ', including expected errors)'
    );
  }
  checkDocumentation(path.join(fixture.consumer, 'node_modules/go-random'));
  require('./test-types-compat')({ directory: path.join(fixture.consumer, 'node_modules/go-random') });
} finally {
  fixture.cleanup();
}
