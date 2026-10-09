'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { npm } = require('./npm-command.js');
const { digest } = require('./lib/package-artifact.js');
const root = path.resolve(__dirname, '..');

function packPackage(destination = path.join(root, 'artifacts')) {
  destination = path.resolve(destination);
  fs.mkdirSync(destination, { recursive: true });
  npm(['run', 'build'], { cwd: root, stdio: 'inherit' });
  // Only the complete generated consumer directory is a packing target.
  const result = npm(
    [
      'pack',
      require('./package-layout.js').packageRoot,
      '--ignore-scripts',
      '--json',
      '--pack-destination',
      destination
    ],
    { cwd: root }
  );
  const metadata = JSON.parse(result.stdout);
  if (metadata.length !== 1 || !metadata[0].filename) throw new Error('Expected one npm tarball');
  const archive = path.join(destination, metadata[0].filename),
    sha256 = digest(archive);
  fs.writeFileSync(archive + '.sha256', sha256 + '  ' + path.basename(archive) + '\n');
  return { archive, sha256 };
}
module.exports = { packPackage };
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--out-dir' || !args[1])) {
    throw new Error('Usage: node scripts/pack-package.js [--out-dir directory]');
  }
  console.log(JSON.stringify(packPackage(args[1]), null, 2));
}
