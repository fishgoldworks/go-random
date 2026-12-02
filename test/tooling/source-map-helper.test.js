'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { assemble, decodeMappings, encodeMappings } = require('../../scripts/lib/source-map.js');

test('source map assembly offsets module positions and leaves generated wrappers unmapped', () => {
  const first = {
    version: 3,
    sources: ['../src/first.js'],
    sourcesContent: ['\nfirst();'],
    names: ['first'],
    mappings: 'AACAA'
  };
  const second = {
    version: 3,
    sources: ['../src/second.js'],
    sourcesContent: ['second();'],
    names: ['second'],
    mappings: 'AAAAA'
  };
  const output = assemble('bundle.js', [
    { code: 'wrapper\n{' },
    { code: 'first();', map: first },
    { code: '}\n\n{' },
    { code: 'second();', map: second },
    { code: '}' }
  ]);
  assert.equal(output.code, 'wrapper\n{first();}\n\n{second();}');
  assert.deepEqual(output.map.sources, ['../src/first.js', '../src/second.js']);
  assert.deepEqual(output.map.sourcesContent, ['\nfirst();', 'second();']);
  assert.deepEqual(output.map.names, ['first', 'second']);
  const mappings = [...ts.decodeMappings(output.map.mappings)];
  assert.deepEqual(
    mappings.filter((entry) => entry.sourceIndex !== undefined),
    [
      { generatedLine: 1, generatedCharacter: 1, sourceIndex: 0, sourceLine: 1, sourceCharacter: 0, nameIndex: 0 },
      { generatedLine: 3, generatedCharacter: 1, sourceIndex: 1, sourceLine: 0, sourceCharacter: 0, nameIndex: 1 }
    ]
  );
  assert.ok(
    mappings.some(
      (entry) => entry.generatedLine === 1 && entry.generatedCharacter === 9 && entry.sourceIndex === undefined
    )
  );
  assert.equal(encodeMappings(decodeMappings(output.map.mappings)), output.map.mappings);
});

for (const mappings of ['!', 'g', 'AA', 'AAA', 'AAAAAA', ',', 'D', 'ggggggggggggggggA']) {
  test('source map decoding rejects malformed mapping ' + JSON.stringify(mappings), () => {
    assert.throws(() => decodeMappings(mappings), /source map/i);
  });
}
