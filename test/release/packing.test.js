'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const npmCli = process.env.npm_execpath || path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-packing-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'scripts/lib'), { recursive: true });
  for (const file of [
    'pack-package.js',
    'npm-command.js',
    'lib/package-artifact.js',
    'lib/build-output.js',
    'lib/package-path.js'
  ]) {
    if (fs.existsSync(path.join(root, 'scripts', file)))
      fs.copyFileSync(path.join(root, 'scripts', file), path.join(directory, 'scripts', file));
  }
  fs.writeFileSync(
    path.join(directory, 'scripts/package-layout.js'),
    'const path=require("node:path");exports.root=path.resolve(__dirname,"..");exports.packageRoot=path.join(exports.root,"package");'
  );
  fs.writeFileSync(
    path.join(directory, 'package.json'),
    JSON.stringify({ name: 'go-random', version: '2.0.0', private: true, scripts: { build: 'node scripts/build.js' } })
  );
  fs.writeFileSync(path.join(directory, 'marker'), 'fresh');
  fs.writeFileSync(
    path.join(directory, 'scripts/build.js'),
    `
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
fs.appendFileSync(path.join(root,'build-called'),'build\\n');
fs.rmSync(path.join(root,'package'),{recursive:true,force:true});fs.mkdirSync(path.join(root,'package'));
fs.writeFileSync(path.join(root,'package/package.json'),JSON.stringify({name:'go-random',version:'2.0.0',main:'index.js'}));
fs.writeFileSync(path.join(root,'package/index.js'),'module.exports = '+JSON.stringify(fs.readFileSync(path.join(root,'marker'),'utf8'))+';');
`
  );
  const run = (destination, extra = {}, preload) => {
    const args = [
      ...(preload ? ['--require', preload] : []),
      path.join(directory, 'scripts/pack-package.js'),
      '--out-dir',
      destination
    ];
    const result = spawnSync(process.execPath, args, {
      cwd: directory,
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, NODE_PATH: path.join(root, 'node_modules'), npm_execpath: npmCli, ...extra }
    });
    assert.ifError(result.error);
    return result;
  };
  const seed = (destination) => {
    fs.mkdirSync(destination, { recursive: true });
    const archive = path.join(destination, 'go-random-2.0.0.tgz');
    fs.writeFileSync(archive, 'previous archive');
    fs.writeFileSync(archive + '.sha256', 'previous checksum');
    return archive;
  };
  return { directory, run, seed };
}
function assertPrevious(archive) {
  assert.equal(fs.readFileSync(archive, 'utf8'), 'previous archive');
  assert.equal(fs.readFileSync(archive + '.sha256', 'utf8'), 'previous checksum');
}
function alias(target, name, t) {
  try {
    fs.symlinkSync(target, name, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') {
      t.skip('Directory alias creation requires Windows privilege');
      return false;
    }
    throw error;
  }
  return true;
}
for (const kind of ['lexical', 'physical', 'broken']) {
  test('packer rejects ' + kind + ' package output before building', (t) => {
    const f = fixture(t);
    const owned = path.join(f.directory, 'package');
    const archive = f.seed(path.join(owned, 'retained'));
    let destination = path.dirname(archive);
    if (kind !== 'lexical') {
      const link = path.join(f.directory, 'alias');
      if (!alias(kind === 'broken' ? path.join(owned, 'absent') : owned, link, t)) {
        return;
      }
      destination = path.join(link, kind === 'broken' ? 'new/descendant' : 'retained');
    }
    const result = f.run(destination);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.equal(fs.existsSync(path.join(f.directory, 'build-called')), false, 'Reject before the destructive build');
    assertPrevious(archive);
  });
}
test('packer allows an external directory alias with new descendants', (t) => {
  const f = fixture(t),
    external = path.join(f.directory, 'external'),
    link = path.join(f.directory, 'alias');
  fs.mkdirSync(external);
  if (!alias(external, link, t)) {
    return;
  }
  const result = f.run(path.join(link, 'new/deep'));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert(fs.existsSync(path.join(external, 'new/deep/go-random-2.0.0.tgz')));
});

