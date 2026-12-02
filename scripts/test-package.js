'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { installArtifact } = require('./lib/package-artifact.js');
const root = path.resolve(__dirname, '..');
const { parseArgs } = require('node:util');
const {
  values: options,
  positionals,
  tokens
} = parseArgs({
  allowPositionals: true,
  tokens: true,
  options: { tarball: { type: 'string' }, node: { type: 'string' } }
});
for (const name of ['tarball', 'node']) {
  if (tokens.filter((token) => token.kind === 'option' && token.name === name).length > 1)
    throw new Error('Supply --' + name + ' only once.');
}
if (options.tarball !== undefined && positionals.length)
  throw new Error('Supply one tarball using --tarball <path> or the positional alias.');
if ((options.tarball === undefined && positionals.length !== 1) || positionals.length > 1)
  throw new Error('Usage: node scripts/test-package.js --tarball <path> [--node executable] (or <tarball>)');
if (options.node !== undefined && !options.node.trim()) throw new Error('Supply a nonempty --node executable.');
const artifact = installArtifact(options.tarball === undefined ? positionals[0] : options.tarball);
const runtimes = [...new Set([process.execPath, options.node].filter(Boolean))];
function run(args, { executable = process.execPath, ...options } = {}) {
  const result = spawnSync(executable, args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Consumer check failed:\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
let failure,
  failed = false;
try {
  const names = artifact.files;
  console.log(`Testing tarball ${artifact.archive}\nSHA256 ${artifact.sha256}`);
  const allowed =
    /^(?:[A-Za-z]+\.(?:js|d\.ts)|src\/(?:utils\/)?[A-Za-z]+\.js|es\/(?:utils\/)?[A-Za-z]+\.js|es\/package\.json|dist\/go-random(?:\.min)?\.js(?:\.map)?|types\/(?:cjs|esm)\/(?:[A-Za-z]+\.d\.ts|package\.json)|package\.json|README\.md|docs\/(?:API|migration)\.md|LICENSE\.md|CHANGELOG\.md)$/;
  for (const name of names) assert.match(name, allowed, 'Unexpected published file: ' + name);
  const rootEntries = new Set([
    'index.js',
    ...require('./api.js').functions.flatMap((name) => [name + '.js', name + '.d.ts'])
  ]);
  for (const name of names.filter((name) => !name.includes('/') && /\.(?:js|d\.ts)$/.test(name)))
    assert(rootEntries.has(name), 'Undeclared root entry: ' + name);
  for (const name of [
    'index.js',
    'package.json',
    'README.md',
    'docs/API.md',
    'LICENSE.md',
    'CHANGELOG.md',
    'docs/migration.md',
    'dist/go-random.js',
    'dist/go-random.js.map',
    'dist/go-random.min.js',
    'dist/go-random.min.js.map'
  ])
    assert(names.includes(name), 'Missing published file: ' + name);
  const manifest = require('../package.json');
  function checkExport(target) {
    if (typeof target === 'string')
      assert(names.includes(target.replace(/^\.\//, '')), 'Missing export target: ' + target);
    else for (const value of Object.values(target)) checkExport(value);
  }
  for (const target of Object.values(
    JSON.parse(fs.readFileSync(path.join(artifact.installed, 'package.json'), 'utf8')).exports
  ))
    checkExport(target);
  console.log('Package inventory: ' + names.length + ' consumer files');
  assert(names.includes('es/index.js'));
  assert(names.includes('types/esm/index.d.ts'));
  assert(names.includes('types/cjs/index.d.ts'));
  assert(!names.some((name) => name.startsWith('node_modules/') || name.startsWith('test/') || name.includes('.tmp')));
  const { consumer, installed } = artifact;
  require('./lib/check-library-readme.cjs').checkPackage(installed);
  const installedMetadata = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8'));
  assert.equal(installedMetadata.version, manifest.version);
  for (const key of ['private', 'scripts', 'devDependencies'])
    assert.equal(installedMetadata[key], undefined, 'Repository-only metadata: ' + key);
  const expectedRoutes = [
    '.',
    './index.js',
    './package.json',
    './dist/go-random.js',
    './dist/go-random.js.map',
    './dist/go-random.min.js',
    './dist/go-random.min.js.map'
  ];
  for (const name of require('./api.js').functions) expectedRoutes.push('./' + name, './src/' + name + '.js');
  assert.deepEqual(Object.keys(installedMetadata.exports).sort(), expectedRoutes.sort());
  assert.equal(installedMetadata.license, manifest.license);
  for (const key of ['unpkg', 'jsdelivr', 'sideEffects', 'files'])
    assert.deepEqual(
      installedMetadata[key],
      require('./package-layout.js').consumerManifest()[key],
      'Consumer metadata: ' + key
    );
  assert.deepEqual(installedMetadata.engines, require('./package-layout.js').consumerEngines);
  assert.equal(
    fs.readFileSync(path.join(installed, 'LICENSE.md'), 'utf8').replace(/\r\n/g, '\n'),
    fs.readFileSync(path.join(root, 'LICENSE.md'), 'utf8').replace(/\r\n/g, '\n')
  );
  for (const file of ['README.md', 'docs/API.md'])
    assert.deepEqual(
      fs.readFileSync(path.join(installed, file)),
      fs.readFileSync(path.join(root, file)),
      'Packaged documentation bytes: ' + file
    );
  const licence = fs.readFileSync(path.join(installed, 'LICENSE.md'), 'utf8').replace(/\r\n/g, '\n').trim();
  for (const filename of ['go-random.js', 'go-random.min.js']) {
    assert.ok(
      fs
        .readFileSync(path.join(installed, 'dist', filename), 'utf8')
        .replace(/\r\n/g, '\n')
        .includes(licence),
      'Packed standalone bundle must preserve the full licence notice: ' + filename
    );
  }
  require('./lib/artifact-contract.js').checkSourceMap(installed);
  if (process.env.NODE8_BIN) console.log(run([path.join(root, 'scripts/test-compatibility.js'), installed]));
  else console.log('Node 8 consumer check not run; set NODE8_BIN to include the minimum-runtime checks.');
  fs.copyFileSync(path.join(root, 'test/modules/consumer.cjs'), path.join(consumer, 'exports.cjs'));
  run(['exports.cjs', JSON.stringify({ ...require('./api.js'), version: manifest.version })], { cwd: consumer });
  const checks = [];
  for (const entry of ['index.js', 'es/index.js', 'dist/go-random.js', 'dist/go-random.min.js']) {
    const output = run([path.join(root, 'scripts/test.js')], {
      env: { ...process.env, GO_RANDOM_ENTRY: path.join(installed, entry) }
    });
    const tests = Number(output.match(/# tests (\d+)/)[1]);
    checks.push({ entry, tests });
    console.log(`Packed ${entry}: ${tests} tests passed`);
  }
  const typeRoots = path.join(consumer, 'empty-types');
  fs.mkdirSync(typeRoots);
  fs.cpSync(path.join(root, 'test/types'), path.join(consumer, 'test/types'), { recursive: true });
  const fixtures = fs
    .readdirSync(path.join(consumer, 'test/types'))
    .filter((n) => /\.[cm]ts$/.test(n))
    .map((n) => path.join(consumer, 'test/types', n));
  run(
    [
      require.resolve('typescript/bin/tsc'),
      '--strict',
      '--noUncheckedIndexedAccess',
      '--exactOptionalPropertyTypes',
      '--noEmit',
      '--module',
      'NodeNext',
      '--target',
      'ES2022',
      '--lib',
      'ES2017',
      '--typeRoots',
      typeRoots,
      '--skipLibCheck',
      'false',
      ...fixtures
    ],
    { cwd: consumer }
  );
  // Execute the same default-import fixture as both CommonJS and native ESM.
  for (const extension of ['cts', 'mts']) {
    fs.copyFileSync(
      path.join(root, 'test/types/default-import.cts'),
      path.join(consumer, 'default-import.' + extension)
    );
  }
  for (const mode of ['NodeNext', 'Node16']) {
    const output = 'compiled-' + mode;
    run(
      [
        require.resolve('typescript/bin/tsc'),
        '--strict',
        '--noUncheckedIndexedAccess',
        '--exactOptionalPropertyTypes',
        '--module',
        mode,
        '--target',
        'ES2017',
        '--lib',
        'ES2017',
        '--typeRoots',
        typeRoots,
        '--skipLibCheck',
        'false',
        '--outDir',
        output,
        'default-import.cts',
        'default-import.mts',
        'test/types/subpaths.cts',
        'test/types/subpaths.mts',
        'test/types/capability-fallback.cts'
      ],
      { cwd: consumer }
    );
    for (const executable of runtimes) {
      const version = run(['--version'], { executable });
      const [major, minor] = version.trim().slice(1).split('.').map(Number);
      for (const extension of ['cjs', 'mjs']) {
        if (extension === 'mjs' && !(major >= 14 || (major === 12 && minor >= 17))) continue;
        run([path.join(output, 'default-import.' + extension)], { cwd: consumer, executable });
        run([path.join(output, 'test/types/subpaths.' + extension)], { cwd: consumer, executable });
      }
      for (const available of [true, false]) {
        run(['-e', `require('./${output}/test/types/capability-fallback.cjs').checkCapability(${available})`], {
          cwd: consumer,
          executable
        });
      }
    }
  }
  // Verify the README against what consumers actually receive, including its
  // local links, public imports and TypeScript examples.
  const readmeOutput = run(
    [
      '-e',
      `
const fs = require("node:fs");
const path = require("node:path");
const {checkReadme} = require(${JSON.stringify(path.join(root, 'scripts/check-readme.js'))});
const installed = process.argv[1];
checkReadme(fs.readFileSync(path.join(installed, "README.md"), "utf8"), {root: installed})
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => {console.error(error); process.exitCode = 1;});
`,
      installed
    ],
    { cwd: consumer }
  );
  JSON.parse(readmeOutput);
  const esm = `import assert from 'assert';import R,{randInt,createPicker} from 'go-random';import integer from 'go-random/randInt';
async function main() {
assert.equal(randInt,integer);const named=await import('go-random');assert.deepEqual(Object.keys(named).sort(),${JSON.stringify([...require('./api.js').functions, ...require('./api.js').constants, 'default'].sort())});for(const key of ${JSON.stringify([...require('./api.js').functions, ...require('./api.js').constants])})assert.equal(R[key],named[key]);for(const [alias,name] of Object.entries(${JSON.stringify(require('./api.js').aliases)})){assert.equal(R[alias],named[name]);assert.equal(Object.prototype.hasOwnProperty.call(named,alias),false);}assert.equal(R.randInt,randInt);assert.equal(integer(0,7,()=>0.5),4);assert.equal(createPicker(['a'],[1],()=>0)(),'a');
await assert.rejects(import('go-random/src/utils/getItems.js'),{code:'ERR_PACKAGE_PATH_NOT_EXPORTED'});
}
main().catch(error => {console.error(error); process.exitCode=1;});`;
  fs.writeFileSync(path.join(consumer, 'test.mjs'), esm);
  for (const executable of runtimes) {
    const version = run(['--version'], { executable });
    const [major, minor] = version.trim().slice(1).split('.').map(Number);
    if (major >= 14 || (major === 12 && minor >= 17)) {
      run(['test.mjs'], { cwd: consumer, executable });
      console.log('Installed native ESM and emitted TypeScript passed on ' + version.trim());
    }
  }
  // Exercise fresh capability states on an explicitly selected historical runtime.
  const { scenarios, runScenario } = require('../test/helpers/capabilities.js');
  for (const executable of runtimes.filter((value) => value !== process.execPath)) {
    const version = run(['--version'], { executable }).trim();
    const [major, minor] = version.slice(1).split('.').map(Number);
    const entries = ['index.js', 'dist/go-random.js', 'dist/go-random.min.js'];
    if (major >= 14 || (major === 12 && minor >= 17)) entries.push('es/index.js');
    let assertions = 0;
    for (const entry of entries)
      for (const scenario of scenarios) assertions += runScenario(path.join(installed, entry), scenario, executable);
    console.log(version + ': fresh optional-capability checks passed (' + assertions + ' assertions)');
  }
  const cjs = `const assert=require('assert');const R=require('go-random');
for(const name of ${JSON.stringify(require('./api.js').functions)}) {
  assert.strictEqual(require('go-random/src/'+name+'.js'), R[name]);
  assert.strictEqual(require('go-random/'+name), R[name]);
}
assert.strictEqual(require('go-random/index.js'),R);
assert.deepStrictEqual(R.randSample([1,2],1,()=>0),[1]);
console.log('Installed CommonJS root and public aliases passed on '+process.version);`;
  fs.writeFileSync(path.join(consumer, 'test.cjs'), cjs);
  for (const executable of runtimes) console.log(run(['test.cjs'], { cwd: consumer, executable }).trim());
  console.log(
    `Packed consumer checks, ${fixtures.length} installed-package type fixtures, executed default-import TypeScript consumers, README validation and CJS/ESM consumer resolution passed.`
  );
} catch (error) {
  failed = true;
  failure = error;
} finally {
  try {
    artifact.cleanup();
  } catch (cleanupError) {
    failure = new AggregateError(
      failed ? [failure, cleanupError] : [cleanupError],
      `Package consumer ${failed ? 'checks and ' : ''}cleanup failed at ${artifact.consumer}`
    );
    failed = true;
  }
}
if (failed) throw failure;
