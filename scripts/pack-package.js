'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { inspect } = require('node:util');
const { npm } = require('./npm-command.js');
const { digest, inventory, archiveInventory } = require('./lib/package-artifact.js');
const { outsidePackage } = require('./lib/package-path.js');
const publish = require('./lib/build-output.js');
const { root, packageRoot } = require('./package-layout.js');

async function packPackage(destination = path.join(root, 'artifacts')) {
  destination = outsidePackage(destination);
  fs.mkdirSync(destination, { recursive: true });
  npm(['run', 'build'], { cwd: root, stdio: 'inherit' });
  const metadata = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  const filename = metadata.name.replace(/^@/, '').replace(/\//g, '-') + '-' + metadata.version + '.tgz';
  const archive = path.join(destination, filename);
  for (const file of [archive, archive + '.sha256']) {
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error('Candidate target is not a regular file: ' + file);
  }
  let sha256;
  await publish(destination, [filename, filename + '.sha256'], async (stage) => {
    const result = npm(
      ['pack', packageRoot, '--ignore-scripts', '--dry-run=false', '--json', '--pack-destination', stage],
      { cwd: root }
    );
    const reports = JSON.parse(result.stdout);
    assert.ok(
      Array.isArray(reports) && reports.length === 1 && reports[0].filename === filename,
      'Expected one fresh npm tarball'
    );
    const stagedArchive = path.join(stage, filename);
    assert.ok(fs.lstatSync(stagedArchive).isFile(), 'npm must write a new regular archive');
    const files = archiveInventory(stagedArchive, metadata);
    assert.deepEqual(files, inventory(packageRoot), 'Packed inventory must match the complete build');
    assert.deepEqual(
      reports[0].files.map((entry) => entry.path).sort(),
      files,
      'npm metadata must describe the written archive'
    );
    sha256 = digest(stagedArchive);
    fs.writeFileSync(stagedArchive + '.sha256', sha256 + '  ' + filename + '\n');
  });
  return { archive, sha256 };
}
module.exports = { packPackage };
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--out-dir' || !args[1])) {
    throw new Error('Usage: node scripts/pack-package.js [--out-dir directory]');
  }
  packPackage(args[1])
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(inspect(error, { depth: null, colors: false, customInspect: false }));
      process.exitCode = 1;
    });
}
