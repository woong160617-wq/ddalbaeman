# 박스 인계 대조 · 箱件交接核对 · Box handover check

[한국어](../README.md) · [简体中文](../README.zh.md) · [English](../README.en.md)

## 한국어

1. **기사**가 오늘의 운송에서 미인수 수량을 확인하고 오더 상세를 엽니다. 미인수 번호의 실물을 확인하면서 각 박스의 QR을 스캔합니다.
2. **창고**는 오더 정보 → 박스 인계 대조에서 새로고침을 누릅니다. 인수 후 미입고 번호 중 실제로 도착한 박스만 QR 입고 검수로 처리합니다. 나머지는 다음 차에 받을 수 있습니다.
3. **업주와 패킹 조회 권한이 있는 직원**은 전용 패킹에 적힌 입고분과 전체 총중량을 비교합니다. 접수 대비 차이는 패킹 전체에서 접수 중량을 뺀 값입니다. 1g을 초과하면 표시하며 운임은 유지됩니다.

예를 들어 접수 3.4kg, 패킹 1번 1.3kg과 2번 2.2kg 중 2번만 인수·입고했다면 미인수는 1번입니다. 입고분은 2.2kg, 전체는 3.5kg, 차이는 +0.1kg입니다. 혼합 박스도 한 번만 셉니다.

오프라인 작업은 동기화가 끝난 뒤 새로고침하세요. 기록이 맞지 않으면 박스와 처리 이력을 확인하고 이상 접수를 이용하세요. 입고 완료 이후 수취인 서명은 배송 추적에서 별도로 확인합니다.

## 简体中文

1. **司机**在今日运输中查看待揽收数量，打开订单详情。按箱号核对实物，逐箱扫码揽收。
2. **仓库**在订单信息的箱件交接核对中点击刷新。只扫描已揽收且实际到仓的箱件，其余箱件可分批入库。
3. **货主及有装箱单查看权限的员工**可核对装箱单上的已入库重量和总毛重。差额按装箱单总毛重减去接单重量计算，绝对值超过 1 克时显示，运费不变。

例如接单重量 3.4 kg，1 号箱 1.3 kg，2 号箱 2.2 kg。若只揽收并入库了 2 号箱，1 号箱仍待揽收。已入库 2.2 kg，总计 3.5 kg，差额 +0.1 kg。混装箱只计算一次。

离线操作请在同步后刷新。记录不符时请核对实物与操作记录并登记异常。入库后请在配送跟踪中另行确认收件人签收情况。

## English

1. **Drivers** can see the pickup count under Today’s deliveries. Open Order details and check each physical box against the pending numbers before scanning its QR code.
2. **Warehouse staff** can refresh Box handover check under Order information. Scan only boxes already picked up and physically present. The rest can arrive in later batches.
3. **Merchants and staff with packing access** can compare the received and total gross weights from the current packing list. The difference is the full packing weight minus the booked weight. Differences over 1 g in either direction are shown without changing freight charges.

For a 3.4 kg booking with box 1 at 1.3 kg and box 2 at 2.2 kg, picking up and receiving only box 2 leaves box 1 awaiting pickup. The panel shows 2.2 kg received out of 3.5 kg and a +0.1 kg difference. Mixed boxes count once.

Refresh after offline scans sync. If records disagree, check the boxes and event history and report the issue. Check delivery tracking separately for the recipient’s signature.
