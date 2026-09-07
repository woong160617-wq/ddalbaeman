import { copyFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
await mkdir(new URL('public/legal/', root), { recursive: true });
for (const file of ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.txt']) {
  await copyFile(
    new URL(file, root),
    new URL(
      `public/legal/${file.endsWith('.txt') ? file : file + '.txt'}`,
      root,
    ),
  );
}
