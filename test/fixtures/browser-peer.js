'use strict';
// Controlled CDP peer for process-lifecycle tests. It does not execute JS in a browser.
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const mode = process.env.BROWSER_FIXTURE_MODE;
if (mode === 'cancel') {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  fs.appendFileSync(process.env.BROWSER_FIXTURE_PIDS, child.pid + '\n');
}
if (mode === 'stubborn') process.on('SIGTERM', () => {});
const hold = setInterval(() => {}, 1000);
const input = fs.createReadStream(null, { fd: 3 });
const output = fs.createWriteStream(null, { fd: 4 });
output.on('error', () => {});
let buffer = '';
function respond(message, result, after) {
  const frame = JSON.stringify({ id: message.id, result }) + '\0';
  if (mode === 'fragmented') {
    output.write(frame.slice(0, 3));
    setImmediate(() => output.write(frame.slice(3), after));
  } else output.write(frame, after);
}
input.on('data', (data) => {
  buffer += data;
  let end;
  while ((end = buffer.indexOf('\0')) !== -1) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    if (['hang', 'cancel'].includes(mode)) continue;
    if (mode === 'malformed' || mode === 'stubborn') {
      output.write('not json\0');
      continue;
    }
    if (mode === 'null') {
      output.write('null\0');
      continue;
    }
    if (mode === 'early-exit') process.exit(7);
    if (mode === 'protocol-error') {
      output.write(JSON.stringify({ id: message.id, error: { message: 'fixture protocol failure' } }) + '\0');
      continue;
    }
    if (message.method === 'Browser.getVersion') {
      if (mode === 'closed-input') input.destroy();
      // CDP events have no id and are not responses to a command.
      output.write(JSON.stringify({ method: 'Fixture.event', params: {} }) + '\0');
      respond(message, { product: 'Fixture/1', userAgent: 'fixture' });
    } else if (message.method === 'Target.createTarget') respond(message, { targetId: 'fixture' });
    else if (message.method === 'Target.attachToTarget') respond(message, { sessionId: 'fixture' });
    else if (message.method === 'Runtime.evaluate') {
      if (mode === 'evaluation-error') respond(message, { exceptionDetails: { text: 'fixture evaluation failure' } });
      else respond(message, { result: { value: { ok: true, counts: { readable: 1, minified: 1, esm: 1 } } } });
    } else if (message.method === 'Browser.close') {
      if (mode === 'close-no-reply') process.exit(0);
      if (mode === 'close-exit') {
        fs.writeSync(4, JSON.stringify({ id: message.id, result: {} }) + '\0');
        process.exit(0);
      }
      respond(message, {}, () => {
        output.end(() => process.exit(0));
        input.destroy();
        clearInterval(hold);
      });
    }
  }
});
