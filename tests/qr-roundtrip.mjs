import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import ZXing from '@zxing/library';
const { RGBLuminanceSource, HybridBinarizer, BinaryBitmap, QRCodeReader } =
  ZXing;
import assert from 'node:assert/strict';
const token = '12345678-1234-1234-1234-123456789abc';
const origin = 'https://ddalbae-qr-dispatch.parkjiwoong.chatgpt.site';
for (const payload of [
  `DDALBAE:BIN:${token}`,
  `${origin}/?scan=${encodeURIComponent(`DBM:${token}:300`)}`,
  `${origin}/track?code=${token}`,
  `${origin}/track?code=${token}&scan=${encodeURIComponent(`DBM:${token}:300`)}`,
]) {
  const png = PNG.sync.read(
    await QRCode.toBuffer(payload, {
      scale: 4,
      margin: 4,
      errorCorrectionLevel: 'M',
    }),
  );
  const pixels = new Int32Array(png.width * png.height);
  for (let i = 0; i < pixels.length; i++)
    pixels[i] =
      (png.data[i * 4] << 16) |
      (png.data[i * 4 + 1] << 8) |
      png.data[i * 4 + 2];
  const result = new QRCodeReader().decode(
    new BinaryBitmap(
      new HybridBinarizer(
        new RGBLuminanceSource(pixels, png.width, png.height),
      ),
    ),
  );
  assert.equal(result.getText(), payload);
}
console.log(
  'PASS: legacy, receipt and carton sticker QRs decode to their exact URLs at thermal printing scale.',
);
