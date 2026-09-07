// Human-readable review of every submitted term, including nested tariff/weight rules.
const labels: Record<string, string> = {
  merchant: '업주',
  driver: '기사',
  merchantUnit: '업주 산출 단위',
  driverUnit: '기사 산출 단위',
  merchantRate: '업주 단가',
  driverRate: '기사 단가',
  currency: '통화',
  weightRules: '중량 기준',
  tariffRules: '할증 기준',
  tiers: '구간',
  unitPrice: '단가',
  min: '이상',
  max: '미만',
  unit: '단위',
  validFrom: '적용 시작',
  validUntil: '적용 종료',
  active: '사용',
  merchantId: '화주',
  title: '계약명',
  minimumCharge: '최소 운임',
  fuelPercent: '유류할증률',
  fuelStart: '할증 시작',
  fuelEnd: '할증 종료',
  dimensionalDivisor: '부피중량 제수',
  roundingStep: '중량 올림 단위',
  minimumWeight: '최소 중량',
  basis: '산정 기준',
  from: '시작',
  to: '종료',
  price: '가격',
};
export function describeTerms(data: Record<string, unknown>): string {
  function lines(v: unknown, prefix: string): string[] {
    if (v && typeof v === 'object')
      return Object.entries(v)
        .filter(
          ([k]) =>
            ![
              'requestId',
              'revision',
              'flightRevision',
              'approvalContractId',
            ].includes(k),
        )
        .flatMap(([k, x]) =>
          lines(x, prefix ? prefix + ' / ' + (labels[k] || k) : labels[k] || k),
        );
    return [
      prefix +
        ': ' +
        (v === true ? '사용' : v === false ? '중지' : typeof v==='string'||typeof v==='number' ? String(v) : '—'),
    ];
  }
  return lines(data, '').join('\n');
}
