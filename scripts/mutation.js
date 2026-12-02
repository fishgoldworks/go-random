'use strict';
// Scoped mutation checks; tests still use only the public API. This is not full
// Stryker instrumentation, all mutation classes, or a mutation-coverage claim.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const crypto = require('node:crypto'),
  ts = require('typescript');
const { spawn, execFile } = require('node:child_process');
const { summarizeMutations } = require('./lib/mutation-results');
const root = path.resolve(__dirname, '..');
const options = process.argv.slice(2);
// Fail before starting a campaign if a typo or duplicate changes its selection.
const seenOptions = new Set();
for (const option of options) {
  const name = option.split('=')[0];
  if (!['--all', '--list', '--limit', '--id', '--output'].includes(name)) {
    throw new Error('Unknown mutation option: ' + option);
  }
  if (seenOptions.has(name)) throw new Error('Duplicate mutation option: ' + name);
  seenOptions.add(name);
  if (name === '--all' || name === '--list') {
    if (option !== name) throw new Error(name + ' does not accept a value');
  } else if (!option.startsWith(name + '=') || option.length === name.length + 1) {
    throw new Error(name + ' requires a value using ' + name + '=...');
  }
}
const all = options.includes('--all');
const outputArg = options.find((value) => value.startsWith('--output='));
const reportFile = outputArg ? path.resolve(outputArg.slice(9)) : undefined;
const limitArg = options.find((v) => v.startsWith('--limit=')),
  idArg = options.find((v) => v.startsWith('--id='));
const requestedLimit = limitArg ? Number(limitArg.slice(8)) : 120;
if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1) {
  throw new Error('--limit must be a positive safe integer');
}
const limit = all ? Infinity : requestedLimit;
const files = fs
  .readdirSync(path.join(root, 'src'), { recursive: true })
  .filter((n) => !n.split(path.sep).some((part) => part === 'temp' || part === '.tmp'))
  .filter((n) => n.endsWith('.js'))
  .map((n) => n.replaceAll(path.sep, '/'))
  .sort();
const swaps = new Map([
  ['<', '<='],
  ['<=', '<'],
  ['>', '>='],
  ['>=', '>'],
  ['===', '!=='],
  ['!==', '==='],
  ['==', '!='],
  ['!=', '=='],
  ['&&', '||'],
  ['||', '&&'],
  ['+', '-'],
  ['-', '+'],
  ['*', '/'],
  ['/', '*']
]);
const groups = [];
for (const relative of files) {
  const file = path.join(root, 'src', relative),
    text = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS),
    group = [];
  function add(node, replacement, kind) {
    const start = node.getStart(ast),
      end = node.end,
      original = text.slice(start, end);
    if (original === replacement) return;
    const location = ast.getLineAndCharacterOfPosition(start);
    // IDs use LF-normalized positions/snippets; edits and source hashes retain the actual source.
    const identityStart = text.slice(0, start).replaceAll('\r\n', '\n').length;
    const identityOriginal = original.replaceAll('\r\n', '\n');
    const id = crypto
      .createHash('sha256')
      .update(relative + ':' + identityStart + ':' + identityOriginal + ':' + replacement)
      .digest('hex')
      .slice(0, 12);
    group.push({
      id,
      file: 'src/' + relative.replaceAll(path.sep, '/'),
      start,
      end,
      original,
      replacement,
      kind,
      line: location.line + 1,
      column: location.character + 1,
      sourceSha256: crypto.createHash('sha256').update(text).digest('hex')
    });
  }
  function visit(node) {
    if (ts.isBinaryExpression(node) && swaps.has(node.operatorToken.getText(ast)))
      add(node.operatorToken, swaps.get(node.operatorToken.getText(ast)), 'operator');
    if (node.kind === ts.SyntaxKind.TrueKeyword) add(node, 'false', 'boolean');
    if (node.kind === ts.SyntaxKind.FalseKeyword) add(node, 'true', 'boolean');
    if (ts.isReturnStatement(node) && node.expression && node.expression.getText(ast) !== 'undefined')
      add(node.expression, 'undefined', 'return');
    ts.forEachChild(node, visit);
  }
  visit(ast);
  groups.push(group);
}
// Capped runs select round-robin across files, not just the first source file.
const candidates = [];
for (let i = 0; groups.some((g) => i < g.length); i++)
  for (const group of groups) if (group[i]) candidates.push(group[i]);
const selected = idArg ? candidates.filter((c) => c.id === idArg.slice(5)) : candidates.slice(0, limit);
if (!selected.length) throw new Error('No matching mutants');
if (options.includes('--list')) {
  console.log(JSON.stringify({ total: candidates.length, selected }, null, 2));
  process.exit(0);
}
let stopActiveRun;
let interrupted;
function interrupt(signal) {
  interrupted = interrupted || signal;
  if (stopActiveRun) stopActiveRun();
}
const onInterrupt = () => interrupt('SIGINT');
const onTerminate = () => interrupt('SIGTERM');

