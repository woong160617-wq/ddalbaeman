'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Choice, Feedback, Field } from '@/components/shared/controls';
import {
  countries,
  signupRoles,
  type Registration,
} from '@/domain/registration';
import type { Role } from '@/domain/types';
import { post, message } from '@/lib/api';
export function SignupForm({
  email,
  initial,
  initialRole = 'merchant',
  onSubmitted,
}: {
  email: string;
  initial: Registration | null;
  initialRole?: Role;
  onSubmitted: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [role, setRole] = useState<Role>(initial?.role || initialRole),
    [name, setName] = useState(initial?.name || ''),
    [company, setCompany] = useState(initial?.company || ''),
    [country, setCountry] = useState(initial?.country || 'KR');
  const [phone, setPhone] = useState(initial?.phone || ''),
    [address, setAddress] = useState(initial?.address || ''),
    [businessNumber, setBusinessNumber] = useState(
      initial?.businessNumber || '',
    ),
    [vehicle, setVehicle] = useState(initial?.vehicle || ''),
    [note, setNote] = useState(initial?.note || '');
  const [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      className="signup-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await post('/api/registration', {
            role,
            name,
            company,
            country,
            phone,
            address,
            businessNumber,
            vehicle,
            note,
            consent,
          });
          onSubmitted();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <div className="form-grid">
          <Field label={tr('가입 유형')}>
            <Choice
              label={tr('가입 유형')}
              value={role}
              onChange={(v) => setRole(v as Role)}
              items={signupRoles}
            />
          </Field>
          <Field label={tr('국가')}>
            <Choice
              label={tr('활동 국가')}
              value={country}
              onChange={setCountry}
              items={countries}
            />
          </Field>
          <Field label={tr('이름 / 담당자명 *')}>
            <input
              required
              maxLength={100}
              value={name}
              autoComplete="name"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={tr('인증된 이메일')}>
            <input value={email} readOnly autoComplete="email" />
          </Field>
          <Field
            label={tr('업체명 {0}', {
              '0': role === 'merchant' ? '*' : tr('(선택)'),
            })}
          >
            <input
              required={role === 'merchant'}
              maxLength={150}
              value={company}
              autoComplete="organization"
              onChange={(e) => setCompany(e.target.value)}
            />
          </Field>
          <Field label={tr('연락처 *')}>
            <input
              type="tel"
              required
              maxLength={30}
              placeholder={tr('+82 / +86 국가번호 포함 가능')}
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Field label={tr('주소 / 활동 지역 *')}>
            <input
              required
              maxLength={400}
              value={address}
              autoComplete="street-address"
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>
          {role === 'driver' ? (
            <Field label={tr('차량 종류·번호 *')}>
              <input
                required
                maxLength={100}
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                placeholder={tr('1톤 화물차 · 12가3456')}
              />
            </Field>
          ) : (
            <Field label={tr('사업자 식별번호 (선택)')}>
              <input
                maxLength={50}
                value={businessNumber}
                onChange={(e) => setBusinessNumber(e.target.value)}
                placeholder={tr('사업자등록번호 / 통일사회신용코드')}
              />
            </Field>
          )}
        </div>
        <Field label={tr('가입 메모 (선택)')}>
          <textarea
            maxLength={500}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              role === 'admin'
                ? tr('담당 업무와 관리 권한이 필요한 이유')
                : tr('주요 출고 지역, 물량 또는 운행 시간')
            }
          />
        </Field>
        {role === 'admin' && (
          <p className="registration-notice">
            {tr(
              '관리자 가입은 기존 관리자의 별도 승인이 필요합니다. 신청만으로 관리 권한이 생기지 않습니다.',
            )}
          </p>
        )}
        <label className="signup-consent" htmlFor="signup-consent">
          <Checkbox
            id="signup-consent"
            checked={consent}
            onCheckedChange={(v) => setConsent(v === true)}
            aria-label={tr('가입 정보 운영 관리 동의')}
          />
          <span>
            {tr(
              '이름·연락처·업체·차량 정보를 가입 심사, 배차·운송 및 정산 업무에 사용하는 데 동의합니다. *',
            )}
          </span>
        </label>
        <Feedback error={tr(error)} />
        <button className="btn primary" disabled={busy || !consent}>
          {busy
            ? tr('신청 중…')
            : initial
              ? tr('수정하여 다시 신청')
              : tr('회원가입 신청')}
        </button>
      </fieldset>
    </form>
  );
}
