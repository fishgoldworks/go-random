'use strict';
const assert = require('node:assert/strict');
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Source Map v3 keeps source/original/name deltas across lines; only generated
// columns reset. Decode before combining compiler output at its bundle offset.
function decodeMappings(mappings) {
  assert.equal(typeof mappings, 'string', 'Source map mappings must be a string');
  const result = [];
  let source = 0,
    originalLine = 0,
    originalColumn = 0,
    name = 0;
  for (const [line, encodedLine] of mappings.split(';').entries()) {
    let column = 0;
    if (!encodedLine) continue;
    for (const segment of encodedLine.split(',')) {
      const values = [];
      let value = 0,
        scale = 1;
      assert.ok(segment.length, 'Invalid empty source map segment');
      for (const character of segment) {
        const digit = alphabet.indexOf(character);
        assert.ok(digit >= 0, 'Invalid source map VLQ character');
        value += (digit % 32) * scale;
        assert.ok(Number.isSafeInteger(value), 'Source map VLQ overflow');
        if (digit >= 32) {
          scale *= 32;
          assert.ok(Number.isSafeInteger(scale), 'Source map VLQ overflow');
        } else {
          values.push(value % 2 ? -Math.floor(value / 2) : value / 2);
          value = 0;
          scale = 1;
        }
      }
      assert.equal(scale, 1, 'Unterminated source map VLQ');
      assert.ok([1, 4, 5].includes(values.length), 'Invalid source map mapping segment');
      assert.ok(values[0] >= 0, 'Source map generated positions must be ordered');
      column += values[0];
      const mapping = { line, column };
      if (values.length > 1) {
        source += values[1];
        originalLine += values[2];
        originalColumn += values[3];
        Object.assign(mapping, { source, originalLine, originalColumn });
        if (values.length === 5) {
          name += values[4];
          mapping.name = name;
        }
      }
      result.push(mapping);
    }
  }
  return result;
}

function encodeMappings(mappings) {
  function vlq(number) {
    let value = Math.abs(number) * 2 + (number < 0 ? 1 : 0),
      text = '';
    do {
      const digit = value % 32;
      value = Math.floor(value / 32);
      text += alphabet[digit + (value ? 32 : 0)];
    } while (value);
    return text;
  }
  const lines = [];
  let source = 0,
    originalLine = 0,
    originalColumn = 0,
    name = 0;
  let previousLine = -1,
    column = 0;
  for (const mapping of mappings) {
    while (lines.length <= mapping.line) lines.push([]);
    if (mapping.line !== previousLine) column = 0;
    const values = [mapping.column - column];
    column = mapping.column;
    previousLine = mapping.line;
    if (mapping.source !== undefined) {
      values.push(
        mapping.source - source,
        mapping.originalLine - originalLine,
        mapping.originalColumn - originalColumn
      );
      source = mapping.source;
      originalLine = mapping.originalLine;
      originalColumn = mapping.originalColumn;
      if (mapping.name !== undefined) {
        values.push(mapping.name - name);
        name = mapping.name;
      }
    }
    lines[mapping.line].push(values.map(vlq).join(''));
  }
  return lines.map((line) => line.join(',')).join(';');
}

function assemble(file, chunks) {
  const map = { version: 3, file, sources: [], sourcesContent: [], names: [], mappings: '' };
  const mappings = [];
  let code = '',
    line = 0,
    column = 0;
  for (const chunk of chunks) {
    if (chunk.map) {
      const sourceOffset = map.sources.length,
        nameOffset = map.names.length;
      map.sources.push(...chunk.map.sources);
      map.sourcesContent.push(...chunk.map.sourcesContent);
      map.names.push(...chunk.map.names);
      for (const mapping of decodeMappings(chunk.map.mappings)) {
        mappings.push({
          ...mapping,
          line: mapping.line + line,
          column: mapping.column + (mapping.line === 0 ? column : 0),
          ...(mapping.source === undefined ? {} : { source: mapping.source + sourceOffset }),
          ...(mapping.name === undefined ? {} : { name: mapping.name + nameOffset })
        });
      }
    } else if (chunk.code) mappings.push({ line, column });
    code += chunk.code;
    const lines = chunk.code.split('\n');
    if (lines.length > 1) {
      line += lines.length - 1;
      column = lines.at(-1).length;
    } else column += chunk.code.length;
  }
  map.mappings = encodeMappings(mappings);
  return { code, map };
}

module.exports = { decodeMappings, encodeMappings, assemble };
