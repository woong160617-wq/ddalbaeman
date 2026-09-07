# 파트별 구조와 확장 지점

`WorkspaceApp`은 데이터를 읽고 현재 업무 화면을 선택합니다. 주문 접수·스캔·배차·파일 처리를 직접 구현하지 않고 각 기능 컴포넌트에 맡깁니다. API 경로도 입력·응답과 서비스 호출만 담당합니다.

```text
app/page + app/[role]/page
  → features/workspace (조립)
      → dashboard / orders / merchant / admin / qr / billing / registration
          → lib/api → app/api
              → server/auth + server/services
                  → server/db → D1 / R2
```

## 상태 전이

```text
pending → assigned → picked_up → arrived → received
              ↓             ↓         ↓
              └───────── issue ────────┘
                           ↓ 관리자 조치
                     직전 상태로 복귀

pending / assigned (인수 0박스) → cancelled
```

입고 검수는 해당 박스의 인수 스캔이 있으면 `assigned` 상태부터 박스별로 시작할 수 있습니다. 모든 박스 입고 후에만 오더를 `received`로 바꿉니다. `arrived`는 기사의 도착 신고이며 최종 입고 확정은 관리자의 박스 검수로만 수행합니다. 인수 전에는 관리자가 재배차할 수 있습니다.

## 데이터 일관성

- 배차/상태 변경: `lastMutation`으로 동시 변경을 감지하고 조건부 UPDATE와 감사 이벤트 INSERT를 D1 batch로 처리합니다. 자동 배차도 같은 조건부 갱신을 사용합니다.
- 기사 적재량: 완료·취소를 제외한 배차/운송/입고 대기/이상 건의 박스 합계로 검사합니다.
- 스캔: `(orderId, stage, parcel)` 고유 인덱스로 중복을 막습니다. 스캔 삽입, 이벤트, 수량 재계산, 완료 상태 변경을 한 batch로 실행합니다.
- 접수 재시도: 요청별 UUID를 PK로 사용해 같은 접수 요청을 다시 보내도 오더가 중복되지 않습니다.
- 주문의 고객·픽업 정보는 접수 시 복사해 이후 고객 정보 변경과 독립적으로 보존합니다.
- 한국·중국 입고지의 시간은 UTC로 저장하고 각 입고지 시간대로 표시합니다. 운송비는 `currency`와 원/펀 단위의 정수 `fee`로 저장합니다. 통화가 다른 금액을 그대로 합산하거나 자동 환산하지 않습니다.
- R2 파일과 D1 메타데이터는 별도 시스템입니다. 파일 저장 후 메타데이터 실패 시 해당 R2 객체를 삭제합니다. 운영 환경에서는 주기적인 미참조 파일 정리 작업을 추가할 수 있습니다.
- 항편 이월: `order_flights`는 불변 원접수 가격/계약, `order_routes`는 변경된 현재 운송항편과 최초 정산 마감, `shipment_flights`는 두 테이블에서 현재 운송항편을 선택하는 뷰입니다. 운송·패킹·마스터·공문과 현재 손익은 뷰를, 가격/계약은 원접수를 사용합니다. 콘솔 활성 편성은 오더별 고유 키이며 이월은 편성 해제·현재 경로·마감·이력·공문을 원자적으로 처리합니다. [콘솔·이월 규칙](consols-and-rollover.md)을 읽고 분할 화물에 확장하세요.

## 확장할 때

- 택배사 연동은 `server/integrations/<carrier>`에 새 어댑터를 두고 주문 서비스에서 호출하세요. 기존 QR과 내부 오더번호를 외부 운송장번호와 분리하세요.
- 정산은 `domain/billing.ts`, `db/billing-schema.ts`, `server/services/billing`, `features/billing`에 구현되어 있습니다. 요율·환불·결제사업자 연동은 이 구조 위에 새 파트로 확장하세요. 자세한 일관성 규칙은 [정산 문서](billing.md)를 확인하세요.
- 공급처 원가는 `domain/costs`, `db/cost-schema.ts`, `server/services/costs`, `features/costs`로 분리합니다. 현재 배부 포인터와 불변 배부 이력, 조건부 지급, 통화별 손익을 사용하며 화주/기사에게 원가를 노출하지 않습니다. [원가 규칙](supplier-costs.md)을 읽고 콘솔·항편 이동에 연결하세요.
- 실시간 배차는 기존 조건부 배차 서비스 위에 큐/알림을 붙이세요. 현재는 관리자 자동 배차 버튼 또는 기사의 직접 배차 방식입니다.
- 다수 특송사에 서비스로 판매하려면 tenant 테이블·소속 키·전체 쿼리의 tenant 검사와 독립 관리자 권한을 추가하세요. 현재는 하나의 운영 워크스페이스 안에 여러 출고 업체·입고지를 두는 구조입니다.
- 외부 공개 로그인은 호스팅 플랫폼의 인증·접근 정책과 함께 설계하세요. 클라이언트가 전송한 역할/계정 헤더는 운영 서버가 신뢰하면 안 됩니다. 현재 Sites dispatcher의 신뢰된 인증 헤더만 사용합니다.

## 검증

`tests/integration.mjs`는 빌드된 실제 Worker에 서로 다른 인증 사용자를 설정한 요청을 보냅니다. 외부 운영 사이트의 인증을 우회하는 방식이 아니라, dispatcher 역할을 하는 격리된 로컬 테스트입니다. 생산 DB는 사용하지 않습니다.

검증 대상: 첫 관리자/가입 차단, 단일 사용 초대, 교차 업체 접근, 권한 위조, 원본 파일 다운로드 제한, 2명의 동시 배차, 적재량, 중복 QR, 수량, 잘못된 입고지, 이상·복귀·입고 전이, CSV 수식 처리, 한국/중국 시간, 생성 QR 디코딩.

## 분할 화물과 운영 모듈 (9/6)

- `features/parcels` + `server/services/parcels`: 박스별 잔량과 수취 기록. 수취별 서명은 R2, 수취-박스 고유 연결은 D1에 원자적으로 저장합니다.
- `features/monitor` + `server/services/monitor`: 조건 검사·경고 상태·확인·해결 이력. 화면 열림 중 주기 실행이며 서버 cron은 미설정입니다.
- `features/offline` + `public/queue-store.js`: 계정별 IndexedDB 큐. API 응답의 성공 여부를 확인한 뒤 완료, 서명과 정산은 온라인 전용입니다. 서비스 워커는 정적 오프라인 셸과 번역만 캐시합니다.
- `features/bulk` + `server/services/bulk`: 파일 검증·미리보기·확정 분리. `prepareOrder`를 공유하고 참조번호 및 조건부 SQL로 이중 접수를 차단합니다.
- `features/i18n` + `domain/i18n`: 언어 선택·문구·검증 템플릿. 고객 데이터나 권한에는 언어를 적용하지 않습니다. 정적 오프라인 번역은 빌드 때 같은 사전에서 생성합니다.
- `features/claims` + `server/services/claims`: 주문 권한을 재사용한 증빙·담당·기한·처리/보상 이력. 실제 송금 및 원장 조정은 실행하지 않습니다.

[사용법과 한계](operations-5-10.md)를 확인하세요. 새 DB 테이블은 0014 마이그레이션에 추가하며 기존 운영 마이그레이션을 변경하지 않습니다.
