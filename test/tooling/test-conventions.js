'use strict';

const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'temp' || entry.name === '.tmp') {
      return [];
    }

    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : /\.[cm]?js$/.test(entry.name) ? [file] : [];
  });
}

// Bounded to the registration forms used by this suite, not arbitrary functions
// whose bodies happen to call a test registrar. Fixture strings are not code.
function registration(expression) {
  if (ts.isIdentifier(expression)) {
    return ['test', 'it', 'suite', 'describe'].includes(expression.text);
  }

  if (ts.isPropertyAccessExpression(expression)) {
    if (['skip', 'only', 'todo'].includes(expression.name.text)) {
      return registration(expression.expression);
    }

    return (
      expression.name.text === 'test' &&
      ts.isIdentifier(expression.expression) &&
      ['t', 'global', 'globalThis'].includes(expression.expression.text)
    );
  }

  return false;
}

function inspect(source, filename = 'test.js') {
  const parsed = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  if (parsed.parseDiagnostics.length) {
    throw new SyntaxError('Cannot inspect malformed test code: ' + filename);
  }

  const adjacentCases = [],
    conditionalReturns = [];
  const declared = (statement) => {
    if (!ts.isExpressionStatement(statement)) {
      return false;
    }

    const expression = ts.isAwaitExpression(statement.expression)
      ? statement.expression.expression
      : statement.expression;
    return ts.isCallExpression(expression) && registration(expression.expression);
  };
  function visit(node) {
    if (node.statements) {
      for (let index = 1; index < node.statements.length; index++) {
        const previous = node.statements[index - 1],
          current = node.statements[index];
        if (declared(previous) && declared(current)) {
          const gap = source.slice(previous.end, current.getStart(parsed));
          if (!/\r?\n[\t ]*\r?\n/.test(gap)) {
            const newline = gap.indexOf('\n');
            adjacentCases.push({
              line: parsed.getLineAndCharacterOfPosition(current.getStart(parsed)).line + 1,
              insertAt: newline < 0 ? previous.end : previous.end + newline + 1,
              separator: newline < 0 ? '\n\n' : '\n'
            });
          }
        }
      }
    }

    if (ts.isIfStatement(node)) {
      for (const branch of [node.thenStatement, node.elseStatement]) {
        if (branch && ts.isReturnStatement(branch)) {
          conditionalReturns.push({
            line: parsed.getLineAndCharacterOfPosition(branch.getStart(parsed)).line + 1,
            start: branch.getStart(parsed),
            end: branch.end
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(parsed);

  return { adjacentCases, conditionalReturns };
}

module.exports = { files, inspect };
