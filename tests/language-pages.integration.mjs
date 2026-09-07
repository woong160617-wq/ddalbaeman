import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;');

export async function testLanguagePages({ mf }) {
  let checks = 0;
  for (const code of ['ko', 'en', 'zh', 'vi', 'ja', 'ru', 'es']) {
    const pack = JSON.parse(await readFile(`domain/i18n/${code}.json`, 'utf8'));
    /** @type {Array<[string, string[], string]>} */
    const pages = [
      [
        '/signup',
        ['회원가입을 시작하세요.', '로그인하고 회원가입'],
        '딸배맨 · QR 특송 오더',
      ],
      [
        '/costs/report/print',
        ['항편 · 화주별 손익 내역서', '딸배맨 EXPRESS · 관리자 원가 자료'],
        '딸배맨 · QR 특송 오더',
      ],
      ['/driver', [], '딸배맨 기사 · 모바일 업무'],
      ['/merchant/app', [], '딸배맨 업주 앱'],
      ['/track', ['발송건 배송 추적'], '배송 조회 · 딸배맨'],
      ['/customs/test/print', [], '상업송장 · 딸배맨'],
      ['/billing/test/print', [], '정산 명세서 · 딸배맨'],
    ];
    for (const [route, labels, title] of pages) {
      const response = await mf.dispatchFetch(`https://test.local${route}`, {
        headers: { cookie: `ddalbae-locale=${code}` },
      });
      assert.equal(response.status, 200, `${code}:${route}`);
      // Ignore embedded dictionaries/RSC payloads: assertions must match actual markup.
      const html = (await response.text()).replace(
        /<script\b[\s\S]*?<\/script>/g,
        '',
      );
      for (const label of labels) {
        assert.ok(
          html.includes(escape(pack[label])),
          `${code}:${route}: rendered ${label}`,
        );
        checks++;
      }
      assert.ok(
        html.includes(`<title>${escape(pack[title])}</title>`),
        `${code}:${route}: localized title`,
      );
      if (route === '/track') {
        assert.match(html, /name="robots" content="noindex, nofollow"/);
        assert.match(html, /name="referrer" content="no-referrer"/);
        checks += 2;
      }
      checks += 2;
    }
  }
  return checks;
}
