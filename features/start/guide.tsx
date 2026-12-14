'use client';
import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Warehouse,
  Building2,
  Truck,
  PackagePlus,
  ClipboardList,
  ScanLine,
  PackageCheck,
  GraduationCap,
  RotateCcw,
} from 'lucide-react';
import { useAppLocale } from '@/features/i18n/provider';
import type { Workspace } from '@/domain/types';
import {
  nextTask,
  practiceMove,
  readPractice,
  type PracticeState,
} from '@/domain/start';
import { HubForm } from '@/features/admin/hub-manager';
import { PartnerForm } from '@/features/admin/partner-form';

const steps = [
  ['입고지 등록', '박스를 받을 장소와 마감 시간을 정하세요.'],
  [
    '출고 업체 등록',
    '기사에게 박스를 건네는 곳입니다. 주소와 전화번호가 접수할 때 자동으로 들어갑니다.',
  ],
  [
    '기사 등록',
    '박스를 운반할 기사입니다. 같은 입고지를 선택하고 운행 중으로 설정하세요.',
  ],
  ['새 오더 접수', '받는 분과 화물을 입력한 뒤 박스마다 QR 라벨을 붙이세요.'],
  [
    '기사 지정',
    '배차는 주문을 기사에게 맡기는 일입니다. 입고지와 적재량을 확인하세요.',
  ],
  ['기사 인수', '기사가 박스를 받으면 각 박스의 QR을 한 번씩 읽으세요.'],
  [
    '창고 입고',
    '창고에 도착한 박스만 다시 스캔하세요. 아직 오지 않은 박스는 남겨 두세요.',
  ],
  [
    '입고 완료',
    '창고에서 모두 받았습니다. 최종 수취인의 서명은 배송 추적에서 확인하세요.',
  ],
] as const;
const icons = [
  Warehouse,
  Building2,
  Truck,
  PackagePlus,
  ClipboardList,
  ScanLine,
  Warehouse,
  PackageCheck,
];
function Progress({ step }: { step: number }) {
  const { t } = useAppLocale();
  return (
    <ol className="start-steps">
      {steps.slice(0, 7).map(([name], i) => (
        <li
          key={name}
          data-done={i < step}
          aria-current={step === i ? 'step' : undefined}
        >
          <span>{i < step ? <Check size={16} /> : i + 1}</span>
          {t(name)}
        </li>
      ))}
    </ol>
  );
}
export function PracticeButton({ onClick }: { onClick: () => void }) {
  const { t } = useAppLocale();
  return (
    <button type="button" className="btn start-practice" onClick={onClick}>
      <GraduationCap size={20} />
      {t('저장 없이 한 건 연습')}
    </button>
  );
}
export function PracticeView({
  state,
  onMove,
  onExit,
}: {
  state: PracticeState;
  onMove: (move: Parameters<typeof practiceMove>[1]) => void;
  onExit: () => void;
}) {
  const { t } = useAppLocale();
  const { step, mask } = state;
  const Icon = icons[step];
  const samples = [
    t('입고지') + ' A · 18:00',
    t('출고 업체') + ' B → A',
    t('기사') + ' C → A',
    'DEMO · 2 × 1 kg',
    'DEMO → C',
  ];
  return (
    <main className="first-practice">
      <div className="start-banner">
        <strong>
          <GraduationCap size={21} />
          {t('연습 중')}
        </strong>
        <button type="button" onClick={onExit}>
          {t('연습 나가기')}
        </button>
      </div>
      <div className="start-panel">
        <p>{t('가상 주문입니다. 실제 주문이나 정산에 반영되지 않습니다.')}</p>
        <Progress step={step} />
        <div className="start-focus" aria-live="polite">
          <div className="start-symbol">
            <Icon size={29} />
          </div>
          <div>
            <small>{Math.min(step + 1, 7)} / 7</small>
            <h1>{t(steps[step][0])}</h1>
            <p>{t(steps[step][1])}</p>
          </div>
        </div>
        {step < 5 ? (
          <div className="practice-sample">
            <strong>{samples[step]}</strong>
            <button
              type="button"
              className="btn primary"
              onClick={() => onMove('next')}
            >
              {t(steps[step][0])}
              <ArrowRight size={18} />
            </button>
          </div>
        ) : step < 7 ? (
          <div>
            <p>{t('실제 QR 대신 아래 박스를 하나씩 눌러 보세요.')}</p>
            <div className="practice-boxes">
              {([1, 2] as const).map((box) => (
                <button
                  type="button"
                  key={step + '-' + box}
                  disabled={!!(mask & box)}
                  onClick={() => onMove(box)}
                >
                  {mask & box ? <Check /> : <ScanLine />}
                  {t('박스')} #{box} ·{' '}
                  {mask & box
                    ? t('완료')
                    : step === 5
                      ? t('기사 인수')
                      : t('창고 입고')}
                </button>
              ))}
            </div>
            {step === 5 && mask === 3 && (
              <div className="practice-sample">
                <output>
                  <strong>
                    {t('기사 인수')} 2 / 2 · {t('완료')}
                  </strong>
                </output>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => onMove('next')}
                >
                  {t('창고 입고 연습 시작')}
                  <ArrowRight size={18} />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="practice-sample">
            <strong>{t('창고 입고')} 2 / 2</strong>
            <button className="btn primary" onClick={onExit}>
              {t('업무 화면으로 돌아가기')}
            </button>
          </div>
        )}
        <div className="start-tools">
          <button type="button" disabled={!step} onClick={() => onMove('back')}>
            {t('이전')}
          </button>
          <button type="button" onClick={() => onMove('reset')}>
            <RotateCcw size={15} />
            {t('처음부터 다시')}
          </button>
        </div>
      </div>
    </main>
  );
}
export function Practice({ owner, exit }: { owner: string; exit: () => void }) {
  const key = 'dbm:practice:v1:' + owner;
  const [state, setState] = useState(() => {
    try {
      return readPractice(sessionStorage.getItem(key));
    } catch {
      return readPractice(null);
    }
  });
  function move(action: Parameters<typeof practiceMove>[1]) {
    const next = practiceMove(state, action);
    setState(next);
    try {
      sessionStorage.setItem(key, next.step + ':' + next.mask);
    } catch {
      /* Storage is optional. */
    }
  }
  return (
    <PracticeView
      state={state}
      onMove={move}
      onExit={() => {
        if (state.step === 7) move('reset');
        exit();
      }}
    />
  );
}

export function StartGuide({
  data,
  onCreate,
  onOpen,
  refresh,
  onPractice,
  onTeam,
}: {
  data: Workspace;
  onCreate: () => void;
  onOpen: (id: string) => void;
  refresh: () => Promise<void>;
  onPractice: () => void;
  onTeam: () => void;
}) {
  const { t } = useAppLocale();
  const [dialog, setDialog] = useState<'hub' | 'merchant' | 'driver' | null>(
    null,
  );
  const { step, action, hub, order } = nextTask(data);
  const Icon = icons[step];
  const saved = async () => {
    setDialog(null);
    await refresh();
  };
  function proceed() {
    if (action === 'create') onCreate();
    else if (action === 'detail' || action === 'issue') onOpen(order!.id);
    else setDialog(action);
  }
  return (
    <section className="start-panel">
      <div className="start-head">
        <div>
          <small>{t('실제 업무')}</small>
          <h1>{t('입고까지 한 단계씩')}</h1>
        </div>
        <PracticeButton onClick={onPractice} />
      </div>
      <Progress step={step} />
      <div className="start-focus" aria-live="polite">
        <div className="start-symbol">
          <Icon size={29} />
        </div>
        <div>
          <small>
            {step === 7 ? t('완료') : t('다음 처리')} · {Math.min(step + 1, 7)}{' '}
            / 7
          </small>
          <h2>{action === 'issue' ? t('이상 해결') : t(steps[step][0])}</h2>
          <p>{action === 'issue' ? order?.issue : t(steps[step][1])}</p>
          {order ? (
            <b>
              {order.reference} · {order.merchantName} · {order.boxes}{' '}
              {t('박스')}
            </b>
          ) : (
            hub && (
              <b>
                {t('입고지')} · {hub.name}
              </b>
            )
          )}
        </div>
      </div>
      <div className="start-actions">
        <button type="button" className="btn primary" onClick={proceed}>
          {order && action !== 'driver' ? t('오더 상세') : t(steps[step][0])}
          <ArrowRight size={18} />
        </button>
        {step === 2 && (
          <button className="btn" onClick={onTeam}>
            {t('업체 · 기사 관리')}
          </button>
        )}
        {(order || step === 2) &&
          data.hubs.some((h) => h.active) &&
          data.partners.some((p) => p.kind === 'merchant' && p.active) && (
            <button className="btn" onClick={onCreate}>
              {t('새 오더 접수')}
            </button>
          )}
      </div>
      {dialog === 'hub' && (
        <HubForm hub={null} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {(dialog === 'merchant' || dialog === 'driver') && (
        <PartnerForm
          kind={dialog}
          partner={null}
          hubs={
            hub ? [hub, ...data.hubs.filter((h) => h.id !== hub.id)] : data.hubs
          }
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
    </section>
  );
}
