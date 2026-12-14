# 로봇 배송 연습 · 机器人配送模拟 · Robot delivery simulator

[한국어](#한국어) · [简体中文](#简体中文) · [English](#english) · [처음 사용하기 / 快速开始 / Start here](start.md)

## 한국어

**화면에서만 운행합니다.** 박스 두 개가 준비된 가상 주문으로 시작하세요. 모의운행과 조작 기록은 별도로 저장되며 실제 장비에 명령을 보내지 않습니다.

1. 관리자나 배차 담당자로 **로봇 모의운행**을 엽니다. 가상 주문과 정상 운행을 선택하고 **로봇 자동 배차**를 누릅니다.
2. 박스 수와 무게에 맞는 빈 로봇이 선택됩니다. 1번, 2번 박스의 **적재 확인**을 누릅니다. 마지막 박스를 확인하면 출발합니다.
3. 도착하면 화면의 연습용 번호 6자리를 90초 안에 입력하고 **인계 확인**을 누릅니다. 번호를 세 번 틀리거나 시간이 지나면 멈춥니다. 이 번호는 실제 수취 증빙으로 사용할 수 없습니다.

| 운행 상황 | 출발 후 화면에서 확인할 내용 |
| --- | --- |
| 정상 운행 | 약 15초 후 도착 |
| 일시 지연 | 5초에 멈추고 4초 뒤 자동 재개, 약 19초 후 도착 |
| 경로 차단 | 6초에 40% 지점에서 중지 |
| 통신 끊김 | 5초부터 재연결을 기다리다가 10초에 중지 |

멈추면 이유를 읽고 **다시 진행**, **로봇 교체**, **사람에게 전환** 중 하나를 선택하세요. 교체하면 새 로봇에 박스를 다시 확인합니다. 손으로 직접 멈추려면 이동 중 **일시 중지**를 누릅니다. 연습을 끝내려면 **모의운행 취소**를 선택합니다.

배차 대기 주문을 선택해도 주문 번호와 물량만 연습에 사용합니다. 원본이 변경되면 상태를 갱신할 때 해당 연습이 끝납니다. **사람에게 전환**은 모의운행을 종료합니다. 실제 기사에게 맡기려면 **실제 업무 · 오더 상세**에서 주문 번호를 다시 확인한 뒤 별도로 배차하세요. 모의운행은 주문 상태, QR 인수·입고, 집하지 예약과 정산을 바꾸지 않습니다.

## 简体中文

**仅供模拟练习。** 管理员或调度员打开 **机器人配送模拟**。保留默认的两箱模拟订单和正常运行，点击 **自动分配机器人**。系统按箱数和重量选择空闲机器人。逐箱点击 **确认装载**，最后一箱确认后自动出发。

- 正常运行约 15 秒到达。临时延迟时，第 5 秒暂停，4 秒后自动恢复，约 19 秒到达。
- 路线受阻时，第 6 秒停在 40%。通信中断时，第 5 秒开始等待重连，第 10 秒停止。查看原因后可继续运行、更换机器人并重新确认装载，或转人工处理。
- 到达后 90 秒内输入屏幕显示的 6 位练习码，点击 **确认交接**。输错三次或超时会停止。练习码不能作为实际签收凭证。

可以选择待派订单，模拟时只使用订单编号和货量。原订单变更后，刷新状态会结束该次模拟。**转人工处理** 只结束模拟。确认打开正式订单后，需在详情页另行给司机派单。系统单独保存模拟记录，不控制实体设备，也不更改订单、扫码记录、场地预约或对账数据。

## English

**Practice only.** As an administrator or dispatcher, open **Robot delivery simulator**. Keep the sample order with two boxes and the normal trip, then select **Auto-assign a robot**. The simulator selects an available unit by box count and weight. Select **Confirm loading** once per box. The trip starts after the last box.

- A normal trip takes about 15 seconds. A temporary delay pauses the trip for four seconds at the five-second mark, with arrival at about 19 seconds.
- A blocked route stops at 40% after six seconds. A lost connection triggers a wait at five seconds and a stop at ten seconds. Check the reason, then resume, switch robots and reload, or hand over to a person.
- On arrival, enter the six digits shown within 90 seconds and select **Confirm handover**. Three incorrect entries or a timeout stop the run. This code cannot serve as proof of delivery.

An optional pending order supplies a reference and cargo quantities. A change to the original ends the simulation on refresh. **Hand over to a person** ends the simulation. Confirm that you want to open the live order, then assign a driver separately in its details. The simulator stores separate logs. It sends no device commands and leaves orders, scans, reservations and billing untouched.

## 운영 메모 · 部署说明 · Deployment notes

| 한국어 | 简体中文 | English |
| --- | --- | --- |
| 서버를 백업하고 미적용 변경을 0028까지 순서대로 반영합니다. | 先备份服务器，按顺序执行未应用的迁移至 0028。 | Back up the server and apply pending migrations through 0028 in order. |
| 화면을 다시 열면 서버의 경과 시간으로 상태를 계산합니다. | 重新打开页面后根据服务器经过的时间更新状态。 | Reopening the page catches up using elapsed server time. |
| 실제 장비 연결과 현장 시험은 남아 있습니다. | 尚未连接实体机器人或进行现场测试。 | Device integration and field trials are pending. |

[`0028_robot_simulation.sql`](../drizzle/0028_robot_simulation.sql) · [`RobotAdapter`](../domain/robots.ts) · [API](../server/services/robots.ts) · [Tests](../tests/robots.integration.mjs)
