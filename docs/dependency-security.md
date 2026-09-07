# 공개 준비 중 발견한 의존성 보안 권고 처리

확인일: 2026-09-07.

공개용 소스를 별도 디렉터리에 설치하는 과정에서 `npm audit`이 **14개 취약 의존성 항목(높음 8, 중간 6)**을 보고했습니다. 항목 수에는 동일한 원인에 영향받는 상위 패키지도 포함되며 독립 취약점 개수와 같지 않습니다.

공식 보안 권고와 npm의 버전·의존성 정보를 확인하고 다음 범위를 갱신했습니다.

| 구성요소                         | 적용 버전              | 목적                                          |
| -------------------------------- | ---------------------- | --------------------------------------------- |
| React·React DOM·RSC              | 19.2.8                 | 서버 함수의 서비스 거부 권고 대응             |
| Vinext                           | 1.0.0-beta.9           | 취약한 image-size 의존 경로 제거              |
| Vite                             | 8.2.2                  | Windows 개발 서버 파일 접근 관련 보안 수정    |
| RSC 플러그인                     | 0.5.34                 | 갱신한 Vinext의 호환 peer 버전                |
| Cloudflare Vite 플러그인         | 1.54.4                 | 수정된 HTTP·WebSocket·이미지 처리 개발 의존성 |
| Wrangler·Workers 타입            | 4.129.0 / 5.20260903.1 | Cloudflare 도구의 호환 버전                   |
| Drizzle의 구형 로더 내부 esbuild | 0.25.12                | 취약한 0.18.x 개발 서버 의존성 교체           |

`npm audit fix --force`가 제안한 Drizzle Kit 다운그레이드는 적용하지 않았습니다. DB 도구 버전과 기존 마이그레이션을 유지하고 `@esbuild-kit/core-utils`의 esbuild만 범위를 좁혀 override했습니다. 새 Cloudflare 도구가 사용하는 로컬 에뮬레이터 Miniflare 5는 upstream의 alpha 표기 버전입니다. 앱을 정식 운영 인증 제품으로 표시하지 않으며 실제 운영 저장소를 이 에뮬레이터로 대체하지 않습니다.

변경 후 같은 잠금 파일을 대상으로 한 `npm audit` 결과는 **0건**입니다. 이는 검사 시점의 알려진 의존성 권고 결과이며 코드 전체의 무취약성·외부 보안 감사 완료를 의미하지 않습니다. GitHub 검증 워크플로에도 높은 심각도 이상의 의존성 권고가 있으면 실패하는 단계를 추가했습니다.

공식 근거: [React 서버 함수 권고](https://github.com/react/react/security/advisories/GHSA-wx67-qw84-cm4g), [image-size 권고](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr), [Vite Windows 파일 접근 권고](https://github.com/advisories/GHSA-fx2h-pf6j-xcff), [esbuild 개발 서버 권고](https://github.com/advisories/GHSA-67mh-4wv8-2f99).
