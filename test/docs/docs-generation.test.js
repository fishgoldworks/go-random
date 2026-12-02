'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

test('shared README conventions apply to the template and generated README', () => {
  const check = require('../../scripts/lib/check-library-readme.cjs');
  check.checkRepository(path.resolve(__dirname, '../..'));
  for (const file of ['scripts/README.template.md', 'README.md']) {
    const markdown = fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
    check(markdown, file);
    assert.throws(
      () => check(markdown.replace('Licensed under the [MIT licence](LICENSE.md).', '[MIT](LICENSE.md).'), file),
      /Licence sentence/
    );
    if (file === 'README.md') {
      assert.throws(
        () => check(markdown.replace('- **Licence:** [MIT]', '- **Licence:** [{{LICENSE}}]'), file),
        /project information/
      );
    }
    const tasks =
      markdown.match(/^## Common tasks\r?\n[\s\S]*?(?=^## )/m)?.[0] ||
      '## Common tasks\n\nSee the [API summary](#api-summary) for available operations.\n\n';
    const withoutTasks = markdown.replace(tasks, '').replace(/^- \[Common tasks\]\(#common-tasks\)\r?\n/m, '');
    const taskNavigation = withoutTasks.replace(
      '- [Usage](#usage)',
      '- [Usage](#usage)\n- [Common tasks](#common-tasks)'
    );
    check(taskNavigation.replace('## API summary', tasks + '## API summary'), file);
    assert.throws(
      () => check(taskNavigation.replace('## Behaviour', tasks + '## Behaviour'), file),
      /out-of-order section heading Common tasks/
    );
    assert.throws(
      () => check(markdown.replace('## Behaviour', '## Behaviour\n\n```javascript\nrandInt(3);\n```'), file),
      /Behaviour must link to executable examples/
    );
  }
});

test('docs regenerates metadata and headings; checking stale output never writes', () => {
  const owner = path.join(__dirname, '../../scripts/docs.js');
  assert.ok(fs.existsSync(owner), 'A real documentation generator is required');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'library-docs-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.copyFileSync(owner, path.join(root, 'scripts/docs.js'));
    fs.copyFileSync(
      path.join(__dirname, '../../scripts/package-layout.js'),
      path.join(root, 'scripts/package-layout.js')
    );
    fs.copyFileSync(path.join(__dirname, '../../scripts/api.js'), path.join(root, 'scripts/api.js'));
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({
        name: 'fixture',
        version: '3.2.1',
        license: 'MIT',
        devDependencies: { typescript: '5.8.3' }
      })
    );
    fs.writeFileSync(path.join(root, 'index.js'), 'module.exports = {alpha() {}, BETA: 2};\n');
    fs.writeFileSync(
      path.join(root, 'scripts/README.template.md'),
      '# Fixture\n\nVersion {{VERSION}}, {{CALLABLE_COUNT}} functions, {{CONSTANT_COUNT}} constants.\n\n{{TOC}}\n\n## Usage\n\n```js\n// ## Hidden\n```\n\n## Usage\n'
    );
    fs.writeFileSync(
      path.join(root, 'scripts/API.template.md'),
      '# API\n\n## Contents\n\n{{TOC}}\n\n## API summary\n\n| API | Description | Returns |\n| --- | --- | --- |\n| [\x60alpha()\x60](#alpha) | Example. | boolean |\n| [\x60BETA\x60](#beta) | Constant. | number |\n\n## Random generation\n\n### `alpha`\n\n### `BETA`\n'
    );
    const run = (...args) =>
      spawnSync(process.execPath, [path.join(root, 'scripts/docs.js'), ...args], { encoding: 'utf8' });
    let result = run();
    assert.equal(result.status, 0, result.stderr);
    const generated = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    assert.match(generated, /Version 3\.2\.1, 1 functions, 1 constants\./);
    assert.match(generated, /\[Usage\]\(#usage\)/);
    assert.match(generated, /\[Usage\]\(#usage-1\)/);
    assert.doesNotMatch(generated, /\[Hidden\]/);
    result = run('--check');
    assert.equal(result.status, 0, result.stderr);
    for (const file of ['README.md', 'docs/API.md']) {
      fs.writeFileSync(path.join(root, file), 'stale\n');
      result = run('--check');
      assert.notEqual(result.status, 0);
      assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), 'stale\n');
      result = run();
      assert.equal(result.status, 0, result.stderr);
    }
    result = run('--unknown');
    assert.notEqual(result.status, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('README navigation includes every main section and duplicate-aware anchors', () => {
  const render = require('../../scripts/docs.js');
  const template = [
    '# Fixture',
    '## Contents',
    '{{TOC}}',
    '## Installation',
    '### Runtime support',
    '## Usage',
    '### Examples',
    '## API summary',
    '#### choose(value)',
    '##### Examples',
    '\x60\x60\x60js',
    '## Hidden',
    '\x60\x60\x60',
    '## Usage',
    '## Development',
    '## Further reading',
    '## Licence',
    '### Notices'
  ].join('\n');
  const result = render(
    template,
    { version: '2.0.0', license: 'MIT', devDependencies: { typescript: '5.8.3' } },
    { choose() {} }
  );
  const contents = result.split('## Contents\n')[1].split('\n## Installation')[0];
  assert.equal(
    contents,
    [
      '- [Installation](#installation)',
      '- [Usage](#usage)',
      '- [API summary](#api-summary)',
      '- [Usage](#usage-1)',
      '- [Development](#development)',
      '- [Further reading](#further-reading)',
      '- [Licence](#licence)'
    ].join('\n')
  );
  assert.doesNotMatch(contents, /Runtime support|choose|Examples|Hidden|Notices/);
});

test('documentation counts unique callable references without a hard-coded API inventory', () => {
  const render = require('../../scripts/docs.js');
  const choose = () => 1,
    sample = () => 2;
  const result = render(
    '{{CALLABLE_COUNT}} functions and {{CONSTANT_COUNT}} constants\n{{TOC}}',
    {
      version: '2.0.0',
      license: 'MIT',
      devDependencies: { typescript: '5.8.3' }
    },
    { choose, pick: choose, sample, BOUND: 2 }
  );
  assert.match(result, /^2 functions and 1 constants/);
});

test('JSDoc examples share declarations within each public function', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'library-docs-scope-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.mkdirSync(path.join(root, 'src'));
    fs.copyFileSync(
      path.join(__dirname, '../../scripts/check-examples.js'),
      path.join(root, 'scripts/check-examples.js')
    );
    fs.writeFileSync(path.join(root, 'scripts/api.js'), 'exports.functions = ["createRandom"];');
    fs.writeFileSync(
      path.join(root, 'index.js'),
      'exports.createRandom = function (source) { return {bool: function () { return source() >= 0.5; }}; };'
    );
    const examples = ['const source = () => 0;', 'const rand = createRandom(source);', 'rand.bool(); // => false'];
    const check = (lines) => {
      fs.writeFileSync(
        path.join(root, 'src/createRandom.js'),
        '/**\n * @example\n' + lines.map((line) => ' * ' + line).join('\n') + '\n * @since 2.0.0\n */'
      );
      return spawnSync(process.execPath, [path.join(root, 'scripts/check-examples.js')], {
        encoding: 'utf8',
        timeout: 10000,
        env: {
          ...process.env,
          NODE_PATH: [path.dirname(path.dirname(require.resolve('typescript/package.json'))), process.env.NODE_PATH]
            .filter(Boolean)
            .join(path.delimiter)
        }
      });
    };
    let result = check(examples);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    result = check([...examples.slice(0, 2), 'rand.bool(); // => true']);
    assert.notEqual(result.status, 0, 'Incorrect results must still fail in shared scope');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

for (const [label, titles, expected] of [
  ['literal suffix follows a duplicate', ['Usage', 'Usage', 'Usage-1'], ['usage', 'usage-1', 'usage-1-1']],
  ['literal suffix precedes a duplicate', ['Usage-1', 'Usage', 'Usage'], ['usage-1', 'usage', 'usage-2']],
  [
    'repeated suffixes and base titles',
    ['Usage', 'Usage-1', 'Usage', 'Usage-1', 'Usage'],
    ['usage', 'usage-1', 'usage-2', 'usage-1-1', 'usage-3']
  ],
  ['unique titles retain their anchors', ['Usage', 'Examples', 'Limits'], ['usage', 'examples', 'limits']]
])
  test('documentation navigation reserves all generated anchors: ' + label, () => {
    const render = require('../../scripts/docs.js');
    const template = ['# Fixture', '## Contents', '{{TOC}}', ...titles.map((title) => '## ' + title)].join('\n');
    const document = render(template, require('../../package.json'), {});
    const actual = [...document.matchAll(/^- \[([^\n]+)\]\(#([^\n)]+)\)$/gm)];
    assert.deepEqual(
      actual.map((match) => match[1]),
      titles
    );
    assert.deepEqual(
      actual.map((match) => match[2]),
      expected
    );
    assert.equal(new Set(actual.map((match) => match[2])).size, titles.length);
  });

test('documentation navigation reserves headings before Contents and excluded subsections', () => {
  const render = require('../../scripts/docs.js');
  const document = render(
    '# Usage\n### Usage-1\n## Contents\n{{TOC}}\n### Usage-2\n## Usage\n',
    require('../../package.json'),
    {}
  );
  assert.deepEqual(
    [...document.matchAll(/^- \[.*\]\(#([^\n)]+)\)$/gm)].map((match) => match[1]),
    ['usage-3']
  );
});

test('reference navigation avoids suffix collisions across headings and visible subsections', () => {
  const render = require('../../scripts/docs.js');
  const document = render(
    '# Fixture\n## Contents\n{{TOC}}\n## Usage\n### Usage\n### Usage-1\n',
    require('../../package.json'),
    {},
    true
  );
  assert.deepEqual(
    [...document.matchAll(/^ *- \[.*\]\(#([^\n)]+)\)$/gm)].map((match) => match[1]),
    ['usage', 'usage-1', 'usage-1-1']
  );
});

test('fenced examples do not reserve heading anchors or change navigation', () => {
  const render = require('../../scripts/docs.js');
  const document = render(
    '# Fixture\n{{TOC}}\n## Usage\n```text\n## Usage-1\n```\n~~~text\n## Usage-1\n~~~\n## Usage\n',
    require('../../package.json'),
    {}
  );
  assert.deepEqual(
    [...document.matchAll(/^- \[.*\]\(#([^\n)]+)\)$/gm)].map((match) => match[1]),
    ['usage', 'usage-1']
  );
});

for (const [label, source, expected] of [
  ['optional closing markers', '## Usage ###\n## Usage', ['- [Usage](#usage)', '- [Usage](#usage-1)']],
  ['heading padding', '##   Usage   \n## Usage', ['- [Usage](#usage)', '- [Usage](#usage-1)']],
  ['literal final hash', '## C#', ['- [C#](#c)']]
])
  test('documentation navigation uses the rendered heading title: ' + label, () => {
    const render = require('../../scripts/docs.js');
    const document = render('# Fixture\n{{TOC}}\n' + source, require('../../package.json'), {});
    assert.deepEqual(
      document.split('\n').filter((line) => line.startsWith('- [')),
      expected
    );
  });
