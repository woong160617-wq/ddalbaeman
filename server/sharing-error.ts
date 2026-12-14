import { AppError } from '@/domain/validation';
export function sharingError(e: unknown) {
  for (const [code, advice] of Object.entries({
    SPACE_FULL:
      '남은 보관 자리가 부족합니다. 박스 수 또는 입고지를 확인하세요.',
    SPACE_PAUSED: '새 예약을 받지 않는 집하지입니다. 다른 입고지를 선택하세요.',
    SPACE_HOURS: '집하지 운영 시간 안으로 입고 마감을 정하세요.',
    DRIVER_DAILY_LIMIT: '오늘 받을 수 있는 건수를 모두 채웠습니다.',
  }))
    if (String(e).includes(code)) return new AppError(advice, 409);
}
