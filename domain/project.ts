import packageInfo from '../package.json';

// Keep release identity shared across desktop, mobile, and the About page.
export const projectInfo = {
  name: 'Ddalbaeman · 딸배맨',
  version: packageInfo.version,
  creator: packageInfo.author,
  license: packageInfo.license,
  copyright: `Copyright 2026 ${packageInfo.author}`,
} as const;
