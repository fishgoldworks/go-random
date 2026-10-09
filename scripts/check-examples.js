'use strict';

// Documentation validation is separate from the black-box unit suite. Execute
// trusted public examples as complete statements, not as individual source lines.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { isNativeError } = require('node:util').types;
const ts = require('typescript');
const api = require('../index.js');
const names = require('./api.js').functions;
const errors = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError']);
const result = { exampleBlocks: 0, statements: 0, exactAssertions: 0, errorAssertions: 0, executionOnlyStatements: 0 };

for (const name of names) {
  const filename = path.join(__dirname, '..', 'src', `${name}.js`);
  const text = fs.readFileSync(filename, 'utf8');
  const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const examples = [];
  function visit(node) {
    for (const doc of node.jsDoc || [])
      for (const tag of doc.tags || [])
        if (tag.tagName.text === 'example') examples.push(ts.getTextOfJSDocComment(tag.comment) || '');
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert(examples.length, `${name}: missing @example`);
  for (const [index, example] of examples.entries()) {
    const label = `${name} @example ${index + 1}`;
    const block = example.replace(/^<caption>[\s\S]*?<\/caption>\s*/, '');
    const ast = ts.createSourceFile(label, block, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    assert.equal(ast.parseDiagnostics.length, 0, `${label}: invalid JavaScript syntax`);
    assert(ast.statements.length, `${label}: no executable statements`);
    // Each @example is self-contained; statements inside it share declarations.
    const scope = vm.createContext({ ...api, Date, Set, Map, Object, Array, Number, Math });
    result.exampleBlocks++;
    for (const statement of ast.statements) {
      const code = statement.getText(ast);
      const tail = block.slice(statement.end).split(/\r?\n/)[0];
      const comment = (tail.match(/^\s*\/\/\s*(.*)/)?.[1] || '').replace(/^=>\s*/, '').trim();
      const context = `${label}: ${code}`;
      const run = () => vm.runInContext(code, scope, { filename: label, timeout: 2000 });
      if (/^throws\b/.test(comment)) {
        const expectedError = comment.match(/^throws\s+(\w+)\b/)?.[1];
        assert(errors.has(expectedError), `${context}: unsupported expected exception ${expectedError || comment}`);
        assert.throws(
          run,
          (error) => {
            if (isNativeError(error) && error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw error;
            return isNativeError(error) && error.name === expectedError;
          },
          context
        );
        result.errorAssertions++;
      } else {
        const value = run();
        let expected,
          parsed = comment === 'undefined';
        if (!parsed)
          try {
            expected = JSON.parse(comment);
            parsed = true;
          } catch (_) {
            // Non-literal descriptions are execution-only; do not evaluate prose.
          }
        if (parsed) {
          assert.deepStrictEqual(structuredClone(value), expected, context);
          result.exactAssertions++;
        } else result.executionOnlyStatements++;
      }
      result.statements++;
    }
  }
}
console.log(JSON.stringify(result, null, 2));
console.log(`${result.statements} public JSDoc example statements executed successfully`);
