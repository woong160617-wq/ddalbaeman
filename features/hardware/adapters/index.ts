import type { HardwareProfile } from '@/domain/hardware/types';
import { connectSerial } from './serial';
import { connectBluetooth } from './bluetooth';
export async function connectHardware(p: HardwareProfile) {
  if (!isSecureContext)
    throw Error('장비 연결은 HTTPS 또는 로컬 환경에서 사용하세요.');
  if (!p.config.compatible)
    throw Error('제조사 설명서의 통신 방식과 규격을 먼저 확인하세요.');
  if (p.adapter.endsWith('serial') || p.adapter.startsWith('serial'))
    return connectSerial(p);
  if (p.adapter.includes('ble')) return connectBluetooth(p);
  throw Error(
    '시스템 인쇄·제조사 앱·수동 입력은 직접 연결이 필요하지 않습니다.',
  );
}
