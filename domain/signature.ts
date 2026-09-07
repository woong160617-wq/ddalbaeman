import { ensure } from './validation';
export type SignaturePoint = [number, number];
export type SignatureStrokes = SignaturePoint[][];
export function validateSignature(raw: unknown): SignatureStrokes {
  ensure(
    Array.isArray(raw) && raw.length > 0 && raw.length <= 40,
    '수취인 서명을 직접 입력하세요.',
  );
  let count = 0,
    length = 0,
    minX = 600,
    maxX = 0,
    minY = 220,
    maxY = 0;
  const strokes = raw.map((stroke) => {
    ensure(
      Array.isArray(stroke) && stroke.length >= 1,
      '서명을 다시 입력하세요.',
    );
    let prior: SignaturePoint | undefined;
    return stroke.map((point) => {
      ensure(
        Array.isArray(point) &&
          point.length === 2 &&
          point.every((v) => typeof v === 'number' && Number.isFinite(v)),
        '서명 좌표를 확인하세요.',
      );
      const [x, y] = point;
      ensure(
        x >= 0 && x <= 600 && y >= 0 && y <= 220,
        '서명 영역을 벗어났습니다.',
      );
      count++;
      ensure(count <= 2500, '서명이 너무 큽니다. 다시 입력하세요.');
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      if (prior) length += Math.hypot(x - prior[0], y - prior[1]);
      prior = [x, y];
      return [
        Math.round(x * 10) / 10,
        Math.round(y * 10) / 10,
      ] as SignaturePoint;
    });
  });
  ensure(
    count >= 8 && length >= 50 && (maxX - minX >= 20 || maxY - minY >= 20),
    '점이나 빈 서명은 사용할 수 없습니다. 수취인이 서명란에 서명해 주세요.',
  );
  return strokes;
}
export function signatureSvg(strokes: SignatureStrokes) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 220" width="600" height="220"><rect width="600" height="220" fill="white"/>${strokes.map((s) => `<polyline points="${s.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#17293c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
}
