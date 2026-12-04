'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const actualNpm =
  process.env.npm_execpath || path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-verifier-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'scripts/lib'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'src'));
  const temporary = path.join(directory, 'temp');
  fs.mkdirSync(temporary);
  for (const file of [
    'verify.js',
    'pack-package.js',
    'npm-command.js',
    'lib/package-artifact.js',
    'lib/package-path.js',
    'lib/build-output.js'
  ]) {
    fs.copyFileSync(path.join(root, 'scripts', file), path.join(directory, 'scripts', file));
  }
  fs.writeFileSync(
    path.join(directory, 'scripts/package-layout.js'),
    'const path=require("node:path");exports.root=path.resolve(__dirname,"..");exports.packageRoot=path.join(exports.root,"package");'
  );
  fs.writeFileSync(
    path.join(directory, 'package.json'),
    JSON.stringify({ name: 'go-random', version: '2.0.0', scripts: { build: 'node scripts/build.js' } })
  );
  fs.writeFileSync(path.join(directory, 'src/randBool.js'), 'module.exports = true;\n');
  fs.writeFileSync(
    path.join(directory, 'scripts/build.js'),
    `
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
fs.appendFileSync(path.join(root,'build-count'),'build\\n');
fs.rmSync(path.join(root,'package'),{recursive:true,force:true});fs.mkdirSync(path.join(root,'package'));
fs.writeFileSync(path.join(root,'package/package.json'),JSON.stringify({name:'go-random',version:'2.0.0',main:'index.js'}));
fs.copyFileSync(path.join(root,'src/randBool.js'),path.join(root,'package/index.js'));
`
  );
  const npm = path.join(directory, 'fake-npm.cjs');
  fs.writeFileSync(
    npm,
    `
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),args=process.argv.slice(2);
fs.appendFileSync(path.join(__dirname,'commands'),JSON.stringify(args)+'\\n');
if(args[0]==='run'&&args[1]!=='build'){ if(process.env.FAIL_CONSUMER==='1') {console.error('PRIMARY_VERIFICATION_FAILED');process.exit(73);} process.exit(0); }
if(args[0]==='run'&&args[1]==='build'&&process.env.CHANGE_CANDIDATE_DURING_BUILD){
  const file=process.env.CHANGE_CANDIDATE_DURING_BUILD,bytes=fs.readFileSync(file);
  bytes[4]^=1; // Change the gzip timestamp without changing the tar payload.
  fs.writeFileSync(file,bytes);
}
const r=cp.spawnSync(process.execPath,[${JSON.stringify(actualNpm)},...args],{stdio:'inherit'});process.exit(r.status);
`
  );
  const run = (args, extra = {}, preload) => {
    const result = spawnSync(process.execPath, [...(preload ? ['--require', preload] : []), ...args], {
      cwd: directory,
      encoding: 'utf8',
      timeout: 30000,
      env: {
        ...process.env,
        NODE_PATH: path.join(root, 'node_modules'),
        npm_execpath: npm,
        TEMP: temporary,
        TMP: temporary,
        TMPDIR: temporary,
        ...extra
      }
    });
    assert.ifError(result.error);
    return result;
  };
  const pack = () => {
    const result = run(['scripts/pack-package.js']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    fs.writeFileSync(path.join(directory, 'commands'), '');
    fs.writeFileSync(path.join(directory, 'build-count'), '');
    return path.join(directory, 'artifacts/go-random-2.0.0.tgz');
  };
  return { directory, run, pack };
}
for (const args of [
  ['--tarball'],
  ['--tarball', 'missing.tgz'],
  ['missing.tgz'],
  ['--tarball', 'one.tgz', 'two.tgz'],
  ['--tarball', 'one.tgz', '--tarball', 'two.tgz'],
  ['--tarball='],
  ['--unknown'],
  ['--all', '--tarball', 'missing.tgz']
])
  test('verifier rejects explicit invalid input before any command: ' + args.join(' '), (t) => {
    const f = fixture(t);
    const result = f.run(['scripts/verify.js', ...args]);
    assert.notEqual(result.status, 0);
    assert.equal(fs.existsSync(path.join(f.directory, 'commands')), false);
    assert.equal(fs.existsSync(path.join(f.directory, 'build-count')), false);
  });
test('invalid archive bytes fail before building', (t) => {
  const f = fixture(t),
    archive = path.join(f.directory, 'invalid.tgz');
  fs.writeFileSync(archive, 'not an archive');
  const result = f.run(['scripts/verify.js', '--tarball', archive]);
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(f.directory, 'build-count')), false);
});

