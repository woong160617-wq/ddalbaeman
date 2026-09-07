'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import { Download, WifiOff, Smartphone } from 'lucide-react';
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: string;
  }>;
};
export function InstallApp({ role }: { role: 'driver' | 'merchant' }) {
  const { t: tr } = useAppLocale();
  const [prompt, setPrompt] = useState<InstallEvent | null>(null),
    [installed, setInstalled] = useState(false),
    [offline, setOffline] = useState(false),
    [help, setHelp] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const mode = matchMedia('(display-mode: standalone)');
    const check = () =>
      setInstalled(
        mode.matches ||
          !!(
            navigator as Navigator & {
              standalone?: boolean;
            }
          ).standalone,
      );
    const connection = () => setOffline(!navigator.onLine);
    const install = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    check();
    connection();
    mode.addEventListener('change', check);
    window.addEventListener('beforeinstallprompt', install);
    window.addEventListener('appinstalled', check);
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    if ('serviceWorker' in navigator)
      navigator.serviceWorker
        .register('/service-worker.js', { scope: '/' })
        .catch(() => setError('앱 연결 준비에 실패했습니다. 새로고침하세요.'));
    return () => {
      mode.removeEventListener('change', check);
      window.removeEventListener('beforeinstallprompt', install);
      window.removeEventListener('appinstalled', check);
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
    };
  }, []);
  return (
    <>
      {offline && (
        <div className="mobile-offline" role="alert">
          <WifiOff size={20} />
          {tr(
            '인터넷 연결이 끊겼습니다. 스캔은 기기에 전송 대기할 수 있습니다. 오더 접수·서명·정산은 연결 후 진행하세요.',
          )}
        </div>
      )}
      {!installed && (
        <div className="install-app">
          <Smartphone size={19} />
          <span>
            {role === 'driver' ? tr('기사 업무') : tr('업주')}
            {tr('앱')}
          </span>
          <button
            onClick={async () => {
              setError('');
              if (prompt) {
                try {
                  await prompt.prompt();
                  await prompt.userChoice;
                  setPrompt(null);
                } catch {
                  setHelp(true);
                }
              } else setHelp((v) => !v);
            }}
          >
            <Download size={16} />
            {tr('홈 화면 설치')}
          </button>
        </div>
      )}
      {help && !installed && (
        <p className="install-help">
          {tr(
            '휴대폰 기본 브라우저에서 여세요. Android는 브라우저 메뉴의 ‘앱 설치’ 또는 ‘홈 화면에 추가’, iPhone은 Safari 공유 메뉴의 ‘홈 화면에 추가’를 선택하세요. 설치 후에도 로그인이 필요합니다.',
          )}
        </p>
      )}
      {error && <output className="install-help">{tr(error)}</output>}
    </>
  );
}
