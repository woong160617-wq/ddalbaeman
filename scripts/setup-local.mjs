import { copyFile, constants } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Never overwrite a developer's environment or initialize production data.
const root = new URL('../', import.meta.url);
try {
  await copyFile(
    new URL('.env.example', root),
    new URL('.env', root),
    constants.COPYFILE_EXCL,
  );
  console.log(
    'Created .env with the local Sites demo owner. Production credentials are not included.',
  );
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Existing .env preserved.');
}
console.log(`Workspace: ${fileURLToPath(root)}`);
console.log(
  'Next: npm run db:local, then npm run dev. See docs/local-setup.md.',
);
