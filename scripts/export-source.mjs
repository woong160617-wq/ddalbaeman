import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const git = (...args) =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
if (git('status', '--porcelain'))
  throw Error('Commit reviewed source changes before exporting.');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const destination = path.join(
  root,
  'outputs',
  `ddalbaeman-${pkg.version}-${git('rev-parse', '--short=12', 'HEAD')}-source`,
);
await mkdir(path.dirname(destination), { recursive: true });
await mkdir(destination); // Deliberately refuse to overwrite an existing export.
const paths = execFileSync('git', ['ls-files', '-z'], {
  cwd: root,
  encoding: 'utf8',
  windowsHide: true,
})
  .split('\0')
  .filter(Boolean);
let count = 0;
for (const file of paths) {
  if (
    /^(?:outputs|work|dist|node_modules|\.git|\.wrangler)\//.test(file) ||
    /(^|\/)\.env(?!\.example$)/.test(file) ||
    /\.(?:sqlite3?|db|pem|key)$/i.test(file)
  ) {
    throw Error(`Refusing to export a data or credential path: ${file}`);
  }
  const target = path.resolve(destination, file);
  if (!target.startsWith(destination + path.sep))
    throw Error('Invalid export path');
  await mkdir(path.dirname(target), { recursive: true });
  if (file === '.openai/hosting.json') {
    const hosting = JSON.parse(await readFile(path.join(root, file), 'utf8'));
    // A clone belongs to its new owner. Never reuse this live Site's identifier.
    delete hosting.project_id;
    await writeFile(target, JSON.stringify(hosting, null, 2) + '\n');
  } else {
    await copyFile(path.join(root, file), target);
  }
  count++;
}
await writeFile(
  path.join(destination, 'SOURCE_VERSION.txt'),
  `Ddalbaeman ${pkg.version}\nSource commit: ${git('rev-parse', 'HEAD')}\nSite project identifier removed for redistribution.\n`,
);
console.log(`Exported ${count} tracked files to ${destination}`);
console.log(
  'Git history, local data, credentials, dependencies, and build output are not included.',
);
