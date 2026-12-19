import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { LocaleProvider } from '../features/i18n/provider';
import {
  WorkspaceShell,
  navigation,
} from '../components/layout/workspace-shell';
import type { Order, Workspace } from '../domain/types';
import { OrderActions } from '../features/orders/order-actions';
import { HandoverPanel } from '../features/orders/handover-panel';
import { StartGuide, PracticeView } from '../features/start/guide';
import { FleetView } from '../features/robots/board';
import { DriverLimit } from '../features/sharing/driver-limit';
import { DriverHome } from '../features/mobile/driver-home';
import { PlaceField } from '../features/admin/place-field';
import { blockedText, carryLabels } from '../domain/dispatch';
import { SpaceForm } from '../features/sharing/portal';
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
  void test(`${code}: simulated dispatch starts with a sample and no live delivery control`, async () => {
    const messages = await loadMessages(code),
      tr = createTranslator(messages);
    const html = renderToStaticMarkup(
      <LocaleProvider initialLocale={code} initialMessages={messages}>
        <FleetView
          data={{ runs: [], events: [], now: 0 }}
          orders={[]}
          selected=""
          select={noOp}
          send={async () => {}}
          busy={false}
          onOpen={noOp}
        />
      </LocaleProvider>,
    );
    for (const key of [
      '가상 주문 · 박스 2개',
      '배터리',
      '로봇 자동 배차',
      '일시 지연',
      '경로 차단',
      '통신 끊김',
    ])
      assert.ok(html.includes(escape(tr(key))), key);
    assert.ok(!html.includes(escape(tr('오더 상세'))));
    if (code !== 'ko')
      assert.doesNotMatch(
        html.replace(/<select[^>]*id="app-language"[\s\S]*?<\/select>/g, ''),
        /[가-힣]/,
      );
  });
  void test(`${code}: open jobs say why they suit the courier or cannot be carried`, async () => {
    const messages = await loadMessages(code),
      tr = createTranslator(messages);
    const partner = {
      id: 'D',
      kind: 'driver' as const,
      name: 'D',
      phone: '',
      address: '',
      hubId: 'H',
      vehicle: '',
      capacity: 5,
      active: 1,
      available: 1,
      dailyLimit: 0,
      todayJobs: 0,
      mode: 'walk',
    };
    const job = (id: string, weight: number): Order => ({
      id,
      reference: id,
      merchantId: id,
      merchantName: 'Sender ' + id,
      customerName: '',
      customerPhone: '',
      customerAddress: '',
      pickupAddress: '',
      pickupPhone: '',
      hubId: 'H',
      driverId: null,
      status: 'pending',
      resumeStatus: null,
      boxes: 1,
      weight,
      items: 'Parts',
      notes: '',
      deadline: new Date(Date.now() + 3600000).toISOString(),
      pickupAt: new Date(Date.now() - 60000).toISOString(),
      fee: 0,
      currency: 'KRW',
      qrToken: '',
      createdAt: new Date(Date.now() - 600000).toISOString(),
      updatedAt: '',
      pickedCount: 0,
      receivedCount: 0,
      issue: '',
      lastMutation: '',
    });
    const html = renderToStaticMarkup(
      <LocaleProvider initialLocale={code} initialMessages={messages}>
        <DriverLimit partner={partner} refresh={async () => {}} />
        <DriverHome
          orders={[
            job('heavy', 30),
            { ...job('light', 2), pickupArea: 'East Gate' },
          ]}
          hubs={[]}
          partner={partner}
          onOpen={noOp}
          onClaim={noOp}
          onNavigate={noOp}
        />
        <PlaceField value={null} onChange={noOp} />
        <PlaceField value={{ lat: 23.12, lon: 113.99 }} onChange={noOp} />
      </LocaleProvider>,
    );
    assert.ok(html.includes(escape(tr('픽업 동네')) + ' · East Gate'));
    assert.ok(html.includes('23.12, 113.99'));
    for (const label of [
      '내 위치에서 가까운 일감부터 보기',
      '내 위치는 이 휴대폰 안에서만 쓰고 서버로 보내지 않습니다.',
      '저장된 위치 없음',
      '약 1km 단위로 저장됨',
      '현재 위치로 설정',
      '위치 지우기',
      '어떻게 이동하나요?',
      ...Object.values(carryLabels),
      '추천',
      '지금 픽업 가능',
      '마감 임박',
      '가벼운 짐',
      blockedText.weight,
    ])
      assert.ok(html.includes(escape(tr(label))), label);
    // The job that fits is listed first and can be accepted; the heavy one cannot.
    assert.ok(html.indexOf('Sender light') < html.indexOf('Sender heavy'));
    assert.equal(html.match(/<button[^>]*disabled=""/g)?.length, 1);
    assert.match(html, /aria-pressed="true"[^>]*>[^<]*<\/button>/);
    if (code !== 'ko')
      assert.doesNotMatch(
        html.replace(/<select[\s\S]*?<\/select>/g, ''),
        /[가-힣]/,
      );
  });
  void test(`${code}: part-time limits and the shared space application are translated`, async () => {
    const messages = await loadMessages(code),
      tr = createTranslator(messages);
    const partner = {
      id: 'D',
      kind: 'driver' as const,
      name: 'D',
      phone: '',
      address: '',
      hubId: 'H',
      vehicle: '',
      capacity: 5,
      active: 1,
      available: 1,
      dailyLimit: 2,
      todayJobs: 1,
    };
    const html = renderToStaticMarkup(
      <LocaleProvider initialLocale={code} initialMessages={messages}>
        <DriverLimit partner={partner} refresh={async () => {}} />
        <SpaceForm previous={null} busy={false} send={async () => {}} />
      </LocaleProvider>,
    );
    for (const label of [
      '오늘 남은 건수',
      '하루 1건',
      '하루 2건',
      '공유 공간',
      '가정집',
      '보관 가능 박스',
      '집하지 신청',
    ])
      assert.ok(html.includes(escape(tr(label))), label);
    assert.match(html, /1 \/ 2/);
    assert.match(html, /name="consent"/);
    if (code !== 'ko')
      assert.doesNotMatch(
        html.replace(/<select[\s\S]*?<\/select>/g, ''),
        /[가-힣]/,
      );
  });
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

