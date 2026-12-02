/* global window, document -- These names are used only inside browser callbacks. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { before, after, test } = require('node:test');
const { chromium, firefox, webkit } = require('playwright');
const directory = process.env.GO_RANDOM_BROWSER_PACKAGE || path.resolve(__dirname, '../../package');
const metadata = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
const prefix = 'https://cdn.jsdelivr.net/npm/' + metadata.name + '@' + metadata.version + '/';
const readme = fs.readFileSync(path.join(directory, 'README.md'), 'utf8');
const examples = [...readme.matchAll(/\x60\x60\x60html\r?\n([\s\S]*?)\x60\x60\x60/g)].map((match) => match[1]);
const contractSource = fs.readFileSync(path.join(__dirname, 'contracts.js'), 'utf8');
const capabilitySource = fs.readFileSync(path.join(__dirname, '../compatibility/capability-contracts.js'), 'utf8');
const capabilityFactory = '(function(){var module={exports:{}};' + capabilitySource + ';return module.exports;})()';
const scenarios = require('../compatibility/capability-contracts.js').scenarios;
const scripts = new Map();
for (const folder of ['dist', 'es']) {
  for (const file of fs.readdirSync(path.join(directory, folder), { recursive: true })) {
    if (file.endsWith('.js')) {
      const relative = folder + '/' + file.split(path.sep).join('/');
      scripts.set('/' + relative, fs.readFileSync(path.join(directory, relative), 'utf8'));
    }
  }
}
let server, address;
before(async () => {
  assert(examples.length >= 2, 'Packaged README must retain script-tag and native module examples');
  const sources = examples.flatMap((code) =>
    [...code.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map((match) => match[1])
  );
  assert(sources.includes(prefix + 'dist/go-random.min.js'), 'README must load the exact candidate CDN URL');
  for (const source of sources) {
    assert(source.startsWith(prefix), 'Browser example has a different CDN name or version: ' + source);
    assert(scripts.has('/' + source.slice(prefix.length)), 'Missing example bundle: ' + source);
  }
  server = http.createServer((request, response) => {
    if (scripts.has(request.url)) {
      response.setHeader('Content-Type', 'text/javascript');
      response.end(scripts.get(request.url));
    } else if (request.url === '/') {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><html><body></body></html>');
    } else if (/^\/example-\d+$/.test(request.url) && examples[Number(request.url.slice(9))] !== undefined) {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><html><body>' + examples[Number(request.url.slice(9))] + '</body></html>');
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  address = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server?.listening)
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  test(name + ': installed browser contracts, capabilities and README', async (t) => {
    const browser = await engine.launch();
    t.diagnostic(name + ' ' + browser.version());
    try {
      for (const entry of ['dist/go-random.js', 'dist/go-random.min.js', 'es/index.js']) {
        await t.test(entry, async () => {
          const page = await browser.newPage();
          try {
            await page.goto(address);
            await page.addScriptTag({ content: contractSource });
            if (entry.startsWith('dist/')) await page.addScriptTag({ url: address + '/' + entry });
            const count = await page.evaluate(
              async ({ entry, address }) => {
                const api = entry.startsWith('dist/') ? window.goRandom : (await import(address + '/' + entry)).default;
                return window.runBrowserContracts(api);
              },
              { entry, address }
            );
            assert(count > 0, 'Browser contracts must execute');
            t.diagnostic(entry + ': ' + count + ' assertions');
          } finally {
            await page.close();
          }
        });
      }
      await t.test('optional capabilities removed before fresh loading', async () => {
        const page = await browser.newPage();
        try {
          await page.goto(address);
          const counts = await page.evaluate(
            async ({ scenarios, factory, readable, minified, esm }) => {
              const counts = {};
              for (const scenario of scenarios) {
                const frame = document.createElement('iframe');
                const ready = new Promise((resolve) => {
                  frame.onload = resolve;
                });
                frame.src = 'about:blank';
                document.body.appendChild(frame);
                try {
                  await ready;
                  const realm = frame.contentWindow;
                  const fixture = realm.eval(factory);
                  const state = fixture.prepare(realm, scenario);
                  realm.eval(readable);
                  const readableCount = fixture.check(realm.goRandom, state);
                  realm.eval(minified);
                  const minifiedCount = fixture.check(realm.goRandom, state);
                  const modules = await realm.eval('import(' + JSON.stringify(esm) + ')');
                  const esmCount = fixture.check(modules.default, state);
                  counts[scenario] = [readableCount, minifiedCount, esmCount];
                } finally {
                  frame.remove();
                }
              }
              return counts;
            },
            {
              scenarios,
              factory: capabilityFactory,
              readable: scripts.get('/dist/go-random.js'),
              minified: scripts.get('/dist/go-random.min.js'),
              esm: address + '/es/index.js'
            }
          );
          assert.deepEqual(Object.keys(counts), scenarios);
          assert(
            Object.values(counts)
              .flat()
              .every((count) => count > 0)
          );
          t.diagnostic(JSON.stringify(counts));
        } finally {
          await page.close();
        }
      });
      for (const [index, example] of examples.entries()) {
        await t.test('README example ' + (index + 1), async () => {
          const page = await browser.newPage();
          const errors = [],
            messages = [],
            requested = [];
          try {
            await page.addInitScript(() => {
              Math.random = () => 0;
            });
            await page.route('**/*', (route) => {
              const url = route.request().url();
              if (url.startsWith(address + '/')) {
                return route.continue();
              }
              if (url.startsWith(prefix) && scripts.has('/' + url.slice(prefix.length))) {
                requested.push(url);
                return route.fulfill({
                  body: scripts.get('/' + url.slice(prefix.length)),
                  contentType: 'text/javascript'
                });
              }
              errors.push('Unexpected network request: ' + url);
              return route.abort();
            });
            page.on('pageerror', (error) => errors.push(error.message));
            page.on('console', (message) => {
              if (message.type() === 'log') messages.push(message.text());
            });
            await page.goto(address + '/example-' + index);
            assert.deepEqual(errors, []);
            if (example.includes('<script src=')) {
              assert.deepEqual(requested, [prefix + 'dist/go-random.min.js']);
              assert.equal(
                await page.evaluate(
                  'randInt === goRandom.randInt && randPick === goRandom.randPick && randSample === goRandom.randSample && randInt(1, 3) === 1 && randPick(["a", "b", "c"]) === "a" && randSample(["a", "b", "c"], 2).join(",") === "a,c"'
                ),
                true
              );
            } else {
              assert.deepEqual(messages, ['1'], 'The native-module example must execute and log its result');
            }
          } finally {
            await page.close();
          }
        });
      }
    } finally {
      await browser.close();
    }
  });
}
