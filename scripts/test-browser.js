'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn, spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { installArtifact } = require('./lib/package-artifact.js');
if (process.argv.length > 3) throw new Error('Usage: node scripts/test-browser.js [tarball]');
let artifact;
let distribution;
const candidates = [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/opt/google/chrome/chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe')
];
const executable = process.env.CHROME_BIN || candidates.find((file) => fs.existsSync(file));
if (!executable)
  throw new Error(
    'No Chrome/Chromium found. Set CHROME_BIN to a browser executable; this check must not silently skip.'
  );
// Browser computation is entirely local. ESM specifiers are resolved to data
// module URLs so the check needs no web server, network access or browser-policy
// changes. The separate package tests verify actual installed path resolution.
const ts = require('typescript');
const urls = new Map();
function moduleUrl(file) {
  if (urls.has(file)) return urls.get(file);
  let text = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const replacements = [];
  for (const node of ast.statements) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const specifier = node.moduleSpecifier;
      const dependency = path.resolve(path.dirname(file), specifier.text);
      if (!dependency.startsWith(path.join(distribution, 'es') + path.sep))
        throw new Error('Unexpected nonlocal ESM dependency');
      replacements.push({
        start: specifier.getStart(ast),
        end: specifier.end,
        text: JSON.stringify(moduleUrl(dependency))
      });
    }
  }
  replacements
    .sort((a, b) => b.start - a.start)
    .forEach((change) => {
      text = text.slice(0, change.start) + change.text + text.slice(change.end);
    });
  const url = 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
  urls.set(file, url);
  return url;
}
async function main() {
  let profile, child, closed;
  let childClosed = false,
    stopping = false,
    closeRequested = false;
  let terminalError, cancellationError, failure, report;
  let failed = false;
  const cleanupErrors = [];
  const pending = new Map();
  let id = 0,
    buffer = '',
    errors = '';

  // Event callbacks must reject the active command, not throw outside main's
  // cleanup boundary. Retain the first error for subsequent command attempts.
  function fail(error) {
    terminalError ||= error;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(terminalError);
    }
    pending.clear();
  }
  function cancel(signal) {
    process.exitCode = signal === 'SIGINT' ? 130 : 143;
    cancellationError ||= new Error('Browser check cancelled by ' + signal);
    fail(cancellationError);
  }
  const interrupt = () => cancel('SIGINT');
  const terminate = () => cancel('SIGTERM');
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);

  function command(method, params = {}, sessionId) {
    if (terminalError) return Promise.reject(terminalError);
    if (childClosed) return Promise.reject(new Error('Browser already closed: ' + method));
    if (method === 'Browser.close') closeRequested = true;
    return new Promise((resolve, reject) => {
      const current = ++id;
      const timer = setTimeout(() => fail(new Error('CDP timeout: ' + method + '\n' + errors)), 10000);
      pending.set(current, { method, resolve, reject, timer });
      try {
        child.stdio[3].write(JSON.stringify({ id: current, method, params, sessionId }) + '\0', (error) => {
          if (error && !stopping) fail(error);
        });
      } catch (error) {
        fail(error);
      }
    });
  }
  async function killTree(signal) {
    if (!child || !child.pid) return;
    if (process.platform === 'win32') {
      if (childClosed || child.exitCode !== null || child.signalCode !== null) return;
      const result = spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000,
        killSignal: 'SIGKILL'
      });
      // The browser may exit while taskkill starts. Allow Node to observe that
      // exit before treating a missing process as a termination failure.
      if ((result.error || result.status !== 0) && (await waitForClose(100))) return;
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error('Could not stop browser tree: ' + result.stdout + result.stderr);
    } else {
      try {
        process.kill(-child.pid, signal);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
  }
  function waitForClose(milliseconds) {
    if (childClosed) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), milliseconds);
      closed.then(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }
  async function terminateTree(signal) {
    try {
      await killTree(signal);
    } catch (error) {
      cleanupErrors.push(error);
      // Keep the tree-termination failure, but still stop the directly owned
      // process when taskkill is unavailable or cannot complete.
      try {
        child.kill('SIGKILL');
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
  }
  async function stopBrowser() {
    if (!child) return;
    // A successful Browser.close reply can precede process exit. Give it time
    // to finish before launching a Windows tree killer against a disappearing PID.
    if (!failed && closeRequested) await waitForClose(1000);
    if (!childClosed) {
      await terminateTree('SIGTERM');
      if (!(await waitForClose(1000))) {
        await terminateTree('SIGKILL');
        if (!(await waitForClose(1000)))
          cleanupErrors.push(new Error('Browser did not close after forced termination'));
      }
    }
    // A descendant may outlive its parent; sweep the owned POSIX group even
    // after the browser has closed.
    if (process.platform !== 'win32') await terminateTree('SIGKILL');
  }
  try {
    if (process.argv[2]) {
      artifact = installArtifact(process.argv[2]);
      distribution = artifact.installed;
      console.log('Browser tarball SHA256 ' + artifact.sha256);
    }
    profile = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-chrome-'));
    const args = [
      '--headless',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-background-networking',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile
    ];
    if (process.env.CHROME_NO_SANDBOX === '1') args.unshift('--no-sandbox');
    // The owned POSIX group also includes browser descendants. Chrome reads fd 3
    // and writes fd 4; CDP frames end in NUL, not necessarily at chunk boundaries.
    child = spawn(executable, args, {
      stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'],
      detached: process.platform !== 'win32'
    });
    closed = new Promise((resolve) =>
      child.once('close', () => {
        childClosed = true;
        resolve();
      })
    );
    child.on('error', fail);
    child.on('exit', (code, signal) => {
      if (stopping) return;
      if (closeRequested && code === 0 && signal === null) {
        // Chrome may close its transport without replying to Browser.close.
        for (const entry of pending.values()) {
          clearTimeout(entry.timer);
          entry.resolve({});
        }
        pending.clear();
      } else {
        fail(new Error('Browser exited before completion (code ' + code + ', signal ' + signal + ')\n' + errors));
      }
    });
    for (const stream of [child.stderr, child.stdio[3], child.stdio[4]]) {
      stream.on('error', (error) => {
        if (!stopping) fail(error);
      });
    }
    child.stderr.on('data', (text) => {
      errors += text;
    });
    child.stdio[4].setEncoding('utf8');
    child.stdio[4].on('data', (text) => {
      if (terminalError || stopping) return;
      buffer += text;
      let end;
      while ((end = buffer.indexOf('\0')) !== -1) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!frame) continue;
        try {
          const message = JSON.parse(frame);
          if (!message || typeof message !== 'object' || Array.isArray(message)) throw new Error('Invalid CDP message');
          const entry = pending.get(message.id);
          if (entry) {
            pending.delete(message.id);
            clearTimeout(entry.timer);
            if (message.error) entry.reject(new Error(message.error.message));
            else entry.resolve(message.result);
          }
        } catch (error) {
          fail(error);
          return;
        }
      }
    });
    const version = await command('Browser.getVersion');
    const { targetId } = await command('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
    distribution ||= require('./package-layout.js').consumerRoot();
    const readable = fs.readFileSync(path.join(distribution, 'dist/go-random.js'), 'utf8');
    const minified = fs.readFileSync(path.join(distribution, 'dist/go-random.min.js'), 'utf8');
    const contracts = fs.readFileSync(path.join(root, 'test/browser/contracts.js'), 'utf8');
    const capabilitySource = fs.readFileSync(path.join(root, 'test/compatibility/capability-contracts.js'), 'utf8');
    const capabilityFactory = '(function(){var module={exports:{}};' + capabilitySource + ';return module.exports;})()';
    const capabilityScenarios = require('../test/compatibility/capability-contracts.js').scenarios;
    const esmUrl = moduleUrl(path.join(distribution, 'es/index.js'));
    const expression = `(async function () {
            (0, eval)(${JSON.stringify(readable)}); const readable = window.goRandom;
            (0, eval)(${JSON.stringify(minified)}); const minified = window.goRandom;
            ${contracts}
            const esm = await import(${JSON.stringify(moduleUrl(path.join(distribution, 'es/index.js')))});
            for (const alias of ${JSON.stringify(Object.keys(require('./api.js').aliases))}) {
                if (alias in esm) throw new Error("Unexpected named ESM alias: " + alias);
            }
            const capabilities = {};
            for (const scenario of ${JSON.stringify(capabilityScenarios)}) {
                const frame = document.createElement('iframe');
                document.body.appendChild(frame);
                try {
                    const realm = frame.contentWindow;
                    const fixture = realm.eval(${JSON.stringify(capabilityFactory)});
                    const state = fixture.prepare(realm, scenario);
                    realm.eval(${JSON.stringify(readable)});
                    const readableCount = fixture.check(realm.goRandom, state);
                    realm.eval(${JSON.stringify(minified)});
                    const minifiedCount = fixture.check(realm.goRandom, state);
                    const modules = await realm.eval(${JSON.stringify('import(' + JSON.stringify(esmUrl) + ')')});
                    const esmCount = fixture.check(modules.default, state);
                    if (!(readableCount > 0 && minifiedCount > 0 && esmCount > 0)) throw new Error('Capability assertions missing');
                    capabilities[scenario] = {readable: readableCount, minified: minifiedCount, esm: esmCount};
                } finally { frame.remove(); }
            }
            return {ok:true, capabilities, counts: {readable:runBrowserContracts(readable),
                minified:runBrowserContracts(minified), esm:runBrowserContracts(esm.default)}};
        })()`;
    const evaluated = await command(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    );
    if (evaluated.exceptionDetails)
      throw new Error('Browser execution failed: ' + JSON.stringify(evaluated.exceptionDetails));
    const result = evaluated.result.value;
    if (!result || !result.ok) throw new Error('Browser contract result missing');
    report = { browser: version.product, userAgent: version.userAgent, ...result };
    await command('Browser.close');
    if (terminalError) throw terminalError;
  } catch (error) {
    failed = true;
    failure = error;
  } finally {
    stopping = true;
    fail(new Error('Browser closing'));
    try {
      await stopBrowser();
    } catch (error) {
      cleanupErrors.push(error);
    }
    // If termination fails, inherited pipes must not keep this failed command
    // alive indefinitely. The cleanup error still makes the check fail.
    if (child) {
      for (const stream of [child.stderr, child.stdio[3], child.stdio[4]]) stream.destroy();
      if (!childClosed) child.unref();
    }
    try {
      if (profile) fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch (error) {
      cleanupErrors.push(error);
    }
    try {
      if (artifact) artifact.cleanup();
    } catch (error) {
      cleanupErrors.push(error);
    }
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', terminate);
  }
  if (cleanupErrors.length) {
    const primary = failed ? [failure] : cancellationError ? [cancellationError] : [];
    throw new AggregateError([...primary, ...cleanupErrors], 'Browser cleanup failed');
  }
  if (failed) throw failure;
  if (cancellationError) throw cancellationError;
  console.log(JSON.stringify(report, null, 2));
}
main().catch((error) => {
  console.error(error);
  process.exitCode ||= 1;
});
