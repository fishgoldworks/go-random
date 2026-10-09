'use strict';
const fs = require('node:fs');
const path = require('node:path');
// Generate and validate every output before replacing any published file or directory.
module.exports = async function buildOutput(root, outputs, generate, rename = fs.renameSync) {
  const stage = fs.mkdtempSync(path.join(root, '.build-stage-'));
  let backup, failure;
  let failed = false,
    outputsInstalled = false;
  const saved = [],
    installed = [];
  try {
    await generate(stage);
    for (const name of outputs)
      if (!fs.existsSync(path.join(stage, name))) throw Error('Missing staged output: ' + name);
    backup = fs.mkdtempSync(path.join(root, '.build-backup-'));
    try {
      for (const name of outputs) {
        const target = path.join(root, name),
          previous = path.join(backup, name);
        if (fs.existsSync(target)) {
          fs.mkdirSync(path.dirname(previous), { recursive: true });
          rename(target, previous);
          saved.push(name);
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        rename(path.join(stage, name), target);
        installed.push(name);
      }
      outputsInstalled = true;
    } catch (error) {
      const recovery = [];
      for (const name of [...installed].reverse()) {
        try {
          fs.rmSync(path.join(root, name), { recursive: true, force: true });
        } catch (e) {
          recovery.push(e);
        }
      }
      for (const name of [...saved].reverse()) {
        try {
          rename(path.join(backup, name), path.join(root, name));
        } catch (e) {
          recovery.push(e);
        }
      }
      if (recovery.length)
        // eslint-disable-next-line preserve-caught-error -- AggregateError.errors retains the original and recovery failures.
        throw new AggregateError([error, ...recovery], 'Build replacement failed; backup retained at ' + backup);
      throw error;
    }
  } catch (error) {
    failure = error;
    failed = true;
  }
  try {
    fs.rmSync(stage, { recursive: true, force: true });
  } catch (error) {
    failure = failed ? new AggregateError([failure, error], 'Build failed; stage cleanup failed at ' + stage) : error;
    failed = true;
  }
  // Preserve saved files after failed restoration or post-install stage cleanup.
  const hasBackup = backup && outputs.some((name) => fs.existsSync(path.join(backup, name)));
  if (backup && (!failed || !hasBackup)) {
    try {
      fs.rmSync(backup, { recursive: true, force: true });
    } catch (error) {
      failure = failed
        ? new AggregateError([failure, error], 'Build failed; backup cleanup failed at ' + backup)
        : error;
      failed = true;
    }
  }
  // JavaScript permits throwing undefined, null, false, zero or an empty string.
  if (failed) {
    if (outputsInstalled) {
      const retained = [];
      if (fs.existsSync(stage)) retained.push('Staging directory remains at ' + stage);
      if (backup && fs.existsSync(backup)) retained.push('Backup directory remains at ' + backup);
      throw new Error(
        'Build outputs installed at ' +
          root +
          '; cleanup failed.' +
          (retained.length ? ' ' + retained.join('. ') + '.' : ''),
        { cause: failure }
      );
    }
    throw failure;
  }
};