test('inherited npm dry-run still writes and validates a fresh archive', (t) => {
  const f = fixture(t),
    destination = path.join(f.directory, 'artifacts'),
    archive = f.seed(destination);
  const result = f.run(destination, { npm_config_dry_run: 'true' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const { installArtifact } = require('../../scripts/lib/package-artifact.js');
  const consumer = installArtifact(archive);
  try {
    assert.equal(require(consumer.installed), 'fresh');
  } finally {
    consumer.cleanup();
  }
  assert.equal(fs.readFileSync(path.join(f.directory, 'build-called'), 'utf8'), 'build\n');
});

test('npm filename metadata without a newly written archive preserves the previous pair', (t) => {
  const f = fixture(t),
    destination = path.join(f.directory, 'artifacts'),
    archive = f.seed(destination);
  const fake = path.join(f.directory, 'npm-fake.js');
  fs.writeFileSync(
    fake,
    `
const cp=require('node:child_process');
if(process.argv[2]==='pack')console.log(JSON.stringify([{filename:'go-random-2.0.0.tgz',files:[{path:'index.js'}]}]));
else {const r=cp.spawnSync(process.execPath,[${JSON.stringify(npmCli)},...process.argv.slice(2)],{stdio:'inherit'});process.exit(r.status);}
`
  );
  const result = f.run(destination, { npm_execpath: fake });
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assertPrevious(archive);
});
for (const mode of ['replace', 'rollback', 'cleanup']) {
  test('packing handles ' + mode + ' failure without misreporting the candidate pair', (t) => {
    const f = fixture(t),
      destination = path.join(f.directory, 'artifacts'),
      archive = f.seed(destination);
    const preload = path.join(f.directory, 'fault.cjs');
    fs.writeFileSync(
      preload,
      `
const fs=require('node:fs'),path=require('node:path'),rename=fs.renameSync,remove=fs.rmSync;
const dest=${JSON.stringify(destination)},mode=${JSON.stringify(mode)};
let failed=false;
fs.renameSync=function(from,to){
 if(mode!=='cleanup'&&from.includes('.build-stage-')&&to===path.join(dest,'go-random-2.0.0.tgz.sha256')&&!failed){failed=true;throw Error('injected candidate replacement');}
 if(mode==='rollback'&&failed&&from.includes('.build-backup-')&&to===path.join(dest,'go-random-2.0.0.tgz'))throw Error('injected archive recovery');
 return rename.apply(this,arguments);
};
fs.rmSync=function(file){
 if(mode==='cleanup'&&path.dirname(file)===dest&&path.basename(file).startsWith('.build-stage-'))throw Error('injected pack cleanup');
 return remove.apply(this,arguments);
};
`
    );
    const result = f.run(destination, {}, preload);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    if (mode === 'replace') assertPrevious(archive);
    if (mode === 'rollback') {
      assert.match(result.stderr, /injected candidate replacement/);
      assert.match(result.stderr, /injected archive recovery/);
      assert.match(result.stderr, /backup retained/);
      const backup = fs.readdirSync(destination).find((name) => name.startsWith('.build-backup-'));
      assert(backup);
      assert.equal(fs.readFileSync(path.join(destination, backup, path.basename(archive)), 'utf8'), 'previous archive');
    }
    if (mode === 'cleanup') {
      assert.match(result.stderr, /outputs installed/);
      assert.match(result.stderr, /injected pack cleanup/);
      const { digest } = require('../../scripts/lib/package-artifact.js');
      assert.equal(fs.readFileSync(archive + '.sha256', 'utf8').split(' ')[0], digest(archive));
      assert.notEqual(fs.readFileSync(archive, 'utf8'), 'previous archive');
    }
  });
}
for (const mode of [
  'gzip-header',
  'truncated-gzip',
  'corrupt-gzip',
  'gzip-not-tar',
  'truncated-tar',
  'wrong-name',
  'wrong-version',
  'valid-tar'
]) {
  test('packer validates ' + mode + ' output before candidate replacement', (t) => {
    const f = fixture(t);
    const destination = path.join(f.directory, 'artifacts');
    const archive = f.seed(destination);
    const fake = path.join(f.directory, 'invalid-npm.cjs');
    fs.writeFileSync(
      fake,
      `
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),zlib=require('node:zlib'),{Header}=require('tar');
const args=process.argv.slice(2),mode=${JSON.stringify(mode)};
if(args[0]!=='pack'){const result=cp.spawnSync(process.execPath,[${JSON.stringify(npmCli)},...args],{stdio:'inherit'});process.exit(result.status);}
const directory=path.join(__dirname,'package'),destination=args[args.indexOf('--pack-destination')+1],names=fs.readdirSync(directory).sort();
const chunks=names.map(name=>{
 let body=fs.readFileSync(path.join(directory,name));
 if(name==='package.json'&&(mode==='wrong-name'||mode==='wrong-version')){
  const metadata=JSON.parse(body);metadata[mode==='wrong-name'?'name':'version']='unexpected';body=Buffer.from(JSON.stringify(metadata));
 }
 const header=new Header({path:'package/'+name,type:'File',mode:420,uid:0,gid:0,mtime:new Date(0),size:body.length});header.encode();
 return Buffer.concat([header.block,body,Buffer.alloc((512-body.length%512)%512)]);
});
const payload=Buffer.concat([...chunks,Buffer.alloc(1024)]);
let packed=zlib.gzipSync(payload);
if(mode==='gzip-header')packed=Buffer.from([31,139]);
if(mode==='truncated-gzip')packed=packed.subarray(0,packed.length-6);
if(mode==='corrupt-gzip'){packed=Buffer.from(packed);packed[packed.length-8]^=255;}
if(mode==='gzip-not-tar')packed=zlib.gzipSync(Buffer.from('This is not a tar archive.'));
if(mode==='truncated-tar')packed=zlib.gzipSync(payload.subarray(0,payload.length-1024));
const filename='go-random-2.0.0.tgz';fs.writeFileSync(path.join(destination,filename),packed);
console.log(JSON.stringify([{filename,files:names.map(path=>({path}))}]));
`
    );
    const result = f.run(destination, { npm_execpath: fake });
    if (mode === 'valid-tar') {
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const { installArtifact } = require('../../scripts/lib/package-artifact.js');
      const consumer = installArtifact(archive);
      try {
        assert.equal(require(consumer.installed), 'fresh');
      } finally {
        consumer.cleanup();
      }
      return;
    }
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    const reasons = {
      'wrong-name': /Packed package name differs/,
      'wrong-version': /Packed package version differs/,
      'truncated-tar': /Missing tar end blocks/,
      'gzip-not-tar': /Incomplete tar blocks/
    };
    assert.match(result.stderr, reasons[mode] || /Invalid gzip archive/);
    assertPrevious(archive);
  });
}
test('pack CLI reports nested aggregate causes and recovery properties', (t) => {
  const f = fixture(t),
    destination = path.join(f.directory, 'artifacts');
  const archive = f.seed(destination),
    preload = path.join(f.directory, 'structured.cjs');
  fs.writeFileSync(
    preload,
    `
const fs=require('node:fs'),original=fs.lstatSync;
fs.lstatSync=function(file){
 if(String(file).includes('.build-stage-')&&String(file).endsWith('.tgz')){
  const deepest=Object.assign(new Error('DEEPEST_PACK_FAILURE'),{recoveryDirectory:'PACK_RECOVERY_DIRECTORY'});
  const failure=new AggregateError([new AggregateError([deepest],'INNER_PACK_FAILURE')],'OUTER_PACK_FAILURE',{cause:new Error('PACK_CAUSE')});
  failure.committed=true;failure.tarball='PACK_TARBALL_PROPERTY';throw failure;
 }
 return original.apply(this,arguments);
};
`
  );
  const result = f.run(destination, {}, preload);
  assert.notEqual(result.status, 0);
  for (const marker of [
    'DEEPEST_PACK_FAILURE',
    'INNER_PACK_FAILURE',
    'PACK_CAUSE',
    'PACK_RECOVERY_DIRECTORY',
    'committed: true',
    'PACK_TARBALL_PROPERTY'
  ]) {
    assert(result.stderr.includes(marker), marker + '\n' + result.stderr);
  }
  assertPrevious(archive);
});
