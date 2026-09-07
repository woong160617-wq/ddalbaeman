import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { LocaleProvider } from '../features/i18n/provider';
import {
  WorkspaceShell,
  navigation,
} from '../components/layout/workspace-shell';
import { Overview } from '../features/dashboard/overview';
import { loadMessages, locales, type Locale } from '../domain/i18n/locales';
import { createTranslator } from '../domain/i18n/translate';
import { projectInfo } from '../domain/project';
import { LocalizedText } from '../features/i18n/text';
import { translateDocumentTitle } from '../domain/i18n/document-title';

const codes = Object.keys(locales) as Locale[];
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;');
const noOp = () => {};
const adminRole = 'admin' as const;

for (const code of codes) {
  void test(`${code}: desktop dashboard and actual navigation render translated labels`, async () => {
    const messages = await loadMessages(code),
      tr = createTranslator(messages);
    const html = renderToStaticMarkup(
      <LocaleProvider initialLocale={code} initialMessages={messages}>
        <WorkspaceShell name="서울 上海 고객 {4}">
          <Overview
            role={adminRole}
            orders={[]}
            hubs={[]}
            onOpen={noOp}
            onNavigate={noOp}
            onCreate={noOp}
          />
        </WorkspaceShell>
      </LocaleProvider>,
    );
    for (const { id, label } of navigation.filter((r) => r.id !== 'account'))
      assert.ok(
        html.includes(escape(tr(label))),
        `${code}: rendered navigation ${id}`,
      );
    for (const label of [
      '특송의 모든 흐름, 한눈에.',
      '오더 접수',
      '운영 현황',
      '건',
      '실시간 배차',
      '업무 메뉴 열기 / 닫기',
    ])
      assert.ok(html.includes(escape(tr(label))), `${code}: rendered ${label}`);
    assert.ok(
      html.includes('서울 上海 고객 {4}'),
      'user name must remain original',
    );
    if (code !== 'ko') {
      const text = html
        .replace(/<select\b[\s\S]*?<\/select>/g, '')
        .replace('<div class="avatar">서</div>', '')
        .replace(/<[^>]+>/g, '')
        .replaceAll('서울 上海 고객 {4}', '')
        .replaceAll(projectInfo.creator, '');
      assert.ok(
        !/[가-힣]/.test(text),
        `${code}: no untranslated Korean in dashboard: ${text.match(/[가-힣][^<>]{0,60}/)?.[0]}`,
      );
      assert.ok(
        !/\bPen\b|OPERATIONS OVERVIEW|LIVE DISPATCH|WORKSPACE/.test(text),
      );
    }
    if (code === 'es') {
      assert.ok(html.includes('Panel de operaciones'));
      assert.ok(html.includes('Crear envío'));
      assert.ok(html.includes('Todas las etapas del envío, de un vistazo.'));
    }
  });
  for (const role of ['driver', 'merchant'] as const) {
    void test(`${code}: ${role} mobile tabs and actions use the same language`, async () => {
      const messages = await loadMessages(code),
        tr = createTranslator(messages);
      const html = renderToStaticMarkup(
        <LocaleProvider initialLocale={code} initialMessages={messages}>
          <WorkspaceShell role={role} mobileApp name="Test user">
            <p>123</p>
          </WorkspaceShell>
        </LocaleProvider>,
      );
      for (const label of [
        '오더',
        '항편',
        '정산',
        '프린터 · 저울 설정',
        '조정·환불 전표',
        role === 'driver' ? '최종 배송 · 서명' : '패킹리스트',
      ])
        assert.ok(
          html.includes(escape(tr(label))),
          `${code}/${role}: ${label}`,
        );
      if (code !== 'ko') {
        const text = html
          .replace(/<select\b[\s\S]*?<\/select>/g, '')
          .replace(/<[^>]+>/g, '')
          .replaceAll(projectInfo.creator, '');
        assert.ok(!/[가-힣]/.test(text), `${code}/${role}: untranslated text`);
      }
    });
  }
}

void test('reviewed counters, master references and multiline server messages translate without changing values', async () => {
  for (const code of codes.filter((c) => c !== 'ko')) {
    const tr = createTranslator(await loadMessages(code));
    for (const key of [
      '건 ·',
      '건 · 마스터',
      '건 · 미열람',
      '건 /',
      '건 →',
      '건 합계',
    ]) {
      assert.ok(!/Pen|[가-힣]/.test(tr(key)), `${code}: ${key}`);
    }
    for (const message of [
      'DBM-123 · 화주 계약\nUSD 19.90',
      '2026-09-07 · 12박스 미입고',
      '요율 적용 종료 · 2026-09-18',
    ])
      assert.ok(!/[가-힣]/.test(tr(message)), `${code}: ${message}`);
    const customer = '입고지';
    assert.ok(tr('{0} 내 계정', { 0: customer }).includes(customer));
  }
});

void test('server-page text and tab titles follow language changes, including switching back to Korean', async () => {
  let previous = {},
    title = '딸배맨 · QR 특송 오더';
  for (const code of [...codes, 'ko'] as Locale[]) {
    const messages = await loadMessages(code),
      tr = createTranslator(messages);
    title = translateDocumentTitle(title, previous, messages);
    assert.equal(title, tr('딸배맨 · QR 특송 오더'));
    assert.equal(
      translateDocumentTitle('Customer-defined title', previous, messages),
      'Customer-defined title',
    );
    const html = renderToStaticMarkup(
      <LocaleProvider initialLocale={code} initialMessages={messages}>
        <LocalizedText value="회원가입을 시작하세요." />
      </LocaleProvider>,
    );
    assert.ok(html.includes(escape(tr('회원가입을 시작하세요.'))));
    previous = messages;
  }
});
