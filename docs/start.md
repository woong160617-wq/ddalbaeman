# 딸배맨 첫 사용 · 快速开始 · Getting started

처음 보는 사람도 편리하게 쓸 수 있도록 만듭니다. 누구나 남는 시간과 공간으로 배송에 참여할 수 있게 하는 것이 목표입니다.

## 1. 내 PC 한 대에서 체험하기

Windows 64비트용 ZIP을 모두 풀고 Start.cmd를 두 번 누르세요. 브라우저에서 한국어를 선택하고 ‘내 PC에서 시작’을 누릅니다. 설치 명령어와 별도 개발 도구가 필요 없습니다. 끝낼 때는 저장을 마친 뒤 실행 창을 닫으세요.

처음이라면 ‘저장 없이 한 건 연습’을 누르세요. 가상 박스 두 개를 누른 뒤 ‘창고 입고 연습 시작’을 눌러 창고에 도착한 박스를 다시 누릅니다. 같은 탭에서는 나갔다가 이어서 하거나 ‘처음부터 다시’를 누를 수 있습니다. 연습 주문은 실제 업무와 정산에 들어가지 않습니다.

‘실제 업무’에서는 입고지 → 출고 업체 → 기사 → 주문 → 기사 지정 → 기사 인수 → 창고 입고 순서로 안내합니다. 이미 등록한 정보는 건너뜁니다. ‘접수 전 확인’에서 수정하고 ‘접수하고 QR 발급’을 누르면 실제로 저장됩니다. 항편, 저울, 첨부파일은 ‘전체 양식 열기’에서 사용하세요. ‘전체 메뉴’와 ‘간단 메뉴’는 언제든 바꿀 수 있습니다.

이 PC의 Windows 사용자 한 명을 관리자로 쓰는 시험판입니다. 다른 PC와 휴대폰으로 공유하지 않습니다. 가상 주문으로 시작하세요. 공용 PC에서 실제 고객 자료를 입력하지 마세요.

- 자료를 보려면 Win + R을 누르고 %LOCALAPPDATA%\Ddalbaeman 을 입력하세요. 주문과 첨부파일은 data에 있습니다.
- 백업하려면 프로그램을 닫고 Backup.cmd를 실행하세요. backups 폴더의 날짜별 복사본을 별도 디스크에도 보관하세요. 자동 삭제는 없습니다.
- 복원하려면 프로그램을 닫고 기존 data 폴더를 다른 이름으로 보관하세요. Restore.cmd는 data가 없을 때만 backups의 가장 최근 완료본을 복원합니다. 복원 후 주문과 첨부파일을 확인하세요.

## 2. 외부 서버에서 함께 쓰기

서버용 소스 ZIP은 서버 관리자에게 전달하세요. 내 PC의 주문은 들어 있지 않습니다. PC 버전을 인터넷에 노출하지 마세요. 서버 관리자는 아래 설치 문서에 따라 로그인과 저장소를 연결한 뒤 사용자에게 접속 주소를 안내합니다. 기존 서버는 백업 후 통관 초안과 위치 공유를 추가하는 0029_trip_locations.sql까지 미적용 마이그레이션을 순서대로 적용하세요.

[서버 관리자 안내](local-setup.md) · [박스 인계 예시](handover.md)

## 3. 하루 한두 건 운송하거나 빈 공간 제공하기

