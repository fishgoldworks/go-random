'use strict';

const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { library: R, assert } = require('./helpers/helpers.js');

test('package: the documented functions and constants are exported', () => {
  const functions = [
    'randBool',
    'randInt',
    'randFloat',
    'randStr',
    'randDate',
    'randIndex',
    'randPick',
    'createPicker',
    'randShuffle',
    'randShuffleInPlace',
    'randSample',
    'randChance',
    'createRandom'
  ];
  const aliases = [
    'int',
    'float',
    'bool',
    'string',
    'date',
    'index',
    'pick',
    'chance',
    'shuffle',
    'shuffleInPlace',
    'sample'
  ];
  assert.deepEqual(
    Object.keys(R).sort(),
    [...functions, ...aliases, 'DEFAULT_STRING_LENGTH', 'DEFAULT_STRING_CHARS', 'MAX_STRING_LENGTH'].sort()
  );
  for (const name of functions) assert.equal(typeof R[name], 'function');
});

test('package: main resolves and no nonexistent ESM entry is advertised', () => {
  const root = path.join(__dirname, '..');
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert(fs.existsSync(path.join(root, metadata.main)));
  if (metadata.module) assert(fs.existsSync(path.join(root, metadata.module)));
  assert.equal(require('../scripts/package-layout.js').consumerEngines.node, '>=8');
});

test('package: manifest and lockfile agree on package identity and direct dependencies', () => {
  const root = path.join(__dirname, '..');
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  assert.equal(lock.name, metadata.name);
  assert.equal(lock.version, metadata.version);
  assert.equal(metadata.license, 'MIT');
  assert.equal(lock.packages[''].license, metadata.license);
  assert.deepEqual(lock.packages[''].devDependencies, metadata.devDependencies);
  for (const [name, version] of Object.entries(metadata.devDependencies)) {
    assert.equal(lock.packages[`node_modules/${name}`].version, version);
  }
});
