'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { checkReadme } = require('../../scripts/check-readme.js');
const separator = '\n<!-- API reference fixture -->\n';
function readDocumentation(root) {
  return (
    fs.readFileSync(path.join(root, 'README.md'), 'utf8') +
    separator +
    fs.readFileSync(path.join(root, 'docs/API.md'), 'utf8')
  );
}
function checkDocumentation(text, options) {
  const [overview, reference] = text.split(separator);
  return checkReadme(overview, { ...options, reference });
}
module.exports = { readDocumentation, checkDocumentation };
