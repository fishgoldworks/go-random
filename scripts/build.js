'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { functions, constants, aliases } = require('./api.js');
const namespaceNames = [...functions, ...constants, ...Object.keys(aliases)];
const { minify } = require('./minify.js');
const { assemble } = require('./lib/source-map.js');
const { root, consumerManifest } = require('./package-layout.js');
const publish = require('./lib/build-output.js');
async function generate(outputRoot) {
  const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });
  const f = ts.factory;
  function parse(file, text) {
    const node = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    if (node.parseDiagnostics.length) throw new Error(`Invalid JavaScript: ${file}`);
    return node;
  }
  function isRequire(node) {
    return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require';
  }
  function isExport(node) {
    return (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.expression.getText() === 'module' &&
      node.left.name.text === 'exports'
    );
  }
  function dependency(file, call) {
    if (call.arguments.length !== 1 || !ts.isStringLiteral(call.arguments[0]))
      throw new Error(`Dynamic require unsupported: ${file}`);
    const specifier = call.arguments[0].text;
    const resolved = path.resolve(path.dirname(file), specifier);
    if (!specifier.startsWith('.') || !resolved.startsWith(root + path.sep) || !fs.existsSync(resolved))
      throw new Error(`Invalid local dependency ${specifier} in ${file}`);
    if (
      path
        .relative(root, resolved)
        .split(path.sep)
        .slice(0, -1)
        .some((name) => name === 'temp' || name === '.tmp')
    )
      throw new Error('Temporary directory is not a build input: ' + resolved);
    return resolved;
  }
  const modules = new Map();
  function collect(file) {
    if (modules.has(file)) return;
    const text = fs.readFileSync(file, 'utf8'),
      ast = parse(file, text);
    const info = { id: modules.size, file, text, ast, dependencies: [] };
    modules.set(file, info);
    function visit(node) {
      if (isRequire(node)) {
        const dep = dependency(file, node);
        info.dependencies.push(dep);
        collect(dep);
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  collect(path.join(root, 'index.js'));
  const assert = require('node:assert/strict');
  assert.deepEqual(
    Object.keys(require('../index.js')).sort(),
    [...namespaceNames].sort(),
    'Public API inventory must match the source'
  );
  require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'docs.js')], { stdio: 'inherit' });
  fs.mkdirSync(outputRoot, { recursive: true });
  for (const info of modules.values()) {
    const destination = path.join(outputRoot, path.relative(root, info.file));
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(info.file, destination);
  }
  for (const name of functions) {
    fs.writeFileSync(path.join(outputRoot, name + '.js'), `module.exports = require("./src/${name}.js");\n`);
    fs.writeFileSync(
      path.join(outputRoot, name + '.d.ts'),
      `import callable = require("./types/cjs/${name}.js");\nexport = callable;\n`
    );
  }
  for (const name of ['README.md', 'docs/API.md', 'LICENSE.md', 'CHANGELOG.md', 'docs/migration.md']) {
    fs.mkdirSync(path.dirname(path.join(outputRoot, name)), { recursive: true });
    fs.copyFileSync(path.join(root, name), path.join(outputRoot, name));
  }
  fs.writeFileSync(path.join(outputRoot, 'package.json'), JSON.stringify(consumerManifest(), null, 2) + '\n');
  const esmRoot = path.join(outputRoot, 'es');
  fs.rmSync(esmRoot, { recursive: true, force: true });
  fs.mkdirSync(esmRoot, { recursive: true });
  fs.writeFileSync(path.join(esmRoot, 'package.json'), '{"type":"module"}\n');
  for (const info of modules.values()) {
    if (info.file === path.join(root, 'index.js')) continue;
    let exportCount = 0;
    const statements = info.ast.statements.flatMap((statement) => {
      if (ts.isVariableStatement(statement) && statement.declarationList.declarations.length === 1) {
        const declaration = statement.declarationList.declarations[0];
        if (declaration.initializer && isRequire(declaration.initializer)) {
          if (!ts.isIdentifier(declaration.name)) throw new Error('Destructured require unsupported');
          return f.createImportDeclaration(
            undefined,
            f.createImportClause(false, declaration.name, undefined),
            declaration.initializer.arguments[0]
          );
        }
      }
      if (ts.isExpressionStatement(statement) && isExport(statement.expression)) {
        exportCount++;
        const value = statement.expression.right;
        const name = path.basename(info.file, '.js');
        if (functions.includes(name) && path.dirname(info.file) === path.join(root, 'src')) {
          return [
            ...(ts.isIdentifier(value) && value.text === name
              ? []
              : [
                  f.createVariableStatement(
                    undefined,
                    f.createVariableDeclarationList(
                      [f.createVariableDeclaration(name, undefined, undefined, value)],
                      ts.NodeFlags.Const
                    )
                  )
                ]),
            f.createExportAssignment(undefined, false, f.createIdentifier(name)),
            f.createExportDeclaration(
              undefined,
              false,
              f.createNamedExports([f.createExportSpecifier(false, undefined, name)])
            )
          ];
        }
        return f.createExportAssignment(undefined, false, value);
      }
      return statement;
    });
    if (exportCount !== 1) throw new Error(`Expected one module.exports assignment: ${info.file}`);
    const esmFile = f.updateSourceFile(info.ast, statements);
    const output = printer.printFile(esmFile);
    // Fail closed rather than quietly shipping a CommonJS shim as "ESM".
    function rejectCjs(node) {
      if (
        isRequire(node) ||
        (ts.isPropertyAccessExpression(node) && node.expression.getText() === 'module' && node.name.text === 'exports')
      )
        throw new Error(`Unsupported CommonJS pattern in ${info.file}`);
      ts.forEachChild(node, rejectCjs);
    }
    rejectCjs(parse(info.file, output));
    const destination = path.join(esmRoot, path.relative(path.join(root, 'src'), info.file));
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, output);
  }
  const imports = functions.map((name) => `import ${name} from "./${name}.js";`).join('\n');
  const aliasProperties = Object.entries(aliases).map(([alias, name]) => `${alias}: ${name}`);
  const exportedConstants = constants.map((name) => `export const ${name} = randStr.${name};`).join('\n');
  fs.writeFileSync(
    path.join(esmRoot, 'index.js'),
    imports +
      `\nexport {${functions.join(', ')}};\n` +
      exportedConstants +
      `\nexport default {${[...functions, ...constants, ...aliasProperties].join(', ')}};\n`
  );

  // Single-source browser linker: every dependency is static, local and validated.
  // ESM and CJS runtime outputs contain no compiler/build-time dependency.
  const bundled = [...modules.values()].flatMap((info) => {
    const transformed = ts.transpileModule(info.text, {
      fileName: info.file,
      compilerOptions: {
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.None,
        sourceMap: true,
        inlineSources: true,
        newLine: ts.NewLineKind.LineFeed
      },
      transformers: {
        before: [
          (context) => (file) => {
            function visit(node) {
              if (isRequire(node))
                return f.updateCallExpression(node, node.expression, undefined, [
                  f.createNumericLiteral(modules.get(dependency(info.file, node)).id)
                ]);
              return ts.visitEachChild(node, visit, context);
            }
            return ts.visitNode(file, visit);
          }
        ]
      }
    });
    const map = JSON.parse(transformed.sourceMapText);
    map.sources = ['../' + path.relative(root, info.file).split(path.sep).join('/')];
    const code = transformed.outputText.replace(/\/\/# sourceMappingURL=[^\r\n]*(?:\r?\n)?$/, '');
    return [
      { code: `${info.id ? ',\n' : ''}${info.id}: function(require, module, exports) {\n` },
      { code, map },
      { code: '\n}' }
    ];
  });
  const metadata = require('../package.json');
  const license = fs.readFileSync(path.join(root, 'LICENSE.md'), 'utf8').replace(/\r\n/g, '\n').trim();
  const banner = `/*! go-random ${metadata.version} | ${metadata.license}\n\n${license}\n*/\n`;
  const browser = assemble('go-random.js', [
    {
      code:
        banner +
        `(function(root, factory) {\nif(typeof module === "object" && module !== null && module.exports) module.exports = factory();\nelse if(typeof define === "function" && define.amd) define([], factory);\nelse if(typeof exports === "object" && exports !== null) exports.goRandom = factory();\nelse root.goRandom = factory();\n})(typeof globalThis !== "undefined" && globalThis !== null ? globalThis : this, function() {\nvar modules = {`
    },
    ...bundled,
    {
      code: `};\nvar cache = {};\nfunction load(id) {\nif(cache[id]) return cache[id].exports;\nvar module = {exports: {}}; cache[id] = module;\nmodules[id](load, module, module.exports); return module.exports;\n}\nreturn load(0);\n});\n`
    }
  ]);
  const output = minify(browser.code, 'go-random.js', banner, browser.map);
  fs.mkdirSync(path.join(outputRoot, 'dist'), { recursive: true });
  fs.writeFileSync(
    path.join(outputRoot, 'dist/go-random.js'),
    output.readable + '//# sourceMappingURL=go-random.js.map\n'
  );
  fs.writeFileSync(path.join(outputRoot, 'dist/go-random.js.map'), JSON.stringify(browser.map) + '\n');
  fs.writeFileSync(
    path.join(outputRoot, 'dist/go-random.min.js'),
    output.code + '//# sourceMappingURL=go-random.min.js.map\n'
  );
  fs.writeFileSync(path.join(outputRoot, 'dist/go-random.min.js.map'), JSON.stringify(output.map) + '\n');

  const declarations = fs.readFileSync(path.join(root, 'types/api.d.ts'), 'utf8');
  // Namespace properties need their own hover documentation. Reuse the canonical
  // declaration comments instead of maintaining descriptions in this generator.
  const declarationSource = ts.createSourceFile('api.d.ts', declarations, ts.ScriptTarget.Latest, true);
  if (declarationSource.parseDiagnostics.length) throw new Error('Invalid TypeScript declarations: types/api.d.ts');
  const documentation = new Map();
  for (const statement of declarationSource.statements) {
    const name = ts.isFunctionDeclaration(statement)
      ? statement.name.text
      : ts.isVariableStatement(statement)
        ? statement.declarationList.declarations[0].name.getText(declarationSource)
        : undefined;
    const block = statement.jsDoc?.at(-1);
    if (name && block) documentation.set(name, block.getText(declarationSource));
  }
  function namespaceDocumentation(name, alias, indent = '') {
    let block = documentation.get(name);
    assert.ok(block, 'Missing namespace documentation: ' + name);
    if (alias) block = block.replace('\n *\n', '\n *\n * Alias of \x60' + name + '\x60.\n *\n');
    return block
      .split('\n')
      .map((line) => indent + line)
      .join('\n');
  }

  for (const format of ['cjs', 'esm']) {
    const dir = path.join(outputRoot, 'types', format);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ type: format === 'esm' ? 'module' : 'commonjs' }) + '\n'
    );
    const aliasTypes = Object.entries(aliases)
      .map(([alias, name]) => namespaceDocumentation(name, alias, '    ') + `\n    ${alias}: typeof ${name};`)
      .join('\n');
    const defaultType =
      format === 'esm'
        ? `\ndeclare const api: {\n${[...functions, ...constants].map((name) => namespaceDocumentation(name, false, '    ') + `\n    ${name}: typeof ${name};`).join('\n')}\n${aliasTypes}\n};\nexport default api;\n`
        : '\n' +
          Object.entries(aliases)
            .map(([alias, name]) => namespaceDocumentation(name, alias) + `\nexport const ${alias}: typeof ${name};`)
            .join('\n') +
          '\n';
    fs.writeFileSync(path.join(dir, 'index.d.ts'), declarations + defaultType);
    for (const name of functions)
      fs.writeFileSync(
        path.join(dir, name + '.d.ts'),
        format === 'esm'
          ? `export {${name} as default, ${name}} from "./index.js";\n`
          : `import {${name}} from "./index.js";\nexport = ${name};\n`
      );
  }
  console.log(`Built ${functions.length} public functions: modular ESM, typed subpaths and two UMD bundles.`);
}
if (require.main === module) {
  if (process.argv.length !== 2) throw new Error('Build accepts no partial-build options');
  publish(root, ['package'], async (staging) => {
    const stage = path.join(staging, 'package');
    await generate(stage);
    const assert = require('node:assert/strict'),
      vm = require('node:vm');
    for (const filename of ['go-random.js', 'go-random.min.js']) {
      const source = fs.readFileSync(path.join(stage, 'dist', filename), 'utf8');
      const scope = {};
      vm.runInNewContext(source, scope, { timeout: 5000 });
      const commonjs = { exports: {} };
      vm.runInNewContext(source, { module: commonjs, exports: commonjs.exports }, { timeout: 5000 });
      let amd;
      const define = (dependencies, factory) => {
        assert.equal(dependencies.length, 0);
        amd = factory();
      };
      define.amd = {};
      vm.runInNewContext(source, { define }, { timeout: 5000 });
      for (const api of [scope.goRandom, commonjs.exports, amd])
        assert.deepEqual(Object.keys(api).sort(), [...namespaceNames].sort());
    }
    const esm = await import(require('node:url').pathToFileURL(path.join(stage, 'es/index.js')).href);
    assert.deepEqual(Object.keys(esm.default).sort(), [...namespaceNames].sort());
  }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
