# 로컬 설치 / Local setup

이 문서는 `0.1.0-beta` 개발·평가용 설치 안내입니다. **현재 인증은 OpenAI Sites의 신뢰된 로그인 게이트웨이에 의존합니다. 일반 서버에 코드를 복사하는 것만으로 안전한 운영용 인증이 생기지 않습니다.**

## 설치

Node.js 24와 npm, Git을 준비하고 소스를 내려받은 디렉터리에서 실행합니다. Windows PowerShell, macOS, Linux에서 같은 npm 명령을 사용합니다.

```sh
npm ci
npm run setup:local
npm run db:local
npm run dev
```

- `setup:local`은 `.env.example`을 `.env`로 복사합니다. 이미 있는 `.env`는 덮어쓰지 않습니다.
- `.env.example`의 `seedy@sites.test`는 로컬 가상 계정입니다. 실제 운영 계정이나 비밀번호가 아닙니다.
- 개발 서버가 출력한 Local 주소를 엽니다. 포트가 사용 중이면 출력된 다른 포트를 사용합니다.
- 최초 관리자 생성은 **로그인 이메일이 `BOOTSTRAP_OWNER_EMAIL`과 일치하고 가입 회원이 없는 경우**에만 가능합니다. 첫 방문자가 자동으로 관리자가 되지는 않습니다.
- 로컬 가상 로그인과 실제 사이트의 로그인·계정·자료는 서로 다릅니다.
- DB·파일은 `.wrangler/state` 아래에 저장됩니다. 이 디렉터리나 `.env`를 Git에 넣지 마세요.

빈 업무 공간에서만 명시적인 ‘예시 데이터로 체험’ 기능으로 가상 데이터를 넣을 수 있습니다. 실운영에는 새 데이터 저장소를 사용하세요.

```sh
npm run typecheck
npm run build
npm test
```

통합 테스트는 빌드된 Worker를 격리된 임시 D1·R2로 실행하며 운영 DB에 연결하지 않습니다. `npm run test:load`의 결과는 해당 시험 환경의 측정치이고 운영 서버 정원 보장이 아닙니다.

## 운영 환경으로 옮길 때

현재 서버는 `app/chatgpt-auth.ts`에서 Sites 게이트웨이가 검증한 `oai-authenticated-user-*` 헤더를 읽습니다. 이 구조는 **외부 요청의 같은 이름 헤더를 제거하고 검증된 신원만 주입하는 신뢰된 게이트웨이 뒤에서만** 유효합니다.

독립 서버에서는 OIDC 등 검증된 로그인 세션을 연결하고 서버가 사용자 신원을 검증하도록 인증 어댑터를 교체해야 합니다. 브라우저가 보낸 신원 헤더를 그대로 신뢰하거나 운영용 가상 로그인으로 대체하지 마세요. 이후 사용자·업체 간 권한 격리, 가입 승인, 로그아웃을 다시 검증해야 합니다. 이 독립 인증 연결은 현재 베타에 포함되지 않습니다.

배포에는 별도 D1(`DB`)·R2(`FILES`), 환경별 소유자 이메일, HTTPS, 백업·복구 운영이 필요합니다. 로컬 Wrangler 설정의 예시 ID는 운영 리소스가 아닙니다. 마이그레이션은 `drizzle/`의 기존 순서를 보존하고 새 버전을 추가합니다.

`npm run release:export`가 만든 소스는 기존 사이트의 `project_id`를 제거합니다. 새 소유자의 사이트와 리소스를 생성해 연결하세요. 운영 원본의 `.openai/hosting.json`을 다른 사람의 배포에 재사용하지 마세요.

## English

Use Node.js 24, npm and Git. Run the commands above from the source directory. `setup:local` copies the example environment without overwriting an existing `.env`. Apply local migrations and open the Local URL printed by the development server.

The example email is a **local synthetic Sites account**, not a production credential. An initial administrator is created only when the authenticated email matches `BOOTSTRAP_OWNER_EMAIL` and no memberships exist. Local D1/R2 state lives under `.wrangler/state` and is separate from production. Tests use isolated temporary storage.

**Production self-hosting is not turnkey.** The application currently consumes identity headers verified by the Sites gateway. An independent deployment must replace this adapter with verified server-side authentication, or use a trusted gateway that strips client-supplied identity headers before injecting verified identity. Never expose the existing header-based adapter directly to untrusted requests. Provision separate D1/R2 resources, HTTPS, owner configuration, and tested backups; preserve migration history. The source export removes the original Site ID so recipients must configure their own deployment.
