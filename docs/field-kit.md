# 첫 현장 준비 · 现场准备 · Field equipment

| 먼저 할 일 | 시작 장비 | 물량이 늘면 확인할 규격 |
| --- | --- | --- |
| 주문 접수와 직원 계정 | 혼자 체험하려면 Windows x64 PC. 휴대폰과 같이 쓰려면 로그인과 저장소가 연결된 서버 | [서버 설치 안내](local-setup.md). PC 체험판은 한 사용자 전용 |
| QR 인수·입고 | 카메라가 있는 휴대폰 또는 QR 사진 | QR을 읽는 **2D 스캐너**. USB나 Bluetooth 키보드 모드에서 스캔 문자열 뒤에 Enter를 붙이는 설정 |
| 박스 무게 | 표시값을 직접 입력할 수 있는 저울 | 연속 출력되는 직렬 ASCII 또는 BLE 알림. 최대 무게, 최소 눈금, 영점, 단위, 연결 규격, 표본 문자열을 판매처에 확인 |
| 크기·부피 | 줄자, 상자별 가로·세로·높이 기록 | 패킹 양식은 cm, 중량은 kg. 실제 측정값으로 검토 |
| QR 라벨 | 일반 프린터로 시험 출력 후 부착 | 지원 라벨 80×130 또는 100×150mm. 직접 ZPL 출력은 203dpi 및 통신 규격 확인 |
| 백업 | 별도 보관 디스크 | PC 프로그램 종료 후 Backup.cmd 실행. 다른 디스크에 복사하고 시험 복원 |

### 스캐너와 자동 계근

1. 스캐너를 키보드 모드로 두고 **QR 코드 또는 QR 링크 직접 입력**을 선택합니다. 딸배맨 QR을 한 번 읽고 박스 번호가 일치하는지 확인하세요. 일반 상품 바코드와 택배사 전용 1D 번호는 딸배맨 박스 QR을 대신할 수 없습니다.
2. 관리자 장비 메뉴에서 저울을 등록합니다. 제조사 문서에 맞춰 직렬 포트 전송 속도 또는 BLE 서비스·특성 UUID와 단위를 정합니다. 장비가 ASCII 한 줄씩 LF로 끝내는지 확인하세요. [장비 규격과 수동 대안](hardware-profiles.md)을 참고하세요.
3. 접수 전체 양식 또는 실측 정정에서 **전자저울 · 계근값 적용 → 연결 후 자동 계근 → 저울 연결**을 선택합니다. 빈 저울이 0을 보일 때 박스를 올립니다. 한 번에 한 박스를 올리고 기기와 화면의 kg 값을 대조한 뒤 확인합니다.
4. 자동 모드는 설정 단위에 맞는 0 다음에 같은 양수 값 3개를 기다립니다. 상태 출력 방식은 `ST,GS,0.000 kg` 다음에 `ST,GS,1.240 kg`이 세 번 오는 식입니다. 불안정·순중량·다른 단위는 자동 적용하지 않습니다. 상태 표시 없는 일반 숫자형에서는 연속 일치만 확인할 수 있습니다. 담당자가 저울 안정 표시와 값을 확인해 기록해야 합니다.
5. 자동 모드는 한 번 읽은 뒤 연결을 닫습니다. 다음 박스는 저울을 비우고 다시 연결합니다. 시간이 초과되면 수동 읽기나 직접 입력을 사용하세요. 실물 기종별 호환성은 확인 전입니다.

### 기사 위치 공유

- 기사가 본인 계정으로 박스를 인수한 뒤 대상 운송장 옆의 **위치 공유 동의**를 누르고 브라우저 권한을 허용해야 합니다. 동의하지 않아도 인수와 배송이 가능합니다. 앱이 열린 동안 주문별로 공유합니다.
- 관리자·업무 총괄·배차 담당자가 운영 현황이나 주문 목록의 **기사 위치 확인**에서 최근 시각과 대략적인 좌표를 확인합니다. 좌표를 누르면 외부 지도에 해당 위치를 전달합니다. 고객 공개 조회에는 표시되지 않습니다.
- 위치를 소수점 세 자리로 반올림해 최신 한 지점만 보관합니다. 정상 응답 후 약 12초 간격으로 요청하고 조회 화면은 약 7초 간격으로 확인합니다. 수신 시점과 위치 측정 시각 중 이른 시각부터 45초가 지나면 표시하지 않습니다. 만료 행은 다음 위치 조회 때 정리됩니다.
- **공유 중지**, 화면 숨김, 연결 끊김으로 수집을 멈춥니다. 통신 장애로 중지 요청이 도착하지 않으면 만료 전까지 최근 좌표가 보일 수 있습니다. 해당 기사의 보유 박스가 모두 입고되거나 담당자가 바뀌거나 도착 처리되면 종료됩니다. 탭을 다시 열어도 자동 재개되지 않습니다.
- 실외 휴대폰과 저울에서 현장 시험이 필요합니다. 브라우저의 [위치 권한](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition), [Web Serial](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API)과 [Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)를 확인하세요. 현장용 서버는 HTTPS로 구성합니다.

### 简体中文

先用手机摄像头、普通打印机、卷尺和手动输入的电子秤试单。选购扫码枪时确认支持二维码、键盘模式和回车后缀。自动称重需要连续输出的串口或 BLE 电子秤。勾选连接后自动称重，空秤归零后放上包裹，连续三次读数相同后与秤面核对，确认后才记录。每箱重新连接。标签可选 80×130 或 100×150 毫米。

司机本人扫码揽收后，可按订单选择是否共享大致位置。拒绝共享不影响配送。仅管理员、主管和调度员可查看最新位置。隐藏页面或断网后停止采集，超过 45 秒的坐标不再显示。点击地图链接会向外部地图服务传递该坐标。

### English

Start with a camera phone, a printer, a tape measure and manual scale entry. Choose a 2D QR scanner with keyboard mode and an Enter suffix. Auto weighing needs a serial or BLE scale with continuous line output. Connect an empty scale, wait for zero, then load one parcel. Check the three matching readings against the display and confirm before recording. Reconnect for the next parcel. Supported label sizes are 80×130 and 100×150 mm.

Drivers can opt in per order after their own pickup scan. Declining location access does not block delivery. Only owners, supervisors and dispatchers can view the latest approximate position. Hiding the app or losing connectivity stops collection. Positions expire within 45 seconds. Opening a map link shares those coordinates with an external map provider.
