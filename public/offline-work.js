import { tr, installLanguage } from './offline-i18n.js';
installLanguage();
import {
  lastOwner,
  enqueue,
  list,
  sync,
  remove,
  update,
  printTask,
} from './queue-store.js';
const owner = lastOwner(),
  output = document.querySelector('#message'),
  root = document.querySelector('#tasks');
function say(v) {
  output.textContent = tr(v);
}
function button(text, fn) {
  const b = document.createElement('button');
  b.textContent = tr(text);
  b.onclick = () =>
    Promise.resolve()
      .then(fn)
      .then(refresh)
      .catch((e) => say(e.message));
  return b;
}
async function refresh() {
  root.replaceChildren();
  if (!owner) {
    say('온라인 기사 화면에서 로그인한 뒤 이 화면을 다시 여세요.');
    return;
  }
  for (const t of await list(owner)) {
    const a = document.createElement('article'),
      h = document.createElement('strong'),
      p = document.createElement('p');
    h.textContent =
      tr(t.kind === 'scan' ? '스캔' : '출력') +
      ' · ' +
      (t.payload.reference || t.payload.code || '');
    p.textContent =
      tr(
        t.status === 'done'
          ? '완료'
          : t.status === 'failed'
            ? '확인 필요'
            : '전송 대기',
      ) +
      ' · ' +
      tr(t.error || '');
    a.append(h, p);
    if (t.kind === 'print' && t.status !== 'done') {
      a.append(
        button('스티커 인쇄', () => printTask(t)),
        button('실물 확인 · 출력 완료', () =>
          update(owner, t.id, { status: 'done' }),
        ),
      );
    }
    if (t.status === 'failed')
      a.append(
        button('조건 수정 후 재전송', async () => {
          await update(owner, t.id, { status: 'pending' });
          await sync(owner);
        }),
      );
    a.append(
      button('기기에서 삭제', () => {
        if (
          t.status === 'done' ||
          confirm(tr('미전송 작업을 기기에서 삭제할까요?'))
        )
          return remove(owner, t.id);
      }),
    );
    root.append(a);
  }
}
document.querySelector('#scan').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const code = document.querySelector('#code').value.trim(),
      stage = document.querySelector('#stage').value;
    if (!code || code.length > 1000) throw Error('QR 내용을 확인하세요.');
    await enqueue(owner, 'scan', { code, stage, hubId: '' });
    document.querySelector('#code').value = '';
    say('이 기기에 대기했습니다. 서버 확인 전에는 작업 완료가 아닙니다.');
    await refresh();
    if (navigator.onLine) await replay();
  } catch (e) {
    say(e.message);
  }
};
async function replay() {
  try {
    await sync(owner);
    say('전송 결과를 확인하세요.');
  } catch (e) {
    say(e.message);
  }
  await refresh();
}
document.querySelector('#sync').onclick = replay;
window.addEventListener('online', replay);
let stream, timer;
function stop() {
  clearInterval(timer);
  stream?.getTracks().forEach((t) => t.stop());
  document.querySelector('video').hidden = true;
}
document.querySelector('#stop').onclick = stop;
window.addEventListener('pagehide', stop);
document.querySelector('#camera').onclick = async () => {
  try {
    if (!('BarcodeDetector' in window))
      throw Error(
        '이 기기는 오프라인 카메라 인식을 지원하지 않습니다. QR 내용 입력 또는 외부 스캐너를 사용하세요.',
      );
    stop();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
    });
    const video = document.querySelector('video');
    video.hidden = false;
    video.srcObject = stream;
    await video.play();
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    let busy = false;
    timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const codes = await detector.detect(video);
        if (codes[0]) {
          document.querySelector('#code').value = codes[0].rawValue;
          stop();
          say('인식했습니다. 작업 종류를 확인하고 대기 저장하세요.');
        }
      } finally {
        busy = false;
      }
    }, 500);
  } catch (e) {
    say(e.message);
  }
};
window.addEventListener('localechange', () => void refresh());
void refresh().catch((e) => say(e.message));
if (navigator.onLine && owner) void replay();
