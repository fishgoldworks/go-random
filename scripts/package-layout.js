'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..');
const packageRoot = path.join(root, 'package');
// Verification may select an installed, immutable candidate. The build always
// owns packageRoot and must never write into this consumer location.
function consumerRoot() {
  const directory = path.resolve(process.env.GO_RANDOM_PACKAGE_ROOT || packageRoot);
  if (!fs.statSync(path.join(directory, 'package.json'), { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Missing built consumer package; run npm run build first: ' + directory);
  }
  return directory;
}
function consumerManifest() {
  const metadata = require('../package.json');
  const result = {};
  for (const key of [
    'name',
    'description',
    'author',
    'email',
    'version',
    'license',
    'keywords',
    'homepage',
    'repository',
    'engines'
  ]) {
    if (metadata[key] !== undefined) result[key] = metadata[key];
  }
  Object.assign(result, {
    main: 'index.js',
    type: 'commonjs',
    module: 'es/index.js',
    types: 'types/cjs/index.d.ts',
    sideEffects: false,
    files: [
      'index.js',
      'src/**/*.js',
      'es/**/*.js',
      'es/package.json',
      'dist/go-random.js',
      'dist/go-random.min.js',
      'dist/go-random.min.js.map',
      'types/cjs/',
      'types/esm/',
      'README.md',
      'docs/API.md',
      'LICENSE.md',
      'CHANGELOG.md',
      'MIGRATION.md'
    ]
  });
  function entry(name, commonjs) {
    // Keep modern ESM/types routing and a literal CommonJS fallback for early export maps.
    return [
      {
        import: { types: './types/esm/' + name + '.d.ts', default: './es/' + name + '.js' },
        require: { types: './types/cjs/' + name + '.d.ts', default: commonjs }
      },
      commonjs
    ];
  }
  const exports = { '.': entry('index', './index.js') };
  for (const name of require('./api.js').functions) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || name === 'index' || exports['./' + name])
      throw new Error('Invalid public entry: ' + name);
    exports['./' + name] = entry(name, './src/' + name + '.js');
    exports['./src/' + name + '.js'] = entry(name, './src/' + name + '.js');
  }
  for (const file of ['go-random.js', 'go-random.min.js', 'go-random.min.js.map'])
    exports['./dist/' + file] = './dist/' + file;
  exports['./index.js'] = entry('index', './index.js');
  exports['./package.json'] = './package.json';
  result.exports = exports;
  // Sort only manifest fields; nested export conditions and fallback arrays retain precedence.
  const fields = [
    'name',
    'version',
    'private',
    'description',
    'license',
    'author',
    'contributors',
    'email',
    'keywords',
    'homepage',
    'repository',
    'bugs',
    'funding',
    'type',
    'engines',
    'devEngines',
    'packageManager',
    'main',
    'module',
    'browser',
    'types',
    'typesVersions',
    'exports',
    'imports',
    'bin',
    'unpkg',
    'jsdelivr',
    'files',
    'sideEffects',
    'publishConfig',
    'scripts',
    'dependencies',
    'optionalDependencies',
    'peerDependencies',
    'peerDependenciesMeta',
    'devDependencies',
    'overrides',
    'resolutions'
  ];
  return Object.fromEntries(
    fields.filter((field) => Object.hasOwn(result, field)).map((field) => [field, result[field]])
  );
}
module.exports = { root, packageRoot, consumerRoot, consumerManifest };
