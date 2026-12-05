'use strict';

// Development-only documentation verification, separate from black-box runtime
// tests. Runs this repository's trusted examples, not arbitrary untrusted Markdown.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { isNativeError } = require('node:util').types;
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');
const { functions, constants, aliases } = require('./api.js');

function fail(message) {
  throw new Error(message);
}
function parseBlocks(text) {
  const blocks = [];
  const expression = /^```([\w-]*)[^\S\r\n]*\r?\n([\s\S]*?)^```[^\S\r\n]*$/gm;
  let match;
  while ((match = expression.exec(text))) {
    blocks.push({ language: match[1].toLowerCase(), code: match[2], start: match.index, end: expression.lastIndex });
  }
  const prose = text.replace(expression, (match) => match.replace(/[^\r\n]/g, ' '));
  if (/^```/m.test(prose)) fail('README: unclosed or unsupported code fence');
  return { blocks, prose };
}
function headings(prose) {
  const seen = new Map(),
    anchors = new Set(),
    sections = [];
  for (const [, marker, heading] of prose.matchAll(/^(#{1,6}) +(.+?)\s*#*$/gm)) {
    const base = heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
    let slug = base,
      suffix = 0;
    while (anchors.has(slug)) slug = base + '-' + ++suffix;
    const title = heading.replace(/^`|`$/g, '');
    seen.set(title, (seen.get(title) || 0) + 1);
    anchors.add(slug);
    sections.push({ level: marker.length, title, anchor: slug });
  }
  // Explicit Markdown anchors do not affect generated heading slugs.
  for (const [, anchor] of prose.matchAll(/^<a name="([\w-]+)"(?: id="\1")?><\/a>$/gm)) anchors.add(anchor);
  return { seen, anchors, sections };
}
function localFile(root, specifier) {
  const file = path.resolve(root, specifier);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    fail(`README: local file does not exist or escapes the package: ${specifier}`);
  }
  return file;
}
function literalResult(comment) {
  const parse = (text) => {
    if (text === 'undefined') return { value: undefined };
    try {
      return { value: JSON.parse(text) };
    } catch (_) {
      return null;
    }
  };
  const exact = parse(comment);
  if (exact) return exact;
  // An exact result can have an explanation after a colon or ', without ...'.
  // Lists of possible random outcomes (e.g. '0, 1 or 2') are not exact values.
  for (let index = 0; index < comment.length; index++) {
    if (comment[index] === ':' || /^,\s+without\b/.test(comment.slice(index))) {
      const result = parse(comment.slice(0, index).trim());
      if (result) return result;
    }
  }
  return null;
}
// Recognize a deliberately small, explicit grammar used by the README. Unknown
// prose is not silently treated as an assertion, and no prose is evaluated as JS.
function checkDescription(value, comment, context) {
  const range = comment.match(/^(an integer|a number) between (.+) and (.+)$/);
  function bound(text) {
    const constants = {
      'Number.MAX_VALUE': Number.MAX_VALUE,
      'Number.MAX_SAFE_INTEGER': Number.MAX_SAFE_INTEGER,
      'Number.MIN_SAFE_INTEGER': Number.MIN_SAFE_INTEGER
    };
    const number = Object.hasOwn(constants, text)
      ? constants[text]
      : /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)
        ? Number(text)
        : NaN;
    assert(Number.isFinite(number), `${context}: unsupported numeric bound ${text}`);
    return number;
  }
  if (range) {
    const min = bound(range[2]),
      max = bound(range[3]);
    assert(min <= max, `${context}: reversed documented bounds`);
    assert.equal(typeof value, 'number', `${context}: expected ${comment}`);
    assert(Number.isFinite(value) && value >= min && value <= max, `${context}: expected ${comment}`);
    if (range[1] === 'an integer') assert(Number.isSafeInteger(value), `${context}: expected a safe integer`);
    return true;
  }
  const alphabet = comment.match(/^a string of (\d+) (ASCII letters and digits|binary digits|digits)$/);
  if (alphabet) {
    assert.equal(typeof value, 'string', `${context}: expected ${comment}`);
    assert.equal(value.length, Number(alphabet[1]), `${context}: expected ${comment}`);
    const pattern =
      alphabet[2] === 'digits' ? /^[0-9]*$/ : alphabet[2] === 'binary digits' ? /^[01]*$/ : /^[a-zA-Z0-9]*$/;
    assert(pattern.test(value), `${context}: expected ${comment}`);
    return true;
  }
  const timestamp = comment.match(/^a timestamp between (-?\d+) and (-?\d+) ms$/);
  if (timestamp) {
    let time;
    try {
      time = Date.prototype.getTime.call(value);
    } catch (_) {
      assert.fail(`${context}: expected a Date`);
    }
    assert(
      Number.isFinite(time) && time >= Number(timestamp[1]) && time <= Number(timestamp[2]),
      `${context}: expected ${comment}`
    );
    return true;
  }
  // JSON scalar choices only. Match quoted text atomically so commas and
  // 'or' inside a quoted alternative are not mistaken for separators.
  const atom = '"(?:[^"\\\\]|\\\\.)*"|true|false|null|undefined|-?(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?';
  const choices = comment.replace(/, not (?:a key|a property name)$/, '');
  const alternatives = new RegExp('^(?:' + atom + ')(?:, (?:' + atom + '))* or (?:' + atom + ')$');
  if (alternatives.test(choices)) {
    const options = choices
      .match(new RegExp(atom, 'g'))
      .map((text) => (text === 'undefined' ? undefined : JSON.parse(text)));
    assert(
      options.some((expected) => Object.is(expected, value)),
      `${context}: expected one of ${choices}`
    );
    return true;
  }
  return false;
}

function checkTypes(code, filename) {
  const options = {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noEmit: true,
    skipLibCheck: false,
    module: ts.ModuleKind.NodeNext,
    target: ts.ScriptTarget.ES2022
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  const readFile = host.readFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (file) => path.resolve(file) === filename || fileExists(file);
  host.readFile = (file) => (path.resolve(file) === filename ? code : readFile(file));
  host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) =>
    path.resolve(file) === filename
      ? ts.createSourceFile(file, code, languageVersion, true, ts.ScriptKind.TS)
      : getSourceFile(file, languageVersion, onError, shouldCreateNewSourceFile);
  const program = ts.createProgram([filename], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program).filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (diagnostics.length) {
    fail(
      'README TypeScript example failed:\n' +
        ts.formatDiagnostics(diagnostics, {
          getCanonicalFileName: (file) => file,
          getCurrentDirectory: () => path.dirname(filename),
          getNewLine: () => '\n'
        })
    );
  }
}

async function checkReadme(text, options = {}) {
  if (typeof text !== 'string') throw new TypeError('Expected Markdown text');
  const root = path.resolve(options.root || require('./package-layout.js').consumerRoot());
  const requirePublic = createRequire(path.join(root, 'package.json'));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const api = requirePublic(manifest.name);
  const reference = options.reference ?? fs.readFileSync(path.join(root, 'docs/API.md'), 'utf8');
  const documents = [
    ['README.md', parseBlocks(text)],
    ['docs/API.md', parseBlocks(reference)]
  ];
  const blocks = documents.flatMap(([, document]) => document.blocks);
  const prose = documents.map(([, document]) => document.prose).join('\n');
  const { seen } = headings(prose);
  const signatures = new Map(
    [...prose.matchAll(/^### `(\w+)\(([^\n]*)\)`$/gm)].map((match) => [match[1], match[1] + '(' + match[2] + ')'])
  );
  const slug = (text) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
  for (const name of [...functions, ...constants]) {
    assert.equal(seen.get(signatures.get(name) || name), 1, `README: missing or duplicate public section ${name}`);
    if (functions.includes(name)) {
      assert.equal(
        [...prose.matchAll(/^### `(\w+)\([^\n]*\)`$/gm)].filter((match) => match[1] === name).length,
        1,
        `README: duplicate public section ${name}`
      );
      assert.equal(typeof api[name], 'function', `Missing public function ${name}`);
    } else assert(Object.hasOwn(api, name), `Missing public constant ${name}`);
  }
  const documentedAliases = [...prose.matchAll(/^\| \[`(\w+)`\]\(#([^)]+)\) \| \[`(\w+)`\]\(#([^)]+)\) \|$/gm)]
    .map((match) => match.slice(1))
    .sort();
  const expectedAliases = Object.entries(aliases)
    .map(([alias, name]) => {
      const anchor = slug(signatures.get(name));
      return [alias, anchor, name, anchor];
    })
    .sort();
  assert.deepEqual(documentedAliases, expectedAliases, 'README: incomplete or incorrect alias mapping table');
  for (const [alias, name] of Object.entries(aliases)) {
    assert.equal(api[alias], api[name], 'README: alias ' + alias + ' must reference ' + name + ' directly');
  }
  const callableCount = new Set(Object.values(api).filter((value) => typeof value === 'function')).size;
  assert.equal(callableCount, functions.length, 'README: public function count must exclude aliases');
  const coverage = prose.match(/all (\d+) public\s+functions and (\d+) constants/);
  assert(coverage, 'README: missing public function count in documentation coverage');
  assert.equal(Number(coverage[1]), callableCount, 'README: incorrect documented function count');
  assert.equal(Number(coverage[2]), constants.length, 'README: incorrect documented constant count');
  for (const [file, document] of documents) {
    const contents = document.prose.split('## Contents\n')[1]?.split(/\n## /)[0];
    assert(contents, file + ': missing Contents');
    for (const [, target] of contents.matchAll(/\]\(([^)]+)\)/g)) {
      assert(target.startsWith('#'), file + ': Contents must link within the current document: ' + target);
    }
    for (const { level, title, anchor } of headings(document.prose).sections)
      if (level === 2 && title !== 'Contents')
        assert(contents.includes('](#' + anchor + ')'), file + ': Contents must link ' + title);
  }
  const introduction = text.split('## Contents\n')[0];
  assert.match(introduction, /\*\*\[View full API documentation\]\(docs\/API\.md\)\*\*/);
  assert.doesNotMatch(text, /^#### /m, 'README keeps detailed reference entries in docs/API.md');
  const summary = documents[0][1].prose.split('## API summary\n')[1]?.split('\n## Behaviour')[0];
  assert(summary?.includes('| API | Description | Returns |'), 'README: missing API summary schema');
  assert.match(summary, /\*\*\[full API documentation\]\(docs\/API\.md\)\*\*/);
  const generatorSections = summary.split('\n### Random generator methods\n');
  assert.equal(generatorSections.length, 2, 'README: missing or duplicate generator method index');
  const [beforeMethods, remainingSummary] = generatorSections;
  const nextHeading = remainingSummary.indexOf('\n### ');
  assert(nextHeading > 0, 'README: missing API group after the generator index');
  const methodTableStart = remainingSummary.indexOf('\n| Generator method | Standalone function reference |');
  assert(methodTableStart >= 0 && methodTableStart < nextHeading, 'README: missing generator method table');
  const factorySummary = remainingSummary.slice(0, methodTableStart);
  assert.match(
    factorySummary,
    /^\| \[\x60createRandom\(/m,
    'README: expected createRandom above the generator method table'
  );
  const generatorIndex = remainingSummary.slice(methodTableStart, nextHeading);
  const contractSummary = beforeMethods + factorySummary + remainingSummary.slice(nextHeading);
  for (const name of [...functions, ...constants]) {
    assert(
      contractSummary.includes('| [\x60' + name + (functions.includes(name) ? '(' : '\x60]')),
      'README: missing API summary entry ' + name
    );
    assert(
      contractSummary.includes('](docs/API.md#' + slug(signatures.get(name) || name) + ')'),
      'README: missing signature summary link ' + name
    );
    if (functions.includes(name)) {
      const section = prose.split('### `' + signatures.get(name) + '`\n')[1]?.split(/\n#{2,3} /)[0];
      assert(section?.includes('| Parameter | Type |'), 'README: missing parameter table ' + name);
      assert(section.includes('**Returns:**'), 'README: missing return contract ' + name);
    }
  }
  assert.match(
    documents[0][1].prose,
    /\]\(docs\/API\.md#namespace-aliases\)/,
    'README: missing namespace alias reference'
  );
  for (const name of constants)
    assert(contractSummary.includes('[\x60randStr.' + name + '\x60]'), 'README: missing attached constant ' + name);

  const pendingCalls = new Set(
    [...contractSummary.matchAll(/^\| \[`((\w+)\([^`\n]*\))`\]\(docs\/API\.md#[^)]+\) \|/gm)]
      .filter(([, , name]) => name !== 'createRandom' && functions.includes(name))
      .map(([, call]) => call)
  );
  const methodRows =
    /^\| \[`[A-Za-z_$][\w$]*\.(\w+)\(([^)`]*)\)`\]\(docs\/API\.md#([^)]+)\) \| \[`(\w+)\(([^)`]*)\)`\]\(docs\/API\.md#([^)]+)\) \|$/gm;
  for (const [, method, args, methodAnchor, name, standaloneArgs, anchor] of generatorIndex.matchAll(methodRows)) {
    // The example variable may change. The method and standalone signature must still correspond.
    assert.equal(
      Object.hasOwn(aliases, method) ? aliases[method] : method,
      name,
      'README: incorrect generator method ' + method
    );
    assert.equal(
      args,
      standaloneArgs.replace(/(?:^|, )random\?$/, ''),
      'README: incorrect generator arguments for ' + method
    );
    assert.equal(anchor, slug(signatures.get(name) || name), 'README: incorrect generator link for ' + name);
    assert.equal(methodAnchor, anchor, 'README: incorrect generator method link for ' + method);
    const call = name + '(' + standaloneArgs + ')';
    assert(pendingCalls.delete(call), 'README: unexpected or duplicate generator call ' + call);
  }
  assert.equal(pendingCalls.size, 0, 'README: missing generator call ' + [...pendingCalls].join(', '));
  assert(contractSummary.includes('[\x60picker()\x60]'), 'README: missing picker call form');
  const result = {
    functions: functions.length,
    aliases: expectedAliases.length,
    constants: constants.length,
    anchors: 0,
    localLinks: 0,
    javascriptBlocks: 0,
    typescriptBlocks: 0,
    browserBlocks: 0,
    statements: 0,
    exactAssertions: 0,
    propertyAssertions: 0,
    errorAssertions: 0,
    executionOnlyStatements: 0
  };
  for (const [documentFile, document] of documents)
    for (const match of document.prose.matchAll(/\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1];
      if (target.startsWith('https://cdn.jsdelivr.net/npm/')) {
        const prefix = 'https://cdn.jsdelivr.net/npm/' + manifest.name + '@' + manifest.version + '/';
        assert(target.startsWith(prefix), 'README: CDN link must use the candidate name and version');
        localFile(root, target.slice(prefix.length));
      }
      if (target.startsWith('#')) {
        assert(
          headings(document.prose).anchors.has(decodeURIComponent(target.slice(1))),
          `README: broken anchor ${target}`
        );
        result.anchors++;
      } else if (!/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target)) {
        const [file, fragment] = target.split('#');
        const resolved = localFile(root, path.join(path.dirname(documentFile), decodeURIComponent(file)));
        if (fragment && /\.md$/i.test(resolved)) {
          const linked = headings(parseBlocks(fs.readFileSync(resolved, 'utf8')).prose).anchors;
          assert(linked.has(decodeURIComponent(fragment)), `README: broken local anchor ${target}`);
        }
        result.localLinks++;
      }
    }
  function allowedPackage(specifier) {
    if (specifier !== manifest.name && !specifier.startsWith(manifest.name + '/')) {
      fail(`README: only public package imports are allowed: ${specifier}`);
    }
    return specifier;
  }
  async function importPublic(specifier) {
    allowedPackage(specifier);
    const subpath = specifier === manifest.name ? '.' : '.' + specifier.slice(manifest.name.length);
    const declared = manifest.exports[subpath];
    const route = Array.isArray(declared) ? declared[0] : declared;
    const target =
      typeof route === 'string' ? route : typeof route?.import === 'string' ? route.import : route?.import?.default;
    assert.equal(typeof target, 'string', `README: missing import export for ${specifier}`);
    return import(pathToFileURL(localFile(root, target)).href);
  }
  function newScope(browser = false) {
    return vm.createContext(
      browser
        ? { console: { log() {} } }
        : { ...api, console: { log() {} }, require: (specifier) => requirePublic(allowedPackage(specifier)) }
    );
  }
  async function runJavaScript(code, filename, scope = newScope(), browserModule = false) {
    const ast = ts.createSourceFile(filename, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    if (ast.parseDiagnostics.length) fail(`${filename}: invalid JavaScript syntax`);
    let imports = 0;
    for (const statement of ast.statements) {
      result.statements++;
      let executable = statement.getText(ast);
      if (ts.isImportDeclaration(statement)) {
        const specifier = statement.moduleSpecifier.text;
        const namespace = browserModule
          ? await import(pathToFileURL(localFile(root, specifier)).href)
          : await importPublic(specifier);
        const binding = statement.importClause;
        if (!binding) {
          result.executionOnlyStatements++;
          continue;
        }
        const temporary = `__readme_import_${++imports}`;
        scope[temporary] = namespace;
        const declarations = [];
        if (binding.name) {
          assert(Object.hasOwn(namespace, 'default'), `${filename}: missing default export in ${specifier}`);
          declarations.push(`${binding.name.text} = ${temporary}.default`);
        }
        if (binding.namedBindings) {
          if (ts.isNamespaceImport(binding.namedBindings))
            declarations.push(`${binding.namedBindings.name.text} = ${temporary}`);
          else
            for (const element of binding.namedBindings.elements) {
              const exported = (element.propertyName || element.name).text;
              assert(Object.hasOwn(namespace, exported), `${filename}: missing export ${exported} in ${specifier}`);
              declarations.push(`${element.name.text} = ${temporary}[${JSON.stringify(exported)}]`);
            }
        }
        executable = 'const ' + declarations.join(', ') + ';';
      } else if (
        ts.isExportDeclaration(statement) &&
        !statement.moduleSpecifier &&
        statement.exportClause &&
        ts.isNamedExports(statement.exportClause) &&
        !statement.exportClause.elements.length
      ) {
        result.statements--; // A module marker does not execute an example.
        continue;
      }
      const tail = code.slice(statement.end).split(/\r?\n/)[0];
      const comment = tail.match(/^\s*\/\/\s*=>\s*(.*)/)?.[1]?.trim() || '';
      const context = `${filename}: ${statement.getText(ast)}`;
      const run = () => vm.runInContext(executable, scope, { filename, timeout: 2000 });
      const error = comment.match(/^throws\s+(\w+)\b/)?.[1];
      if (/^throws\b/.test(comment)) {
        assert(
          ['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError'].includes(
            error
          ),
          `${context}: unsupported expected exception ${error || comment}`
        );
        assert.throws(
          run,
          (value) => {
            if (isNativeError(value) && value.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw value;
            return isNativeError(value) && value.name === error;
          },
          `${context}: expected ${error}`
        );
        result.errorAssertions++;
        continue;
      }
      const value = run();
      const expected = literalResult(comment);
      if (expected) {
        // Cross-realm arrays/objects have different prototypes. Structured
        // cloning preserves undefined and other values without JSON loss.
        assert.deepStrictEqual(structuredClone(value), expected.value, `${context}: expected ${comment}`);
        result.exactAssertions++;
      } else if (checkDescription(value, comment, context)) {
        result.propertyAssertions++;
      } else result.executionOnlyStatements++;
    }
  }
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index],
      filename = `README block ${index + 1}`;
    if (['javascript', 'js'].includes(block.language)) {
      result.javascriptBlocks++;
      await runJavaScript(block.code, filename);
    } else if (['typescript', 'ts'].includes(block.language)) {
      result.typescriptBlocks++;
      checkTypes(block.code, path.join(root, `.readme-example-${index + 1}.mts`));
      const emitted = ts.transpileModule(block.code, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
      }).outputText;
      await runJavaScript(emitted, filename + ' (TypeScript)');
    } else if (block.language === 'html') {
      result.browserBlocks++;
      const scope = newScope(true);
      const scripts = [...block.code.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      assert(scripts.length, `${filename}: no script examples found`);
      for (const script of scripts) {
        const src = script[1].match(/\bsrc=["']([^"']+)["']/)?.[1];
        const isModule = /\btype=["']module["']/.test(script[1]);
        if (src) {
          const metadata = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
          const cdnPrefix = 'https://cdn.jsdelivr.net/npm/' + metadata.name + '@' + metadata.version + '/';
          const file = localFile(root, src.startsWith(cdnPrefix) ? src.slice(cdnPrefix.length) : src);
          assert(!isModule, `${filename}: external module examples need an explicit consumer check`);
          vm.runInContext(fs.readFileSync(file, 'utf8'), scope, { filename: src, timeout: 2000 });
        }
        if (script[2].trim())
          await runJavaScript(script[2], filename + ' (HTML)', isModule ? newScope(true) : scope, isModule);
      }
    }
  }
  assert(
    result.javascriptBlocks > 0 && result.typescriptBlocks > 0 && result.browserBlocks > 0,
    'README must retain JavaScript, TypeScript and browser usage examples'
  );
  return result;
}

module.exports = { checkReadme };
if (require.main === module) {
  const root = require('./package-layout.js').consumerRoot();
  checkReadme(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), { root })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      console.log('README and API examples, types, public sections, imports and local links passed.');
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