async function execute(environment, timeoutMs) {
  if (interrupted) throw new Error('Mutation campaign interrupted by ' + interrupted);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'scripts/test.js')], {
      cwd: root,
      env: environment,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '',
      timedOut = false,
      failure,
      stopping,
      childClosed = false,
      resolveClosed;
    const closed = new Promise((resolve) => {
      resolveClosed = resolve;
    });
    async function stopTree() {
      // Only signal this run's owned process group; a failed spawn has no PID.
      if (!child.pid || childClosed) return;
      if (process.platform === 'win32') {
        try {
          await new Promise((resolve, reject) => {
            execFile(
              'taskkill',
              ['/pid', String(child.pid), '/T', '/F'],
              {
                windowsHide: true,
                timeout: 5000,
                killSignal: 'SIGKILL'
              },
              (error) => (error ? reject(error) : resolve())
            );
          });
        } catch (error) {
          // The child can exit while taskkill starts. Let its close event settle
          // before deciding that a missing process is a termination failure.
          if (childClosed) return;
          const exited = await new Promise((resolve) => {
            const timer = setTimeout(() => resolve(false), 100);
            closed.then(() => {
              clearTimeout(timer);
              resolve(true);
            });
          });
          if (!exited) throw error;
        }
      } else {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      }
    }
    function stop() {
      stopping ||= stopTree().catch((error) => {
        failure = error;
        // Preserve the tree-cleanup error while stopping the directly owned child.
        child.kill('SIGKILL');
      });
      return stopping;
    }
    stopActiveRun = stop;
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', (error) => {
      failure = error;
      clearTimeout(timer);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    child.on('close', async (code, signal) => {
      clearTimeout(timer);
      childClosed = true;
      resolveClosed();
      await stopping;
      stopActiveRun = undefined;
      if (interrupted) return reject(new Error('Mutation campaign interrupted by ' + interrupted));
      if (failure) return reject(failure);
      if (!timedOut && signal) return reject(new Error('Mutation test runner terminated by ' + signal));
      resolve({ code, timedOut, output });
    });
  });
}
async function main() {
  let temp;
  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);
  try {
    temp = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-mutations-'));
    // Copy setup belongs to the same cleanup boundary as the campaign itself.
    fs.cpSync(path.join(root, 'src'), path.join(temp, 'src'), {
      recursive: true,
      filter: (file) =>
        !path
          .relative(root, file)
          .split(path.sep)
          .some((part) => part === 'temp' || part === '.tmp')
    });
    fs.copyFileSync(path.join(root, 'index.js'), path.join(temp, 'index.js'));
    const environment = { ...process.env, GO_RANDOM_ENTRY: path.join(temp, 'index.js') };
    delete environment.NODE_V8_COVERAGE;
    const baselineStart = performance.now();
    const baseline = await execute(environment, 30000);
    const baselineDurationMs = Math.ceil(performance.now() - baselineStart);
    if (baseline.code !== 0 || baseline.timedOut)
      throw new Error('Mutation baseline did not pass:\n' + baseline.output);
    // Allow startup and normal scheduling variance without permitting unbounded work.
    const timeoutMs = Math.min(60000, Math.max(8000, baselineDurationMs * 3 + 2000));
    const results = [];
    for (const mutant of selected) {
      const original = fs.readFileSync(path.join(root, mutant.file), 'utf8');
      const changed = original.slice(0, mutant.start) + mutant.replacement + original.slice(mutant.end);
      const destination = path.join(temp, mutant.file);
      fs.writeFileSync(destination, changed);
      const start = Date.now();
      let status,
        output = '';
      if (
        ts.createSourceFile(destination, changed, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS).parseDiagnostics
          .length
      )
        status = 'invalid';
      else {
        const run = await execute(environment, timeoutMs);
        output = run.output;
        status = run.timedOut ? 'timeout' : run.code === 0 ? 'survived' : 'killed';
      }
      fs.writeFileSync(destination, original);
      results.push({
        ...mutant,
        status,
        durationMs: Date.now() - start,
        failingTests: [...output.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]).slice(0, 5)
      });
      if (results.length % 10 === 0 || status === 'survived')
        console.log(
          `${results.length}/${selected.length}: ${status} ${mutant.file}:${mutant.line} (${mutant.original} -> ${mutant.replacement})`
        );
    }
    const summary = summarizeMutations(results);
    const report = {
      node: process.version,
      scope: idArg
        ? 'single candidate replay'
        : all
          ? 'all generated operator/boolean/return mutants'
          : 'deterministic round-robin subset',
      baselineDurationMs,
      timeoutMs,
      totalCandidates: candidates.length,
      selected: selected.length,
      ...summary,
      results,
      limitations:
        'Only operator/boolean/return classes; no instrumentation or mutation-coverage claim. Score is killed / (killed + survived + timeout); any timeout or invalid result fails the gate. Survivors may be equivalent, non-contract changes, or missing assertions.'
    };

    if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
    console.log(
      JSON.stringify(
        { ...summary, baselineDurationMs, timeoutMs, selected: selected.length, totalCandidates: candidates.length },
        null,
        2
      )
    );
    if (!summary.passed) process.exitCode = 1;
  } finally {
    process.removeListener('SIGINT', onInterrupt);
    process.removeListener('SIGTERM', onTerminate);
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = interrupted === 'SIGINT' ? 130 : interrupted === 'SIGTERM' ? 143 : 1;
});
