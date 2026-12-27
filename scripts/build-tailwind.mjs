import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outFile = path.join(repoRoot, 'css', 'tailwind.css');

const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'st-tw-'));
const cfgPath = path.join(tmpDir, 'tailwind.config.cjs');
const inPath = path.join(tmpDir, 'input.css');

const configContent = `module.exports = {
  darkMode: 'class',
  content: ['./index.html', './js/**/*.js', '!./js/vendor/**'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] }
    }
  }
};
`;

const inputContent = `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n`;

try {
  writeFileSync(cfgPath, configContent, 'utf8');
  writeFileSync(inPath, inputContent, 'utf8');

  execFileSync(
    'npx',
    ['--yes', 'tailwindcss@3.4.17', '-c', cfgPath, '-i', inPath, '-o', outFile, '--minify'],
    { cwd: repoRoot, stdio: 'inherit' }
  );

  const bytes = statSync(outFile).size;
  console.log(`Erzeugt: css/tailwind.css (${(bytes / 1024).toFixed(1)} KB, ${bytes} Bytes)`);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
