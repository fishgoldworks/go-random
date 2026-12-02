'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { packageRoot } = require('../package-layout.js');

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return !relative || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

function physicalPath(value) {
  try {
    return fs.realpathSync(value);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    try {
      fs.lstatSync(value);
    } catch (missing) {
      if (missing.code !== 'ENOENT') throw missing;
      const parent = path.dirname(value);
      if (parent !== value) return path.join(physicalPath(parent), path.basename(value));
    }
    throw error;
  }
}

function outsidePackage(value) {
  const target = path.resolve(value);
  const physical = physicalPath(target);
  if (isWithin(packageRoot, target) || isWithin(physicalPath(packageRoot), physical)) {
    throw new Error('Release archives must stay outside build-owned package/: ' + target);
  }
  return physical;
}

module.exports = { outsidePackage };
