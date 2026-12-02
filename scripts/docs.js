'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { consumerEngines } = require('./package-layout');
const { aliases } = require('./api.js');

function render(template, metadata, api, reference = false) {
  const fields = {
    VERSION: metadata.version,
    NAME: metadata.name,
    LICENSE: metadata.license,
    NODE_RANGE: consumerEngines.node,
    TYPESCRIPT_VERSION: metadata.devDependencies.typescript,
    CALLABLE_COUNT: String(new Set(Object.values(api).filter((value) => typeof value === 'function')).size),
    CONSTANT_COUNT: String(Object.values(api).filter((value) => typeof value !== 'function').length),
    ALIAS_COUNT: String(
      Object.values(api).filter((value) => typeof value === 'function').length -
        new Set(Object.values(api).filter((value) => typeof value === 'function')).size
    ),
    TOC: '{{TOC}}'
  };
  const source = template.replace(/\r\n/g, '\n').replace(/\{\{([A-Z_]+)\}\}/g, (_, name) => {
    assert.ok(Object.hasOwn(fields, name), 'Unknown documentation field: ' + name);
    assert.equal(typeof fields[name], 'string', 'Missing documentation field: ' + name);
    return fields[name];
  });
  assert.equal(source.split('{{TOC}}').length, 2, 'Expected one navigation placeholder');

  const anchors = new Set();
  const links = [];
  let fence;
  let includeContents = false;
  let inSummary = false;
  for (const line of source.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = undefined;
      }
      continue;
    }
    if (marker) {
      fence = marker[1];
      continue;
    }
    if (line === '{{TOC}}') {
      includeContents = true;
      continue;
    }
    const heading = /^(#{1,6}) (.+)$/.exec(line);
    if (!heading) continue;
    const level = heading[1].length;
    // Optional closing hashes and surrounding spaces are not heading text.
    const title = heading[2].replace(/[ \t]+#+[ \t]*$/, '').trim();
    if (level === 2) inSummary = title === 'API summary';
    const slug = title
      .toLowerCase()
      .replace(/[`*]/g, '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
    // Reserve complete anchors, including generated suffixes: a literal
    // "Usage-1" can collide with the second heading named "Usage".
    let anchor = slug,
      suffix = 0;
    while (anchors.has(anchor)) anchor = slug + '-' + ++suffix;
    anchors.add(anchor);
    if (includeContents && (level === 2 || (reference && level === 3 && !inSummary && !title.startsWith('`')))) {
      links.push('  '.repeat(level - 2) + '- [' + title + '](#' + anchor + ')');
    }
  }
  return source.replace('{{TOC}}', () => links.join('\n'));
}

function renderDocuments(templates, metadata, api) {
  const summarySource = templates.API.replace(/\r\n/g, '\n').split('## API summary\n')[1]?.split(/\n## /)[0] || '';
  const groups = [...summarySource.matchAll(/^### (.+)\n+([^\n]+)/gm)].map(([, name, header]) => ({
    name,
    anchor: '#' + name.toLowerCase().replace(/ /g, '-'),
    header
  }));
  const groupTargets = new Set(groups.map(({ anchor }) => anchor));
  // The generator method index has its own links. Group navigation lists the shared API tables.
  const navigation = groups
    .filter(({ header }) => header === '| API | Description | Returns |' || header === '| API | Description |')
    .map(({ name, anchor }) => `[${name}](${anchor})`)
    .join(' · ');
  const reference = render(templates.API.replace('{{API_GROUP_LINKS}}', navigation), metadata, api, true);
  const summary = reference.split('## API summary\n')[1]?.split('\n## Random generation')[0]?.trim();
  assert.ok(summary && summary.includes('| API | Description | Returns |'), 'Missing API summary');
  for (const name of Object.keys(api).filter((name) => !Object.hasOwn(aliases, name)))
    assert.ok(
      summary.includes('| [\x60' + name + '(') || summary.includes('| [\x60' + name + '\x60]'),
      'Missing API summary entry: ' + name
    );
  const overview = templates.README.replace('{{API_SUMMARY}}', () =>
    summary.replace(/\]\((#[^)]+)\)/g, (link, target) =>
      groupTargets.has(target) ? link : '](docs/API.md' + target + ')'
    )
  );
  return { 'README.md': render(overview, metadata, api), 'docs/API.md': reference };
}
module.exports = render;
module.exports.renderDocuments = renderDocuments;
if (require.main === module) {
  const flags = process.argv.slice(2);
  assert.ok(
    flags.length === 0 || (flags.length === 1 && flags[0] === '--check'),
    'Usage: node scripts/docs.js [--check]'
  );
  const root = path.resolve(__dirname, '..');
  const templates = Object.fromEntries(
    ['README', 'API'].map((name) => [name, fs.readFileSync(path.join(__dirname, name + '.template.md'), 'utf8')])
  );
  const documents = renderDocuments(templates, require('../package.json'), require('../index.js'));
  for (const [name, output] of Object.entries(documents)) {
    const destination = path.join(root, name);
    if (flags.length)
      assert.ok(
        fs.existsSync(destination) && fs.readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') === output,
        name + ' is stale; run npm run docs.'
      );
    else {
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, output);
    }
  }
  console.log(
    flags.length
      ? 'Generated documentation is current.'
      : 'Generated README.md and docs/API.md with shared summary, metadata and navigation.'
  );
}