for (const code of codes) {
  void test(`${code}: handover shows exact pending boxes and signed packing difference`, async () => {
    const messages = await loadMessages(code),
      tr = createTranslator(messages);
    const render = (differenceGrams: number) =>
      renderToStaticMarkup(
        <LocaleProvider initialLocale={code} initialMessages={messages}>
          <HandoverPanel
            weight={3.4}
            refresh={noOp}
            busy={false}
            report={{
              state: 'checked',
              awaitingPickup: [1, 2, 3, 5],
              awaitingReceipt: [4],
              packing: {
                state: 'checked',
                receivedGrams: 0,
                grossGrams: 3400 + differenceGrams,
                differenceGrams,
              },
            }}
          />
        </LocaleProvider>,
      );
    const html = render(100);
    assert.ok(html.includes(escape(tr('박스 인계 대조'))));
    assert.ok(html.includes(escape(tr('인수 후 미입고 {0}박스', { 0: 1 }))));
    assert.ok(html.includes('#1–3, 5') && html.includes('#4'));
    assert.match(html, /\+0[.,]1 kg/);
    assert.match(render(-2), /-0[.,]002 kg/);
    assert.doesNotMatch(render(1), /handover-difference/);
    if (code !== 'ko')
      assert.doesNotMatch(
        html.slice(html.indexOf('<section class="handover">')),
        /[가-힣]/,
      );
  });
}

void test('partial pickup allows receipt by warehouse only for boxes in custody', () => {
  const render = (staffProfile: string, receivedCount: number) =>
    renderToStaticMarkup(
      <OrderActions
        order={
          {
            status: 'assigned',
            boxes: 3,
            pickedCount: 1,
            receivedCount,
            deadline: '2027-01-03T10:00:00.000Z',
          } as Order
        }
        data={
          {
            member: { role: 'admin', staffProfile },
            hubs: [],
            partners: [],
          } as unknown as Workspace
        }
        onScan={noOp}
        onUpdated={async () => {}}
      />,
    );
  assert.match(render('warehouse', 0), /QR 입고 검수/);
  assert.doesNotMatch(render('warehouse', 1), /QR 입고 검수/);
  assert.doesNotMatch(render('dispatch', 0), /QR 입고 검수/);
  assert.match(render('dispatch', 0), /QR 인수 스캔/);
  assert.doesNotMatch(render('accounting', 0), /QR 인수 스캔|QR 입고 검수/);
});

for (const code of codes) {
  void test(`${code}: practice and live work stay separate, with a compact menu and a way back`, async () => {
    const messages = await loadMessages(code);
    const t = createTranslator(messages);
    const data: Workspace = {
      member: {
        role: 'admin',
        staffProfile: 'owner',
        id: 'M',
        active: 1,
        partnerId: null,
        name: 'Test',
        email: 'owner@example.invalid',
      },
      orders: [],
      hubs: [],
      members: [],
      partners: [],
      customers: [],
      local: false,
    };
    const html = renderToStaticMarkup(
      <LocaleProvider initialLocale={code} initialMessages={messages}>
        <WorkspaceShell member={data.member} name="Test" simple onSimple={noOp}>
          <StartGuide
            data={data}
            onCreate={noOp}
            onOpen={noOp}
            refresh={async () => {}}
            onPractice={noOp}
            onTeam={noOp}
          />
        </WorkspaceShell>
      </LocaleProvider>,
    );
    for (const key of [
      '실제 업무',
      '입고지 등록',
      '입고까지 한 단계씩',
      '전체 메뉴',
      '저장 없이 한 건 연습',
      'QR 스캔 · 입고',
    ])
      assert.ok(html.includes(escape(t(key))), code + ' ' + key);
    assert.ok(!html.includes(escape(t('월 마감 · 조정·환불 전표'))));
    assert.ok(!html.includes(escape(t('예시 데이터로 체험'))));
    assert.equal((html.match(/aria-current="step"/g) || []).length, 1);
    for (let step = 0; step <= 7; step++) {
      const practice = renderToStaticMarkup(
        <LocaleProvider initialLocale={code} initialMessages={messages}>
          <PracticeView
            state={{ step, mask: step === 5 ? 1 : 0 }}
            onMove={noOp}
            onExit={noOp}
          />
        </LocaleProvider>,
      );
      assert.ok(practice.includes(escape(t('연습 나가기'))));
      assert.ok(!practice.includes('<form'));
      assert.ok(!practice.includes(escape(t('실제 업무'))));
      if (step === 5)
        assert.match(practice, /class="practice-boxes"><button[^>]*disabled/);
      if (step === 7)
        assert.ok(practice.includes(escape(t('업무 화면으로 돌아가기'))));
      if (code !== 'ko')
        assert.doesNotMatch(
          practice.replace(/<select[\s\S]*?<\/select>/g, ''),
          /[가-힣]/,
        );
    }
  });
}