test('normal verification builds and packs once and shares one archive across the full gate', (t) => {
  const f = fixture(t);
  const result = f.run(['scripts/verify.js', '--all'], { NODE8_BIN: process.execPath });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.readFileSync(path.join(f.directory, 'build-count'), 'utf8'), 'build\n');
  const commands = fs.readFileSync(path.join(f.directory, 'commands'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(commands.filter((args) => args[0] === 'pack').length, 1);
  const archive = path.join(f.directory, 'artifacts/go-random-2.0.0.tgz');
  for (const command of ['test:package', 'test:browser', 'test:browser:engines']) {
    const calls = commands.filter((args) => args[1] === command);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].at(-1), archive);
  }
});
for (const named of [false, true])
  test('retained verification compares a fresh build via ' + (named ? '--tarball' : 'positional alias'), (t) => {
    const f = fixture(t),
      archive = f.pack(),
      original = fs.readFileSync(archive),
      record = fs.readFileSync(archive + '.sha256');
    const result = f.run(['scripts/verify.js', ...(named ? ['--tarball'] : []), archive]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(fs.readFileSync(path.join(f.directory, 'build-count'), 'utf8'), 'build\n');
    assert.deepEqual(fs.readFileSync(archive), original);
    assert.deepEqual(fs.readFileSync(archive + '.sha256'), record);
    assert.match(result.stdout, /fresh build/);
    const commands = fs.readFileSync(path.join(f.directory, 'commands'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(commands.filter((args) => args[0] === 'pack').length, 0);
    assert.equal(commands.filter((args) => args[1] === 'test:release').length, 1);
  });
test('a source-only comment invalidates retained candidate provenance', (t) => {
  const f = fixture(t),
    archive = f.pack(),
    original = fs.readFileSync(archive);
  fs.appendFileSync(path.join(f.directory, 'src/randBool.js'), '// source provenance marker\n');
  const result = f.run(['scripts/verify.js', '--tarball', archive]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Candidate differs from fresh build: index.js/);
  assert.deepEqual(fs.readFileSync(archive), original);
  const commands = fs.readFileSync(path.join(f.directory, 'commands'), 'utf8');
  assert.doesNotMatch(commands, /test:docs/);
});

test('retained verification rejects an archive byte change during the rebuild before installation', (t) => {
  const f = fixture(t);
  const archive = f.pack();
  const original = fs.readFileSync(archive);
  fs.unlinkSync(archive + '.sha256');

  const result = f.run(['scripts/verify.js', '--tarball', archive], { CHANGE_CANDIDATE_DURING_BUILD: archive });

  const changed = fs.readFileSync(archive);
  assert.equal(changed[4], original[4] ^ 1);
  changed[4] ^= 1;
  assert.deepEqual(changed, original, 'Only gzip metadata should change');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Release tarball changed/);
  const commands = fs.readFileSync(path.join(f.directory, 'commands'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(commands, [['run', 'build']]);
});

test('retained archives inside package are rejected before its replacement', (t) => {
  const f = fixture(t),
    original = f.pack(),
    archive = path.join(f.directory, 'package/retained.tgz');
  fs.copyFileSync(original, archive);
  const bytes = fs.readFileSync(archive);
  const result = f.run(['scripts/verify.js', '--tarball', archive]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /outside build-owned package/);
  assert.deepEqual(fs.readFileSync(archive), bytes);
  assert.equal(fs.readFileSync(path.join(f.directory, 'build-count'), 'utf8'), '');
});
for (const primary of [false, true])
  test('verifier reports cleanup failure with primary=' + primary, (t) => {
    const f = fixture(t),
      archive = f.pack(),
      preload = path.join(f.directory, 'cleanup.cjs');
    fs.writeFileSync(
      preload,
      `
const fs=require('node:fs'),path=require('node:path'),remove=fs.rmSync;
fs.rmSync=function(file){if(path.basename(file).startsWith('go-random-consumer-')) throw Error('VERIFIER_CLEANUP_FAILED');return remove.apply(this,arguments);};
`
    );
    const result = f.run(['scripts/verify.js', '--tarball', archive], { FAIL_CONSUMER: primary ? '1' : '0' }, preload);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /VERIFIER_CLEANUP_FAILED/);
    if (primary) assert.match(result.stderr, /PRIMARY_VERIFICATION_FAILED/);
  });
test('verify CLI reports nested aggregate causes and recovery properties', (t) => {
  const f = fixture(t),
    archive = f.pack(),
    preload = path.join(f.directory, 'structured.cjs');
  fs.writeFileSync(
    preload,
    `
const fs=require('node:fs'),original=fs.readFileSync;
fs.readFileSync=function(file){
 if(String(file).includes('go-random-consumer-')&&String(file).endsWith('index.js')){
  const deepest=Object.assign(new Error('DEEPEST_VERIFY_FAILURE'),{recoveryDirectory:'VERIFY_RECOVERY_DIRECTORY'});
  const failure=new AggregateError([new AggregateError([deepest],'INNER_VERIFY_FAILURE')],'OUTER_VERIFY_FAILURE',{cause:new Error('VERIFY_CAUSE')});
  failure.committed=true;failure.tarball='VERIFY_TARBALL_PROPERTY';throw failure;
 }
 return original.apply(this,arguments);
};
`
  );
  const result = f.run(['scripts/verify.js', '--tarball', archive], {}, preload);
  assert.notEqual(result.status, 0);
  for (const marker of [
    'DEEPEST_VERIFY_FAILURE',
    'INNER_VERIFY_FAILURE',
    'VERIFY_CAUSE',
    'VERIFY_RECOVERY_DIRECTORY',
    'committed: true',
    'VERIFY_TARBALL_PROPERTY'
  ]) {
    assert(result.stderr.includes(marker), marker + '\n' + result.stderr);
  }
});
