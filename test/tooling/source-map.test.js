'use strict';
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');
const { checkSourceMap } = require('../../scripts/lib/artifact-contract.js');
const { decodeMappings, encodeMappings } = require('../../scripts/lib/source-map.js');
const root = path.resolve(__dirname, '../..');
let fixture;
let built;

before(() => {
  fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-source-map-'));
  for (const name of [
    'src',
    'types',
    'test',
    'scripts',
    'index.js',
    'LICENSE.md',
    'package.json',
    'package-lock.json',
    'README.md',
    'docs',
    'CHANGELOG.md'
  ])
    fs.cpSync(path.join(root, name), path.join(fixture, name), { recursive: true });
  const environment = { ...process.env, NODE_PATH: path.join(root, 'node_modules') };
  for (const key of ['NODE_TEST_CONTEXT', 'NODE_V8_COVERAGE', 'GO_RANDOM_ENTRY', 'GO_RANDOM_PACKAGE_ROOT'])
    delete environment[key];
  const result = spawnSync(process.execPath, ['scripts/build.js'], {
    cwd: fixture,
    env: environment,
    encoding: 'utf8',
    timeout: 60000
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  built = path.join(fixture, 'package');
});
after(() => {
  if (fixture) fs.rmSync(fixture, { recursive: true, force: true });
});

function position(text, offset) {
  const lines = text.slice(0, offset).split('\n');
  return { line: lines.length - 1, column: lines.at(-1).length };
}

for (const filename of ['go-random.js', 'go-random.min.js']) {
  test(filename + ' references its map and maps representative tokens to authored files', () => {
    const code = fs.readFileSync(path.join(built, 'dist', filename), 'utf8');
    assert.match(code, new RegExp('//# sourceMappingURL=' + filename.replaceAll('.', '\\.') + '\\.map\\s*$'));
    const map = JSON.parse(fs.readFileSync(path.join(built, 'dist', filename + '.map'), 'utf8'));
    assert.equal(map.file, filename);
    // Decode independently with the pinned compiler, rather than the assembly helper.
    const mappings = [...ts.decodeMappings(map.mappings)];
    for (const [source, token] of [
      ['../index.js', 'randBool'],
      ['../src/randStr.js', 'Expected every alphabet entry to be a string'],
      ['../src/utils/randomUnit.js', 'Expected random() to return a number'],
      ['../src/utils/getItems.js', 'Named weights cannot describe an iterable collection']
    ]) {
      const original = fs.readFileSync(path.resolve(built, 'dist', source), 'utf8').replace(/\r\n?/g, '\n');
      const generatedOffset = code.indexOf(token) - (source === '../index.js' ? 0 : 1);
      assert.ok(generatedOffset >= 0, 'Generated token missing: ' + token);
      const generated = position(code, generatedOffset);
      const expected = position(original, original.indexOf(token) - (source === '../index.js' ? 0 : 1));
      const mapping = mappings.findLast(
        (entry) => entry.generatedLine === generated.line && entry.generatedCharacter <= generated.column
      );
      assert.ok(mapping, 'Missing mapping for ' + token);
      assert.equal(map.sources[mapping.sourceIndex], source, token);
      assert.equal(mapping.sourceLine, expected.line, token);
      assert.equal(mapping.sourceCharacter, expected.column, token);
    }
    for (const source of map.sources) {
      assert.match(source, /^\.\.\/(?:index\.js|src\/(?:utils\/)?[A-Za-z]+\.js)$/);
      assert.equal(
        map.sourcesContent[map.sources.indexOf(source)].replace(/\r\n?/g, '\n'),
        fs.readFileSync(path.resolve(built, 'dist', source), 'utf8').replace(/\r\n?/g, '\n')
      );
    }
    checkSourceMap(built);
  });
}

const corruptions = [
  [
    'embedded content',
    (map) => {
      map.sourcesContent[0] += '\n// Corrupted source';
    },
    /sourcesContent must match packaged/
  ],
  [
    'missing source',
    (map) => {
      map.sources[0] = '../src/missing.js';
    },
    /source|ENOENT/i
  ],
  [
    'source escaping the package',
    (map) => {
      map.sources[0] = '../../index.js';
    },
    /source.*path/i
  ],
  [
    'generated bundle source',
    (map) => {
      map.sources[0] = 'go-random.js';
    },
    /authored|source.*path/i
  ],
  [
    'wrong output filename',
    (map) => {
      map.file = 'another.js';
    },
    /file|another/
  ],
  [
    'empty mappings',
    (map) => {
      map.mappings = '';
    },
    /mapping/i
  ],
  [
    'invalid VLQ',
    (map) => {
      map.mappings = '!';
    },
    /mapping|VLQ/i
  ],
  [
    'out-of-range original position',
    (map) => {
      map.mappings = 'AAggggE';
    },
    /mapping|position/i
  ],
  [
    'valid-looking incorrect positions',
    (map) => {
      const mappings = decodeMappings(map.mappings);
      const source = map.sources.indexOf('../index.js');
      let changed = 0;
      for (const mapping of mappings) {
        if (mapping.source === source && mapping.originalLine === 0 && mapping.originalColumn === 8) {
          mapping.originalColumn++;
          changed++;
        }
      }
      assert.ok(changed > 0, 'The corruption must move an actual randBool mapping');
      map.mappings = encodeMappings(mappings);
    },
    /mapping|position/i
  ]
];

for (const filename of ['go-random.js', 'go-random.min.js']) {
  for (const [label, corrupt, expected] of corruptions) {
    test(filename + ' verification rejects ' + label, (t) => {
      const directory = fs.mkdtempSync(path.join(fixture, 'corrupt-'));
      t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
      fs.cpSync(built, directory, { recursive: true });
      const mapFile = path.join(directory, 'dist', filename + '.map');
      const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
      corrupt(map);
      fs.writeFileSync(mapFile, JSON.stringify(map));
      assert.throws(() => checkSourceMap(directory), expected);
    });
  }
  test(filename + ' verification rejects a broken map reference', (t) => {
    const directory = fs.mkdtempSync(path.join(fixture, 'reference-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.cpSync(built, directory, { recursive: true });
    const file = path.join(directory, 'dist', filename);
    fs.writeFileSync(
      file,
      fs.readFileSync(file, 'utf8').replace('sourceMappingURL=' + filename + '.map', 'sourceMappingURL=missing.map')
    );
    assert.throws(() => checkSourceMap(directory), /sourceMappingURL|reference/i);
  });
}

test('artifact verification accepts equivalent authored source-map line endings', (t) => {
  const directory = fs.mkdtempSync(path.join(fixture, 'line-endings-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.cpSync(built, directory, { recursive: true });
  for (const filename of ['go-random.js', 'go-random.min.js']) {
    const file = path.join(directory, 'dist', filename + '.map');
    const map = JSON.parse(fs.readFileSync(file, 'utf8'));
    map.sourcesContent = map.sourcesContent.map((text) => text.replace(/\r\n|\r|\n/g, '\r\n'));
    fs.writeFileSync(file, JSON.stringify(map));
  }
  checkSourceMap(directory);
});

for (const filename of ['go-random.js', 'go-random.min.js']) {
  test('artifact CLI rejects corrupted authored content in ' + filename + '.map', (t) => {
    const directory = fs.mkdtempSync(path.join(fixture, 'cli-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.cpSync(built, directory, { recursive: true });
    const mapFile = path.join(directory, 'dist', filename + '.map');
    const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    map.sourcesContent[0] += '\n// Corrupted embedded source';
    fs.writeFileSync(mapFile, JSON.stringify(map));
    const environment = {
      ...process.env,
      GO_RANDOM_PACKAGE_ROOT: directory,
      NODE_PATH: path.join(root, 'node_modules')
    };
    for (const key of ['NODE_TEST_CONTEXT', 'NODE_V8_COVERAGE', 'GO_RANDOM_ENTRY']) delete environment[key];
    const result = spawnSync(process.execPath, [path.join(fixture, 'scripts/test-artifacts.js')], {
      cwd: fixture,
      env: environment,
      encoding: 'utf8',
      timeout: 30000,
      maxBuffer: 16 * 1024 * 1024
    });
    if (result.error) throw result.error;
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /sourcesContent must match packaged/);
  });
}
