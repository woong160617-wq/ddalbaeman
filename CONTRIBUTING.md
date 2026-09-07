# 기여 안내 / Contributing

제작자: 박지웅 TENXTEN. 기여하는 원본 코드도 프로젝트의 Apache-2.0 조건으로 제출합니다. 타인의 코드·이미지·양식을 추가한다면 재배포 권한과 기존 고지를 확인하고 출처를 함께 기록하세요.

- 기능은 `features/`, `domain/`, `server/services/`의 해당 파트에 나눕니다. 메인에서는 조립합니다.
- 새 화면 문구는 `domain/i18n/`의 7개 언어팩에 모두 추가합니다. 고객명·주소·원본 문서는 임의 번역하지 않습니다.
- 기존 마이그레이션을 고치거나 운영 자료를 커밋하지 않습니다. DB 변경은 새 마이그레이션으로 추가합니다.
- 수정한 업무의 서버 권한과 오류 처리를 확인합니다. 재현 가능한 오류 수정에는 적절한 회귀 검증을 포함합니다.
- `npm run typecheck`, `npm run build`, `npm test`를 실행합니다. 기기 시험을 하지 않았다면 완료했다고 적지 않습니다.
- 변경 목적·사용자에게 달라지는 동작·실행한 검증을 PR에 적습니다. 운송장·전화·주소·서명·인증 정보 대신 가상 데이터를 사용합니다.

보안 취약점은 공개 이슈에 상세 재현 자료를 올리기 전에 [SECURITY.md](SECURITY.md)를 확인하세요.

## English

Submit original contributions under Apache-2.0. Preserve third-party notices and confirm redistribution rights. Keep business modules separate, update all seven language packs for new UI text, and add migrations rather than changing historical ones. Include relevant authorization/error handling checks, then run type checking, a production build and the existing test suite. Describe the behavior change and validation in your PR. Use synthetic data; never attach real waybills, phone numbers, addresses, signatures or credentials. Follow the security reporting guidance for vulnerabilities.