- 기사는 가입 승인 후 ‘기사용’ 첫 화면에서 ‘하루 1건’ 또는 ‘하루 2건’을 선택하고 ‘운행 중’으로 바꾸세요. 지정 입고지의 일감을 고를 수 있습니다. 부업 모드에서는 자동 배차가 꺼집니다. 직접 선택과 관리자 지정에 같은 한도가 적용됩니다. 입고지 현지 날짜를 기준으로 진행 중인 건과 오늘 배차받아 완료한 건을 셉니다. ‘일반 기사’로 바꿀 때까지 선택이 유지됩니다.
- 공간을 제공하려면 로그인 후 가입 화면이나 대시보드에서 ‘내 공간을 집하지로 제공하기’를 누르세요. 공유 공간 또는 가정집을 선택해 보관할 수 있는 박스 수와 매일 운영할 시간을 입력하세요. 공개 이름과 동네는 다른 사람도 봅니다. 상세 주소와 연락처는 전용 칸에만 적으세요.
- 관리자는 ‘공유 집하지 관리’에서 신청 내용을 확인합니다. 서버에서는 다른 관리자가 승인해야 합니다. PC 단독 시험판은 관리자가 직접 신청과 승인을 시험할 수 있습니다. 이 화면에서 한 작업은 실제로 저장됩니다. 가상의 주소와 연락처를 사용하세요.
- 주문을 접수하면 마감일의 운영 시간을 확인하고 보관할 자리를 즉시 예약합니다. 예약을 중지해도 기존 주문은 남습니다. 인수 전 주문을 취소하면 자리가 돌아옵니다.
- 공간 제공자는 ‘QR 스캔 · 입고’에서 기사가 인수한 박스만 한 개씩 확인합니다. 입고 후에도 자리를 사용합니다. 모두 내보내고 ‘반출 확인’을 누르세요. 누락된 경우 관리자가 실제 반출을 확인하고 사유를 기록합니다.
- 접속 주소 뒤에 /share 를 붙여 내 공간을 다시 열 수 있습니다. 현재 계정당 한 곳을 운영할 수 있습니다. 공간 사용료 자동 지급은 지원하지 않습니다. 예상 지급액이 없는 기사 일감은 수락 전에 관리자와 보수를 확인하세요.

## 4. 로봇 배송 연습하기

관리자 또는 배차 담당자로 ‘로봇 모의운행’을 엽니다. 가상 주문과 정상 운행을 그대로 두고 ‘로봇 자동 배차’를 누르세요. 박스 두 개를 차례로 확인하면 출발합니다. 약 15초 뒤 화면에 나오는 6자리 번호를 입력하고 ‘인계 확인’을 누르세요.

‘경로 차단’으로 한 번 더 해 보세요. 멈춘 이유를 읽고 ‘사람에게 전환’을 눌러 모의운행을 마칩니다. 연습 기록은 따로 저장됩니다. 실제 로봇이나 기사에게 배차되지 않고 주문과 정산도 바뀌지 않습니다.

## 5. 국내·국제 배송과 장비

전용 패킹리스트의 ‘벤더용 양식’에서 국내 또는 국제 구간을 선택하세요. 국제용은 고객의 패킹 저장과 기사의 전량 인수가 끝나면 ‘상업송장 · 통관 자료’에서 검토할 수 있습니다. 세관 전송과 세무기관 발행·납부는 별도입니다. GPS는 실제 기사 계정과 동의가 필요한 서버용 기능입니다.

[통관과 월별 정산](trade-workflow.md) · [스캐너·저울·GPS](field-kit.md)

## 简体中文

国内件选择国内配送，跨境件选择起运国和目的国。保存供应商模板并全部揽收后可核对报关草稿。详见 trade-workflow.md 和 field-kit.md。

1. 单机试用。解压 Windows x64 压缩包，双击 Start.cmd，选择简体中文，点击“在本机开始”。仅供当前 Windows 用户试用，请使用模拟数据。保存后关闭运行窗口。
2. 多人使用。请将服务器源码包交给管理员配置登录和存储。本机数据不会上传。请勿将单机版直接连接至公网。

第一次使用请点击“练习一单，不保存订单”。司机取件时依次点击两个模拟箱子，再点“开始入库练习”并逐箱确认入库。在同一标签页可继续或重新练习，不会产生正式订单或费用。进入“正式业务”后，按提示注册收货点、发货方和司机，确认订单后再提交。需选择航班、连接秤或上传附件时，点击“展开完整表单”。可随时切换精简菜单和全部菜单。

