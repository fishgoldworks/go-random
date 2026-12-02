'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { decodeMappings } = require('./source-map.js');
const normalizeLineEndings = (text) => text.replace(/\r\n?/g, '\n');

function sourceFiles(root) {
  const result = ['../index.js'];
  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.name.endsWith('.js')) result.push('../' + path.relative(root, file).split(path.sep).join('/'));
    }
  }
  visit(path.join(root, 'src'));
  return result.sort();
}

function position(text, offset) {
  const lines = text.slice(0, offset).split('\n');
  return { line: lines.length - 1, column: lines.at(-1).length };
}

function checkMap(root, filename, expectedSources) {
  const code = normalizeLineEndings(fs.readFileSync(path.join(root, 'dist', filename), 'utf8'));
  const references = [...code.matchAll(/^\/\/# sourceMappingURL=([^\n]+)$/gm)].map((match) => match[1]);
  assert.deepEqual(references, [filename + '.map'], filename + ' sourceMappingURL reference must resolve to its map');
  const map = JSON.parse(fs.readFileSync(path.join(root, 'dist', references[0]), 'utf8'));
  assert.equal(map.version, 3);
  assert.equal(map.file, filename, 'Source map file must identify its bundle');
  assert.ok(!map.sourceRoot, 'Source map sourceRoot must resolve within the package');
  assert.ok(Array.isArray(map.sources), 'Source map must list authored sources');
  assert.ok(Array.isArray(map.names), 'Source map must list names');
  assert.ok(Array.isArray(map.sourcesContent), 'Source map must embed authored sourcesContent');
  assert.equal(map.sourcesContent.length, map.sources.length, 'Source map must embed every authored source');
  const originalLines = map.sources.map((source, index) => {
    assert.ok(
      typeof source === 'string' && /^\.\.\/(?:index\.js|src\/(?:utils\/)?[A-Za-z]+\.js)$/.test(source),
      'Invalid authored source map path: ' + source
    );
    assert.equal(typeof map.sourcesContent[index], 'string', 'Source map must embed authored sourcesContent');
    const original = normalizeLineEndings(fs.readFileSync(path.resolve(root, 'dist', source), 'utf8'));
    assert.equal(
      normalizeLineEndings(map.sourcesContent[index]),
      original,
      'Source map sourcesContent must match packaged ' + source
    );
    return original.split('\n');
  });
  assert.deepEqual([...map.sources].sort(), expectedSources, 'Source map must cover every packaged authored source');
  assert.ok(typeof map.mappings === 'string' && map.mappings.length > 0, 'Source map must contain mappings');
  const mappings = decodeMappings(map.mappings),
    generatedLines = code.split('\n'),
    mappedSources = new Set();
  for (const mapping of mappings) {
    assert.ok(
      mapping.line < generatedLines.length && mapping.column <= generatedLines[mapping.line].length,
      'Source map generated position is out of range'
    );
    if (mapping.source === undefined) continue;
    assert.ok(mapping.source >= 0 && mapping.source < map.sources.length, 'Source map source index is out of range');
    const lines = originalLines[mapping.source];
    assert.ok(
      mapping.originalLine >= 0 &&
        mapping.originalLine < lines.length &&
        mapping.originalColumn >= 0 &&
        mapping.originalColumn <= lines[mapping.originalLine].length,
      'Source map original position is out of range'
    );
    assert.ok(
      mapping.name === undefined || (mapping.name >= 0 && mapping.name < map.names.length),
      'Source map name index is out of range'
    );
    mappedSources.add(mapping.source);
  }
  assert.equal(mappedSources.size, map.sources.length, 'Source map mappings must reach every authored source');
  // These retained tokens cover the entry, a public function and two helpers.
  // Exact original line/column checks reject valid-looking but uncomposed maps.
  for (const [source, token] of [
    ['../index.js', 'randBool'],
    ['../src/randStr.js', 'Expected every alphabet entry to be a string'],
    ['../src/utils/randomUnit.js', 'Expected random() to return a number'],
    ['../src/utils/getItems.js', 'Named weights cannot describe an iterable collection']
  ]) {
    const original = originalLines[map.sources.indexOf(source)].join('\n');
    const adjustment = source === '../index.js' ? 0 : 1;
    const offset = code.indexOf(token) - adjustment;
    assert.ok(offset >= 0, 'Missing source map representative token: ' + token);
    const generated = position(code, offset),
      expected = position(original, original.indexOf(token) - adjustment);
    const mapping = mappings.findLast((entry) => entry.line === generated.line && entry.column <= generated.column);
    assert.ok(mapping, 'Missing source map representative mapping: ' + token);
    assert.equal(map.sources[mapping.source], source, 'Incorrect source map position: ' + token);
    assert.equal(mapping.originalLine, expected.line, 'Incorrect source map original line position: ' + token);
    assert.equal(mapping.originalColumn, expected.column, 'Incorrect source map original column position: ' + token);
  }
  return code;
}

exports.checkSourceMap = function checkSourceMap(root) {
  const sources = sourceFiles(root);
  const readable = checkMap(root, 'go-random.js', sources);
  const minified = checkMap(root, 'go-random.min.js', sources);
  assert.ok(minified.length < readable.length * 0.7, 'Minified artifact must achieve meaningful compression');
  assert.match(minified, /^\/\*! go-random /);
  return { readableLength: readable.length, minifiedLength: minified.length };
};
