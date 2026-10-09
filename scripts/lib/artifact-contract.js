'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const normalizeLineEndings = (text) => text.replace(/\r\n?/g, '\n');

exports.checkSourceMap = function checkSourceMap(root) {
  const readable = fs.readFileSync(path.join(root, 'dist/go-random.js'), 'utf8');
  const minified = fs.readFileSync(path.join(root, 'dist/go-random.min.js'), 'utf8');
  const map = JSON.parse(fs.readFileSync(path.join(root, 'dist/go-random.min.js.map'), 'utf8'));
  assert.equal(map.version, 3);
  assert.ok(typeof map.mappings === 'string' && map.mappings.length > 0, 'Source map must contain mappings');
  assert.equal(map.file, 'go-random.min.js');
  assert.deepEqual(map.sources, ['go-random.js']);
  assert.ok(
    Array.isArray(map.sourcesContent) && map.sourcesContent.length === 1,
    'Source map must embed the readable bundle'
  );
  assert.equal(typeof map.sourcesContent[0], 'string');
  assert.equal(
    normalizeLineEndings(map.sourcesContent[0]),
    normalizeLineEndings(readable),
    'Source map sourcesContent must match packaged dist/go-random.js after line-ending normalization'
  );
  assert.match(minified, /sourceMappingURL=go-random\.min\.js\.map/);
  assert.ok(minified.length < readable.length * 0.7, 'Minified artifact must achieve meaningful compression');
  assert.match(minified, /^\/\*! go-random /);
  return { readableLength: readable.length, minifiedLength: minified.length };
};