兼职司机可在司机首页选择每天 1 单或 2 单并切换为出车状态。此模式关闭自动派单，进行中的订单和今天接单并完成的订单都计入限额。未显示报酬时，请在接单前与管理员确认。

登录后在注册页选择“提供我的场地作为集货点”或打开 /share。每个账户可申请一个闲置场地或住宅，填写每日营业时间和可存放箱数。公开名称和区域不能含详细地址或电话。管理员批准后即可预约。订单提交时占用容量，暂停预约不影响已有订单。仅对司机已取件的箱子逐箱扫码入库。全部实际出库后点击“确认出库”释放容量。漏确认时由管理员核实并填写原因。不自动发放场地费用。单机试用会保存此处的操作，请使用虚拟资料。服务器升级前先备份，并按顺序执行至 0029_trip_locations.sql。

管理员或调度员点击“机器人配送模拟”，保留模拟订单和正常运行，点击“自动分配机器人”。逐箱确认装载后约 15 秒到达，输入屏幕上的 6 位练习码并点击“确认交接”。模拟路线受阻时可以转人工处理。记录单独保存，不会控制设备、给司机派单或更改正式订单及对账数据。

关闭程序后，运行 Backup.cmd 备份。按 Win + R，输入 %LOCALAPPDATA%\Ddalbaeman。将 backups 另存至其他磁盘。恢复前先将原 data 文件夹改名保留，再运行 Restore.cmd。只有在 data 不存在时才会恢复最近一次完成的备份。

## English

Choose domestic delivery or select the countries on the vendor form. International customs drafts appear after saving the packing list and scanning all boxes at pickup. See trade-workflow.md and field-kit.md.

1. One PC. Extract the Windows x64 ZIP, double-click Start.cmd, select English and choose Start on this PC. This trial uses one Windows profile as the administrator. Use sample records. Save before closing the launcher window.
2. Shared server. Give the server source archive to your administrator to configure sign-in and storage. Local records are excluded. Never expose the desktop trial to the internet.

Choose “Practice one order without saving” first. Tap both boxes at pickup. Select “Start warehouse practice” and tap each box again at the warehouse. Resume in the same tab or start over. Practice never creates orders or charges. In “Live orders”, follow the prompts to add a receiving location, sender and driver. Review the order before submitting. Use “Open full form” for flights, scales and attachments. Switch between the simple and full menus at any time.

Drivers can select 1 or 2 jobs per day and go online. This turns off automatic assignment. Ongoing jobs and jobs accepted and completed today count toward the limit in the hub's time zone. Confirm pay with the dispatcher before accepting if no estimate is shown.

Sign in and choose “Offer my space for parcels” at signup or open /share. Apply for one space per account, with daily hours and box capacity. Keep addresses and phone numbers out of the public name and area. A separate manager approves server applications. The PC trial allows self-approval and saves these changes, so use fictional details. Upgrade servers by backing up first and applying migrations through 0029_trip_locations.sql.

Orders reserve space immediately. Pausing bookings preserves existing orders. Scan each box after driver pickup. Confirm handover only when all boxes have physically left. A manager can record a missed confirmation with a reason. Host fees are not paid automatically.

As an administrator or dispatcher, open “Robot delivery simulator”. Keep the sample order and normal trip, select “Auto-assign a robot” and confirm both boxes. After about 15 seconds, enter the six digits shown and select “Confirm handover”. Try a blocked route and select “Hand over to a person”. The simulation saves a separate log. It sends no device commands, assigns no driver and leaves orders and charges unchanged.

Close the app and run Backup.cmd. Press Win + R and enter %LOCALAPPDATA%\Ddalbaeman. Keep a copy of backups on a separate drive. Preserve the existing data directory under another name before running Restore.cmd. Restore only uses the most recent completed copy when data does not exist.
