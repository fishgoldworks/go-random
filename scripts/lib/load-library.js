'use strict';
const fs = require('node:fs');
const path = require('node:path');

module.exports = function loadLibrary(input) {
  const entry = path.resolve(input);
  // Force directory resolution before Node considers sibling .js/.json files.
  // Use a forward slash even on Windows; Node does not treat a trailing
  // backslash as a directory hint. Package main and index fallbacks still apply.
  const directory = fs.existsSync(entry) && fs.statSync(entry).isDirectory();
  return require(directory ? entry + '/' : entry);
};
