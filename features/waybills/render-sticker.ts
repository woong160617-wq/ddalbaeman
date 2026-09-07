import { createTranslator, type Translator } from '@/domain/i18n/translate';
import QRCode from 'qrcode';
import {
  stickerSizes,
  trackingUrl,
  type StickerSize,
  type StickerCopy,
  type WaybillDetail,
} from '@/domain/waybills/types';
export interface StickerImage {
  src: string;
  filename: string;
  file: File;
  copy: StickerCopy;
  parcel?: number;
}
export async function renderSticker(
  data: WaybillDetail,
  size: StickerSize,
  copy: StickerCopy,
  parcel?: number,
  tr: Translator = createTranslator(),
): Promise<StickerImage> {
  const dimensions = stickerSizes[size],
    canvas = document.createElement('canvas');
  canvas.width = Math.round((dimensions.width * 203) / 25.4);
  canvas.height = Math.round((dimensions.height * 203) / 25.4);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('스티커 이미지를 만들 수 없는 브라우저입니다.');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'black';
  ctx.textBaseline = 'top';
  const margin = 24,
    width = canvas.width - margin * 2;
  let y = margin;
  function lines(value: string, font = 24, bold = false) {
    ctx!.font = `${bold ? '700' : '400'} ${font}px Arial, "Noto Sans CJK KR", "Malgun Gothic", sans-serif`;
    let line = '';
    const rows: string[] = [];
    for (const char of Array.from(value)) {
      if (ctx!.measureText(line + char).width > width && line) {
        rows.push(line);
        line = char;
      } else line += char;
    }
    if (line) rows.push(line);
    for (const row of rows) {
      ctx!.fillText(row, margin, y);
      y += font + 5;
    }
    return rows.length;
  }
  function divider() {
    y += 5;
    ctx!.fillRect(margin, y, width, 2);
    y += 12;
  }
  const copyLabel = {
    customer: tr('고객 보관용'),
    driver: tr('기사 보관용'),
    cargo: tr('화물 부착용 · {0}/{1}', { '0': parcel, '1': data.boxes }),
  }[copy];
  lines(tr('딸배맨 EXPRESS · 스티커 B/L'), 25, true);
  lines(copyLabel, 27, true);
  lines(data.reference, 25, true);
  if (data.flightCode) lines(`${data.flightCode} · ${data.route}`, 21, true);
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(
    qr,
    trackingUrl(
      location.origin,
      data.qrToken,
      copy === 'cargo' ? parcel : undefined,
    ),
    { scale: 4, margin: 4, errorCorrectionLevel: 'M' },
  );
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, Math.floor((canvas.width - qr.width) / 2), y);
  y += qr.height + 3;
  lines(tr('QR 조회 · 수취인 전화번호 끝 4자리 확인'), 19);
  divider();
  lines(tr('FROM / 발송인'), 18);
  lines(data.fields.senderName, 24, true);
  lines(data.fields.senderAddress, 22);
  divider();
  lines(tr('TO / 수하인'), 18);
  lines(data.fields.recipientName, 26, true);
  lines(data.fields.recipientAddress, 22);
  divider();
  lines(tr('품명 {0}', { '0': data.fields.goods }), 23, true);
  lines(
    tr('품목 수량 {0} {1} · {2}박스 · {3}kg', {
      '0': data.fields.quantity.toLocaleString('en-US'),
      '1': data.fields.unit,
      '2': data.boxes,
      '3': data.weight,
    }),
    22,
    true,
  );
  if (copy === 'cargo' && data.hubName)
    lines(tr('입고지 {0}', { '0': data.hubName }), 20);
  y += 8;
  lines(
    copy === 'cargo'
      ? tr('박스마다 해당 번호의 스티커를 부착하세요.')
      : tr('보관용 QR은 배송 조회에 사용합니다.'),
    18,
  );
  // Keep the verification answer off the sticker; never silently clip shipping data.
  if (y > canvas.height - margin)
    throw Error(
      `${copyLabel}: 주소·품명이 길어 스티커 범위를 넘습니다. 100 × 150mm를 선택하거나 발송 내용을 간결하게 정리하세요.`,
    );
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (v) => (v ? resolve(v) : reject(Error('스티커 저장에 실패했습니다.'))),
      'image/png',
    ),
  );
  const filename = `${data.reference}-${copy}${parcel ? '-' + parcel : ''}-${size}.png`;
  return {
    src: URL.createObjectURL(blob),
    filename,
    file: new File([blob], filename, { type: 'image/png' }),
    copy,
    parcel,
  };
}
