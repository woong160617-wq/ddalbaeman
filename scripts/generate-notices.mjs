import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const lock = JSON.parse(
  await readFile(path.join(root, 'package-lock.json'), 'utf8'),
);
const supplements = JSON.parse(
  await readFile(path.join(root, 'licenses/third-party/sources.json'), 'utf8'),
);
const blocks = [
  'Ddalbaeman — third-party dependency inventory and notices',
  'Generated from package-lock.json and locally installed package license/notice files.',
  'Each component remains under its own license. Apache-2.0 applies to this project’s original code only.',
  'The inventory includes development tools and optional platform packages; not all are shipped in the application.',
  'Unavailable optional packages are listed by their lockfile metadata. Obtain their notices from the package if redistributing them.',
  '',
];
let packages = 0,
  notices = 0;
const installedWithoutNotice = [];
for (const [relative, info] of Object.entries(lock.packages).sort(([a], [b]) =>
  a.localeCompare(b, 'en'),
)) {
  if (!relative) continue;
  if (!info.license) throw Error(`Missing license metadata: ${relative}`);
  const directory = path.resolve(root, relative);
  if (
    !directory.startsWith(root + path.sep) ||
    !relative.startsWith('node_modules/')
  )
    throw Error('Invalid package path');
  const name = relative.split('node_modules/').at(-1);
  blocks.push(
    '\n' + '='.repeat(72),
    `${name}@${info.version}`,
    `License: ${info.license}`,
    `Lockfile path: ${relative}`,
  );
  packages++;
  let files;
  try {
    files = await readdir(directory, { recursive: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    blocks.push('Not installed on this platform; license metadata only.');
    continue;
  }
  const candidates = files
    .filter(
      (file) =>
        !file.split(path.sep).includes('node_modules') &&
        !/\.(?:[cm]?jsx?|tsx?|map)$/i.test(file) &&
        /^(licen[sc]e|notice|copying|copyright)([.-].*)?$/i.test(
          path.basename(file),
        ),
    )
    .sort();
  let found = false;
  for (const file of candidates) {
    const location = path.join(directory, file);
    if (!(await stat(location)).isFile()) continue;
    blocks.push(`\n--- ${file} ---`, await readFile(location, 'utf8'));
    found = true;
    notices++;
  }
  const extraNotices = supplements.filter(
    (entry) => entry.package === name && entry.version === info.version,
  );
  for (const entry of extraNotices) {
    if (entry.license && entry.license !== info.license)
      throw Error(`Supplement license mismatch: ${name}@${info.version}`);
    blocks.push(
      `\n--- ${entry.kind === 'declaration-and-standard-text' ? 'Upstream declaration with standard license text' : 'Upstream notice'}: ${entry.source} ---`,
      await readFile(
        path.join(root, 'licenses/third-party', entry.file),
        'utf8',
      ),
    );
    found = true;
    notices++;
  }
  if (!found) {
    installedWithoutNotice.push(`${name}@${info.version}`);
    blocks.push(
      'No root license/notice file in the installed package. Refer to the component source for additional notices.',
    );
  }
}
if (installedWithoutNotice.length)
  throw Error(
    `Missing installed-package notices; existing inventory preserved: ${installedWithoutNotice.join(', ')}`,
  );
await writeFile(
  path.join(root, 'THIRD_PARTY_NOTICES.txt'),
  blocks.join('\n') + '\n',
);
console.log(
  JSON.stringify({ packages, notices, installedWithoutNotice }, null, 2),
);
