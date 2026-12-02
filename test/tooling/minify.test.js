'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { minify } = require('../../scripts/minify.js');
const cases = [
  ['automatic semicolon insertion', 'function f(){return\n42;} result = f();'],
  ['regular expressions', "result = /a+\\s*b/g.test('aaa b');"],
  ['division', 'result = 9 / 3 / 3;'],
  ['unicode and escape sequences', "result = '\\n😀a';"],
  ['template literals', 'var a=2; result = `line 1\nvalue ${a+3}`;'],
  ['postfix increment', 'var a=1; a++; result = a;'],
  ['adjacent plus operators', 'result = 1 + +2;'],
  ['comments and strings', "/*comment*/ result = 'a // b /* c */'; // last"],
  ['object and accessors', 'var o={get value(){return 42;}};result=o.value;'],
  ['conditional regexp', "result = true ? /x/.test('x') : false;"]
];
for (const [name, source] of cases)
  test(`minify: preserves ${name}`, () => {
    const before = {},
      after = {};
    const { code, map } = minify(source, 'sample.js');
    vm.runInNewContext(source, before);
    vm.runInNewContext(code, after);
    assert.deepEqual(after.result, before.result);
    assert.equal(map.version, 3);
    assert.equal(map.sources[0], 'sample.js');
    assert(map.sourcesContent[0].includes('result'));
    assert(map.mappings.length > 0);
  });

// Compression must do more than reprint whitespace; public names stay observable.
test('minify: compresses expressions and mangles local identifiers', () => {
  const source =
    'result = (function calculate(input) { var unnecessarilyLongLocalName = input + 1; var anotherLongLocalName = unnecessarilyLongLocalName * 2; return anotherLongLocalName; })(3);';
  const { code } = minify(source, 'sample.js');
  const scope = {};
  vm.runInNewContext(code, scope);
  assert.equal(scope.result, 8);
  assert(code.length < source.length * 0.6, 'Expected actual compression and local identifier mangling');
});

test('minify: preserves function names and getter effects', () => {
  const source =
    'function publicFunctionName() {} var reads = 0; var o = {get value() { reads++; return 1; }}; o.value; result = [publicFunctionName.name, reads];';
  const { code } = minify(source, 'sample.js');
  const scope = {};
  vm.runInNewContext(code, scope);
  assert.deepEqual(Array.from(scope.result), ['publicFunctionName', 1]);
});

test('minify: composes a build map through to separate authored sources', () => {
  const sourceMap = {
    version: 3,
    file: 'sample.js',
    sources: ['../src/first.js', '../src/second.js'],
    sourcesContent: ['\n\nfirst();', '\nsecond();'],
    names: [],
    mappings: 'AAEA;ACDA'
  };
  const { code, map } = minify('first();\nsecond();\n', 'sample.js', '', sourceMap);
  assert.deepEqual(map.sources, sourceMap.sources);
  assert.deepEqual(map.sourcesContent, sourceMap.sourcesContent);
  const mappings = [...require('typescript').decodeMappings(map.mappings)];
  for (const [index, name] of ['first', 'second'].entries()) {
    const column = code.indexOf(name);
    const mapping = mappings.find((entry) => entry.generatedLine === 0 && entry.generatedCharacter === column);
    assert.ok(mapping, 'Missing mapping for ' + name);
    assert.equal(mapping.sourceIndex, index);
    assert.equal(mapping.sourceLine, index === 0 ? 2 : 1);
    assert.equal(mapping.sourceCharacter, 0);
  }
});
