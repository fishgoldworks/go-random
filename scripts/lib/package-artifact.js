'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { createHash } = require('node:crypto');
const { npm } = require('../npm-command.js');
const tar = require('tar');
const assert = require('node:assert/strict');

function requireArchive(file) {
  if (!file || file.startsWith('--')) throw new Error('Supply a tarball path produced by npm run pack:package.');
  const archive = path.resolve(file);
  if (!fs.existsSync(archive) || !fs.statSync(archive).isFile()) throw new Error('Tarball not found: ' + archive);
  const record = archive + '.sha256';
  if (fs.existsSync(record)) {
    const expected = fs.readFileSync(record, 'utf8').trim().split(/\s+/)[0];
    if (!/^[a-f0-9]{64}$/i.test(expected) || digest(archive) !== expected.toLowerCase()) {
      throw new Error('Tarball SHA256 does not match its record: ' + archive);
    }
  }
  return archive;
}
function digest(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function inventory(directory, prefix = '') {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const name = prefix + entry.name;
      if (entry.isSymbolicLink()) throw new Error('Unexpected package symlink: ' + name);
      return entry.isDirectory() ? inventory(path.join(directory, entry.name), name + '/') : [name];
    })
    .sort();
}
function archiveInventory(archive) {
  const files = [],
    directories = [],
    seen = new Set();
  // Read the archive itself: npm omits links and some other entry types on install.
  const parser = tar.list({
    sync: true,
    strict: true,
    onReadEntry(entry) {
      if (!['File', 'OldFile', 'Directory'].includes(entry.type)) {
        throw new Error('Unexpected tar entry: ' + entry.path + ' (' + entry.type + ')');
      }
      const name = entry.path.replace(/\/$/, '');
      if (name === 'package' && entry.type === 'Directory') return;
      if (
        !name.startsWith('package/') ||
        name.includes('\\') ||
        name.split('/').some((part) => !part || part === '.' || part === '..')
      ) {
        throw new Error('Invalid tar path: ' + entry.path);
      }
      const relative = name.slice('package/'.length),
        key = relative.toLowerCase();
      if (seen.has(key)) throw new Error('Duplicate tar entry: ' + entry.path);
      seen.add(key);
      (entry.type === 'Directory' ? directories : files).push(relative);
    }
  });
  parser.on('ignoredEntry', (entry) => {
    throw new Error('Unexpected tar entry: ' + entry.path + ' (' + entry.type + ')');
  });
  parser.end(fs.readFileSync(archive));
  for (const directory of directories) {
    if (!files.some((file) => file.startsWith(directory + '/'))) throw new Error('Empty tar directory: ' + directory);
  }
  assert.ok(files.includes('package.json'), 'Tarball must contain package/package.json');
  return files.sort();
}
function installArtifact(file) {
  const archive = requireArchive(file),
    sha256 = digest(archive);
  const files = archiveInventory(archive);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-consumer-'));
  const cleanup = () => fs.rmSync(temp, { recursive: true, force: true });
  try {
    fs.writeFileSync(
      path.join(temp, 'package.json'),
      JSON.stringify({ name: 'go-random-consumer-fixture', version: '1.0.0', private: true, type: 'module' })
    );
    npm(['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', archive], { cwd: temp });
    if (digest(archive) !== sha256) throw new Error('Tarball changed during installation: ' + archive);
    const installed = path.join(temp, 'node_modules/go-random');
    assert.deepEqual(inventory(installed), files, 'Installed inventory must match the raw tarball');
    return { archive, sha256, consumer: temp, installed, files, cleanup };
  } catch (error) {
    try {
      cleanup();
    } catch (cleanupError) {
      // eslint-disable-next-line preserve-caught-error -- AggregateError.errors retains the original and recovery failures.
      throw new AggregateError([error, cleanupError], 'Package installation and cleanup failed');
    }
    throw error;
  }
}
module.exports = { requireArchive, digest, installArtifact };
