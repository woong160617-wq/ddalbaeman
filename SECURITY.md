# 보안 안내 / Security

현재 지원 대상은 개발 중인 `0.1.0-beta`입니다. 외부 보안 감사 또는 운영 보안 인증을 완료한 제품으로 표시하지 않습니다.

현재 인증은 Sites의 검증된 게이트웨이에 의존합니다. 독립 배포 전 [인증 경계](docs/local-setup.md)를 확인하세요. GitHub 소스 공개가 운영 사이트의 접근 허용을 의미하지 않습니다.

## 취약점 제보

공개 저장소가 생성되면 저장소의 **Security → Report a vulnerability** 기능이 활성화됐는지 확인하고, 가능하면 해당 비공개 경로를 사용하세요. 현재 저장소 주소와 별도 보안 이메일은 아직 정해지지 않았습니다. 비공개 경로가 없다면 공개 이슈에는 비공개 연락 경로 요청만 남기고, 공격 코드·비밀키·고객 자료는 게시하지 마세요.

비공개 제보에는 버전, 영향받는 기능, 가상 자료로 재현한 단계, 기대 동작과 실제 동작을 포함합니다. 응답 시간이나 수정 기한은 아직 보장하지 않습니다.

## English

The current supported development line is `0.1.0-beta`. No external security audit or production certification is claimed. Authentication requires a trusted Sites gateway or a separately implemented, verified authentication adapter.

Once a public repository exists, use **Security → Report a vulnerability** if enabled. A repository URL and dedicated security email have not yet been configured. If no private channel is available, request one without publicly disclosing exploit details, credentials or customer data. A private report should include the version, affected feature and reproduction using synthetic data. No response-time SLA has been established.
