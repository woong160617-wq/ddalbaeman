import { ensure } from '../validation';
// Banded graphics keep each ^GF payload below the documented 99,999 byte limit.
export function rasterZpl(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
) {
  ensure(
    Number.isInteger(width) &&
      width > 0 &&
      width <= 800 &&
      Number.isInteger(height) &&
      height > 0 &&
      height <= 1200 &&
      rgba.length === width * height * 4,
    '203dpi 스티커 이미지 규격을 확인하세요.',
  );
  const rowBytes = Math.ceil(width / 8),
    commands = [`^XA^PW${width}^LL${height}^LH0,0`];
  for (let top = 0; top < height; top += 128) {
    const lines = Math.min(128, height - top),
      bytes = new Uint8Array(rowBytes * lines);
    for (let y = 0; y < lines; y++)
      for (let x = 0; x < width; x++) {
        const p = ((top + y) * width + x) * 4;
        if (
          rgba[p + 3] >= 128 &&
          rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114 < 160
        )
          bytes[y * rowBytes + (x >> 3)] |= 128 >> (x % 8);
      }
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    commands.push(
      `^FO0,${top}^GFA,${bytes.length},${bytes.length},${rowBytes},${hex}^FS`,
    );
  }
  commands.push('^XZ');
  return new TextEncoder().encode(commands.join('\n') + '\n');
}
