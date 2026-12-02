'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-build-validation-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const name of [
    'src',
    'index.js',
    'types/api.d.ts',
    'package.json',
    'LICENSE.md',
    'README.md',
    'docs/API.md',
    'docs/migration.md',
    'CHANGELOG.md',
    'scripts/build.js',
    'scripts/docs.js',
    'scripts/README.template.md',
    'scripts/API.template.md',
    'scripts/api.js',
    'scripts/package-layout.js',
    'scripts/lib/build-output.js',
    'scripts/lib/source-map.js'
  ]) {
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    fs.cpSync(path.join(root, name), path.join(directory, name), { recursive: true });
  }
  // Isolate generator/staging validation from Terser. This disposable test double
  // preserves the raw bundle; it is NOT compression or release-build evidence.
  // test/build.test.js and minify.test.js still exercise real Terser.
  fs.writeFileSync(
    path.join(directory, 'scripts/minify.js'),
    `
'use strict';
exports.minify = function(source, filename) {
  return {readable: source, code: source, map: {
    version: 3, file: filename, names: [], sources: [filename],
    sourcesContent: [source], mappings: ''
  }};
};\n`
  );
  fs.mkdirSync(path.join(directory, 'package'));
  fs.writeFileSync(path.join(directory, 'package/previous.txt'), 'known previous package');
  const environment = {
    ...process.env,
    NODE_PATH: path.dirname(path.dirname(require.resolve('typescript/package.json')))
  };
  for (const key of ['NODE_TEST_CONTEXT', 'NODE_V8_COVERAGE', 'GO_RANDOM_ENTRY', 'GO_RANDOM_PACKAGE_ROOT'])
    delete environment[key];
  return {
    directory,
    append(name, text) {
      fs.appendFileSync(path.join(directory, name), text);
    },
    run() {
      const result = spawnSync(process.execPath, ['scripts/build.js'], {
        cwd: directory,
        env: environment,
        encoding: 'utf8',
        timeout: 15000,
        maxBuffer: 2 * 1024 * 1024
      });
      if (result.error) throw result.error;
      return result;
    },
    assertPreserved() {
      assert.equal(fs.readFileSync(path.join(directory, 'package/previous.txt'), 'utf8'), 'known previous package');
      assert.deepEqual(fs.readdirSync(path.join(directory, 'package')), ['previous.txt']);
      assert(!fs.readdirSync(directory).some((name) => name.startsWith('.build-')));
    }
  };
}

test('complete build regenerates README and API from changed canonical templates', (t) => {
  const build = fixture(t);
  for (const name of ['README', 'API'])
    build.append('scripts/' + name + '.template.md', '\nUpdated template content.\n');
  const result = build.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const file of ['README.md', 'docs/API.md']) {
    const generated = fs.readFileSync(path.join(build.directory, file), 'utf8');
    assert(generated.includes('Updated template content.'), file + ' must be regenerated');
    assert.equal(fs.readFileSync(path.join(build.directory, 'package', file), 'utf8'), generated);
  }
});

test('failed documentation generation preserves the previous package', (t) => {
  const build = fixture(t);
  build.append('scripts/README.template.md', '\n{{UNKNOWN_FIELD}}\n');
  const result = build.run();
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Unknown documentation field/);
  build.assertPreserved();
});

test('build CLI rejects a falsy source-initialization failure and preserves the previous package', (t) => {
  const build = fixture(t);
  build.append('src/randBool.js', '\nthrow null;\n');
  const result = build.run();
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /null/);
  build.assertPreserved();
});

test('build rejects malformed authored declarations before replacing the previous package', (t) => {
  const build = fixture(t);
  build.append('types/api.d.ts', '\nexport type Broken = ;\n');
  const result = build.run();
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Invalid TypeScript declarations: types\/api\.d\.ts/);
  build.assertPreserved();
});

test('valid authored declarations generate both module formats without changing inputs', (t) => {
  const build = fixture(t);
  build.append('types/api.d.ts', '\n/** Test-only valid declaration. */\nexport type Check<T> = T | undefined;\n');
  const authored = fs.readFileSync(path.join(build.directory, 'types/api.d.ts'), 'utf8');
  const result = build.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.readFileSync(path.join(build.directory, 'types/api.d.ts'), 'utf8'), authored);
  assert.equal(fs.existsSync(path.join(build.directory, 'package/previous.txt')), false);
  for (const format of ['cjs', 'esm']) {
    const file = path.join(build.directory, 'package/types', format, 'index.d.ts');
    const text = fs.readFileSync(file, 'utf8');
    assert(text.startsWith(authored), 'Authored types must be retained in ' + format);
    assert.equal(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true).parseDiagnostics.length, 0);
  }
  assert(!fs.readdirSync(build.directory).some((name) => name.startsWith('.build-')));
});

test('build rejects malformed JavaScript before replacing the previous package', (t) => {
  const build = fixture(t);
  build.append('src/randBool.js', '\nconst = invalid;\n');
  const result = build.run();
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Invalid JavaScript:/);
  build.assertPreserved();
});

test('build rejects unsupported CommonJS dependencies without changing the previous package', (t) => {
  const build = fixture(t);
  build.append('src/randBool.js', '\nfunction unsupported(name) { return require(name); }\n');
  const result = build.run();
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Dynamic require unsupported:/);
  build.assertPreserved();
});

for (const directory of ['temp', '.tmp', 'utils/temp', 'utils/.tmp']) {
  test('build rejects imported experiments in ' + directory + ' and preserves previous output', (t) => {
    const build = fixture(t);
    const experiment = path.join(build.directory, 'src', directory, 'probe.js');
    fs.mkdirSync(path.dirname(experiment), { recursive: true });
    fs.writeFileSync(experiment, 'module.exports = 7;\n');
    build.append('src/randBool.js', '\nrequire("./' + directory + '/probe.js");\n');
    const result = build.run();
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, /Temporary directory is not a build input/);
    assert.equal(fs.readFileSync(experiment, 'utf8'), 'module.exports = 7;\n');
    build.assertPreserved();
  });
}

test('build omits unused experiments without deleting them', (t) => {
  const build = fixture(t);
  for (const directory of ['temp', '.tmp', 'utils/temp', 'utils/.tmp']) {
    const experiment = path.join(build.directory, 'src', directory, 'probe.js');
    fs.mkdirSync(path.dirname(experiment), { recursive: true });
    fs.writeFileSync(experiment, 'unfinished experiment syntax!');
  }
  const result = build.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const directory of ['temp', '.tmp', 'utils/temp', 'utils/.tmp']) {
    assert.equal(fs.existsSync(path.join(build.directory, 'package/src', directory)), false);
    assert.equal(
      fs.readFileSync(path.join(build.directory, 'src', directory, 'probe.js'), 'utf8'),
      'unfinished experiment syntax!'
    );
  }
});
