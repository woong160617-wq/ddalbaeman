import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function testAbout({ mf }) {
  let checks = 0;
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  for (const code of ['ko', 'en', 'zh', 'vi', 'ja', 'ru', 'es']) {
    const pack = JSON.parse(await readFile(`domain/i18n/${code}.json`, 'utf8'));
    const response = await mf.dispatchFetch('https://test.local/about', {
      headers: { cookie: `ddalbae-locale=${code}` },
    });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes(pkg.author), `${code}: creator visible`);
    assert.ok(html.includes(pkg.version), `${code}: beta version visible`);
    assert.ok(
      html.includes(pack['프로그램 정보']),
      `${code}: localized About label`,
    );
    assert.ok(
      html.includes('/legal/LICENSE.txt') &&
        html.includes('/legal/NOTICE.txt') &&
        html.includes('/legal/THIRD_PARTY_NOTICES.txt'),
    );
    checks += 5;
  }
  return checks;
}
