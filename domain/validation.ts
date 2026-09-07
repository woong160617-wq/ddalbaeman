export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function ensure(
  condition: unknown,
  message: string,
  status = 400,
): asserts condition {
  if (!condition) throw new AppError(message, status);
}
export function text(
  value: unknown,
  label: string,
  max = 200,
  required = true,
) {
  ensure(typeof value === 'string', `${label} 형식이 올바르지 않습니다.`);
  const result = value.trim();
  ensure(
    (!required || result.length > 0) && result.length <= max,
    `${label}: ${required ? '1' : '0'}~${max}자로 입력하세요.`,
  );
  return result;
}
export function number(
  value: unknown,
  label: string,
  min: number,
  max: number,
  integer = false,
) {
  ensure(
    typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!integer || Number.isInteger(value)),
    `${label}: ${min}~${max}${integer ? ' 사이의 정수' : ''}를 입력하세요.`,
  );
  return value;
}
export function date(value: unknown, label: string) {
  const result = text(value, label, 40);
  ensure(!Number.isNaN(Date.parse(result)), `${label}를 확인하세요.`);
  return new Date(result).toISOString();
}
export function phone(value: unknown) {
  const raw = text(value, '연락처', 30);
  const result = raw.replace(/[\s()-]/g, '');
  ensure(
    /^\+?[0-9]{7,15}$/.test(result),
    '연락처를 국가번호와 숫자로 입력하세요.',
  );
  return result;
}
export function uuid(value: unknown) {
  const result = text(value, '식별번호', 36);
  ensure(/^[a-f0-9-]{36}$/.test(result), '식별번호 형식이 올바르지 않습니다.');
  return result;
}
