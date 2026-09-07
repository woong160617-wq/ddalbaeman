import { getChatGPTUser } from '@/app/chatgpt-auth';
import { SignupPortal } from '@/features/registration/signup-portal';
import type { Role } from '@/domain/types';
import { LocalizedText } from '@/features/i18n/text';
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const value = (await searchParams).role,
    role: Role = value === 'driver' || value === 'admin' ? value : 'merchant';
  if (!(await getChatGPTUser()))
    return (
      <main className="registration-page">
        <div className="registration-card">
          <p className="eyebrow">
            <LocalizedText value="회원가입" />
          </p>
          <h1>
            <LocalizedText value="회원가입을 시작하세요." />
          </h1>
          <p>
            <LocalizedText value="로그인으로 이메일을 확인한 뒤 화주·기사·관리자 가입 신청서를 작성합니다." />
          </p>
          <a
            className="btn primary"
            target="_top"
            href={`/signin-with-chatgpt?return_to=${encodeURIComponent('/signup?role=' + role)}`}
          >
            <LocalizedText value="로그인하고 회원가입" />
          </a>
        </div>
      </main>
    );
  return <SignupPortal initialRole={role} />;
}
