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

서버용 소스 ZIP은 서버 관리자에게 전달하세요. 내 PC의 주문은 들어 있지 않습니다. PC 버전을 인터넷에 노출하지 마세요. 서버 관리자는 아래 설치 문서에 따라 로그인과 저장소를 연결한 뒤 사용자에게 접속 주소를 안내합니다. 기존 서버는 백업 후 새 집하지 유형을 추가하는 0026을 포함해 미적용 마이그레이션을 적용하세요.

[서버 관리자 안내](local-setup.md) · [박스 인계 예시](handover.md)

## 简体中文

1. 单机试用。解压 Windows x64 压缩包，双击 Start.cmd，选择简体中文，点击“在本机开始”。仅供当前 Windows 用户试用，请使用模拟数据。保存后关闭运行窗口。
2. 多人使用。请将服务器源码包交给管理员配置登录和存储。本机数据不会上传。请勿将单机版直接连接至公网。

第一次使用请点击“练习一单，不保存订单”。司机取件时依次点击两个模拟箱子，再点“开始入库练习”并逐箱确认入库。在同一标签页可继续或重新练习，不会产生正式订单或费用。进入“正式业务”后，按提示注册收货点、发货方和司机，确认订单后再提交。需选择航班、连接秤或上传附件时，点击“展开完整表单”。可随时切换精简菜单和全部菜单。

关闭程序后，运行 Backup.cmd 备份。按 Win + R，输入 %LOCALAPPDATA%\Ddalbaeman。将 backups 另存至其他磁盘。恢复前先将原 data 文件夹改名保留，再运行 Restore.cmd。只有在 data 不存在时才会恢复最近一次完成的备份。

## English

1. One PC. Extract the Windows x64 ZIP, double-click Start.cmd, select English and choose Start on this PC. This trial uses one Windows profile as the administrator. Use sample records. Save before closing the launcher window.
2. Shared server. Give the server source archive to your administrator to configure sign-in and storage. Local records are excluded. Never expose the desktop trial to the internet.

Choose “Practice one order without saving” first. Tap both boxes at pickup. Select “Start warehouse practice” and tap each box again at the warehouse. Resume in the same tab or start over. Practice never creates orders or charges. In “Live orders”, follow the prompts to add a receiving location, sender and driver. Review the order before submitting. Use “Open full form” for flights, scales and attachments. Switch between the simple and full menus at any time.

Close the app and run Backup.cmd. Press Win + R and enter %LOCALAPPDATA%\Ddalbaeman. Keep a copy of backups on a separate drive. Preserve the existing data directory under another name before running Restore.cmd. Restore only uses the most recent completed copy when data does not exist.
