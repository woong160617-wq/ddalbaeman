# 외부 구성요소 고지와 브랜드 자산

확인일: 2026-09-07. 프로젝트의 원본 코드는 Apache-2.0, 외부 구성요소는 각각의 라이선스를 유지합니다. 제작자·권리자 표기는 박지웅 TENXTEN입니다. 전체 구성요소를 TENXTEN 소유 코드라고 표시하지 않습니다.

## 고지 보완

`@unpic/core@1.0.3`, `unpic@4.2.2`, `css-box-shadow@1.0.0-3`의 배포 패키지와 해당 버전의 상위 저장소에는 독립된 LICENSE 파일이 없습니다. 상위 프로젝트가 명시한 MIT 선언과 확인 가능한 저작권·작성자 정보를 보존하고, MIT 표준 허락·면책 조항을 별도 보충 고지로 첨부했습니다. 발견하지 못한 LICENSE 원본을 확보했다고 표시하거나 저작권 연도·권리자를 추측하여 만들지 않습니다.

각 출처는 `licenses/third-party/sources.json`에 버전, 고정 커밋 URL, 확인일 및 보충 문서의 성격과 함께 기록합니다. `THIRD_PARTY_NOTICES.txt`와 사이트의 `/legal/THIRD_PARTY_NOTICES.txt`에 동일하게 포함됩니다.

`npm run notices:generate`는 설치된 구성요소의 고지가 빠지면 실패하며, 기존 고지 파일을 덮어쓰지 않습니다. 이름이 copyright인 JavaScript·소스맵을 라이선스 문서로 잘못 취합하지 않습니다. 선택적인 다른 운영체제 패키지는 메타데이터만 기록될 수 있으므로 실제로 함께 재배포할 플랫폼에서 다시 검토해야 합니다.

## 배포 형태

공개 GitHub 저장소에는 설치된 라이브러리, 실행 바이너리, 운영 데이터가 포함되지 않습니다. 이후 Docker 이미지·설치 프로그램·라이브러리를 포함한 압축파일을 배포할 때에는 실제 포함 목록을 다시 조사해야 합니다. MPL 구성요소의 소스 제공 안내, LGPL 구성요소의 소스·교체/재링크 조건 등은 단순 라이선스 이름 나열만으로 충족되지 않을 수 있습니다. 기존 코드에 Apache-2.0 파일을 추가했다고 외부 구성요소의 조건이 없어지는 것은 아닙니다.

- [MIT 표준 라이선스](https://opensource.org/license/mit)
- [Mozilla MPL 2.0 FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)
- [GNU LGPL 3.0](https://www.gnu.org/licenses/lgpl)
- [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0.txt)

## 브랜드 자산

`public/favicon.svg`를 프로젝트에서 사용하던 `public/icon.svg`와 같은 소포 아이콘으로 통일했습니다. 기존의 별도 기본 파비콘은 더 이상 배포하지 않습니다. 이는 상표 등록이나 독점권 확보를 의미하지 않습니다. 아이콘에 관한 기록은 `licenses/assets.md`에서 관리합니다.

참고 문서의 운송사·제품명은 해당 권리자의 이름이며 제휴·공식 인증·상표 사용허락을 뜻하지 않습니다. 프로젝트에 등록 상표 표시나 새로운 화면 고정 의무를 추가하지 않았습니다.
