import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (name.endsWith('.js') || name.endsWith('.mjs')) acc.push(full);
  }
  return acc;
}

const files = [...walk('js'), ...walk(path.join('netlify', 'lib')), ...walk(path.join('netlify', 'functions'))];
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}
console.log(`OK ${files.length} Dateien`);
