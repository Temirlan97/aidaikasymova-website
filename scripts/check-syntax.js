#!/usr/bin/env node
/** Syntax-check every JavaScript file in the project (fast, no dependencies). */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const SKIP = new Set(['node_modules', '.git', '.wrangler']);

function* jsFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* jsFiles(full);
    else if (entry.name.endsWith('.js')) yield full;
  }
}

let failed = 0, count = 0;
for (const dir of ['site', 'functions', 'src', 'scripts', 'tests']) {
  for (const file of jsFiles(dir)) {
    count++;
    try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); } catch (err) {
      failed++;
      console.error(`✗ ${file}\n${err.stderr}`);
    }
  }
}
console.log(failed ? `${failed} of ${count} files have syntax errors` : `✓ ${count} files OK`);
process.exit(failed ? 1 : 0);
