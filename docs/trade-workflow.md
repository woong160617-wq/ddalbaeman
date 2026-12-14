# 국내 배송과 국제 배송 · 国内与国际配送 · Domestic and international shipping

[한국어](#한국어) · [简体中文](#简体中文) · [English](#english) · [준비 장비 / Equipment / 设备](field-kit.md) · [공식 자료 / Sources / 官方资料](#sources)

## 한국어

**첫 시험은 가상 주문으로 하세요.** 국내용은 박스와 품목만 입력합니다. 국제용은 중국(CN)·한국(KR)·미국(US) 사이의 여섯 방향을 지원합니다. 실제 신고를 앞둔 건은 해당 거래의 통관사와 세무 담당자가 확인해야 합니다.

### 벤더에게 양식 보내기

1. 주문을 열고 **전용 패킹리스트 → 벤더용 양식**에서 국내 배송 또는 출발국과 도착국을 선택합니다. 예를 들어 중국 출발, 한국 도착이면 **CN → KR**입니다.
2. **벤더용 엑셀 받기**를 눌러 그 주문의 업체에만 전달합니다. 파일에는 주문 식별자, 운송장, 업체, 박스 수와 접수 중량이 들어갑니다. 수취인 이름·연락처·주소는 빠집니다. 기존 ‘이 오더 전용 양식’은 수취인 정보를 포함하므로 외부에 전달하기 전에 구분하세요.
3. 업체는 **기본정보**에서 통화를 USD, CNY, KRW, VND 중 하나로 정하고 송장일을 YYYY-MM-DD로 입력합니다. 판매자, 거래조건, 지정 장소를 적고 **박스**에 총중량·순중량과 크기를, **품목**에 품명·재질과 함량·원산지·수량·물품 단가를 입력합니다. 한 박스에 두 종류가 있으면 같은 박스 번호로 두 줄을 씁니다. HS 코드의 맨 앞 0은 유지하세요.
4. 고객이 같은 주문의 **작성한 전용 패킹 .xlsx 업로드**에서 미리보고 저장합니다. 파일당 1MB, 300박스, 500품목까지 받습니다. 일반 첨부파일이나 임의의 PDF는 자동 판독하지 않습니다. 원본을 고치면 수정 사유와 새 버전이 기록됩니다.

### 픽업과 취합

- 기사가 실제 인수한 박스만 QR로 확인합니다. 패킹을 먼저 저장해도 되고 픽업이 먼저 끝나도 됩니다. 두 박스 중 하나만 인수하면 1/2로 표시됩니다. 전량 인수 후 국제 패킹이 저장돼 있으면 검토용 초안이 자동으로 나타납니다. 국내 양식과 기존 일반 패킹은 자동 취합에서 빠집니다.
- **상업송장 · 통관 자료 → 초안만 보기**에서 주문을 엽니다. 국가별 코드에서 품명과 성분을 확인해 수출과 수입 후보를 각각 선택합니다. 검색용 문구를 고쳐도 업로드 원본은 유지됩니다. 상품 용도와 세부 사양이 맞는지 공식 조회 후 저장하세요. 국가별 후보가 없으면 세관 조회 결과를 직접 입력할 수 있습니다.
- **현재 페이지 선택**으로 주문을 모은 뒤 **통관 초안 취합 엑셀**을 누릅니다. 마스터 번호로 검색할 수 있고 한 번에 최대 100건, 박스와 품목은 각각 3,000행까지입니다. 항편과 마스터가 같아야 합니다. 운송 정보가 비어 있는 주문끼리는 검토용으로만 취합하고 운송장 대조를 별도로 합니다.
- Review에서 누락과 출처 버전을 확인합니다. Summary는 구간·마스터·업체·통화별 상품 금액입니다. 단가가 빠지면 해당 묶음의 금액은 빈칸입니다. Invoice draft, Parties, Invoice lines, Packing list와 양국의 수출·수입 검토표가 따라옵니다. 미확인 신고 항목은 빈칸으로 남습니다. 신고가격·관세액은 계산하지 않습니다.
- 주문·초안·패킹·항편이 선택 후 바뀌면 다시 선택합니다. 저장한 송장 초안이 이전 패킹을 가리키면 품목별 가격과 코드를 다시 검토하고 초안을 저장합니다. 이미 내려받은 엑셀은 자동으로 갱신되지 않습니다. 최종 [상업송장 발행과 PDF](commercial-invoice.md)는 별도 작업입니다.

### HS 후보의 범위

오프라인 검색은 면 티셔츠, 면 테리 타월, 플라스틱 식탁·주방용품, 골판지 상자, 가죽 또는 직물 핸드백의 일부 표기를 인식합니다. 한국어·中文·English 품명과 재질로 찾습니다. 예를 들어 면 100% 티셔츠는 610910 계열에서 출발합니다. 국가별 세분류는 일부만 제공하며 여섯 자리 후보만 보일 수도 있습니다. 현지 신고에 필요한 추가 자릿수, 편직 여부, 실제 혼용률, 용도, 적용 연도는 공식 자료로 확인하세요. 미국의 수출 Schedule B와 수입 HTSUS는 구분합니다. 품목분류 확정, 원산지 판정과 특혜 적용은 담당자가 확인합니다.

### 월별 발행과 기간별 세금 검토

관리자·업무 총괄·회계 담당자가 **정산**에서 받을 금액과 통화, 기준월을 선택하고 **세금계산서 · 세금 납부 준비**를 엽니다.

- **업체별 월 발행 준비**는 선택한 한 업체의 같은 정산월·통화에 발행된 매출 명세를 전체 항편에 걸쳐 모읍니다. 발행 전 주문이나 기사 지급액은 제외합니다. 미수 잔액을 매출액으로 쓰지 않습니다. 명세액과 활성 행 합계가 다르면 중지합니다.
- **신고 기간별 납부 검토**는 선택 월이 속한 기간의 전체 업체를 한 통화씩 모읍니다. 판매 대금만으로 납부액을 판단할 수 없습니다. 세무 담당자가 확인한 세액·공제액·선납액을 현지 통화로 모두 입력한 경우에만 차이를 표시합니다. 공제나 선납이 실제로 없으면 0을 명시하세요. 음수는 담당자가 검토할 차액입니다.
- Review는 입력값과 검토 사항, Monthly는 월별·업체별 합계, Sources는 명세·취소·조정·환불 근거입니다. 취소분은 합계에서 제외하며 조정·환불은 부호와 귀속월을 확인한 뒤 별도 반영해야 합니다. 미마감 기간도 검토 파일을 받을 수 있습니다. 마감 여부와 공급일, 다른 통화의 환산, 영세·면세, 기존 발행번호를 확인하세요. 입력값은 내려받은 파일에만 반영됩니다.
- 표시 기한은 일반 규칙으로 계산한 기준일입니다. 공휴일·연장, 예정고지, 선납, 신고 주기 변경은 반영하지 않습니다. 한국 법인 분기·일반 반기, 중국 월·분기, 미국 캘리포니아·뉴욕 일반 분기의 검토를 지원합니다. 모든 사업자가 분기 신고 대상인 것은 아닙니다. 법인세·소득세·급여세는 다루지 않습니다. 세금계산서 발급, 신고, 송금은 각 기관에서 별도로 진행합니다.

## 简体中文

1. 在订单装箱单中选择 **供应商模板**。国内件选国内配送，跨境件选择中、韩、美之间的起运国和目的国。每单单独下载。供应商模板不含收件人姓名、电话和地址，普通订单模板可能包含这些信息。
2. 逐箱填写毛重、净重和尺寸。同箱多个商品分行填报。国际件填写商品币种、单价、品名、成分含量、原产国和交易条件。客户在原订单上传专用 .xlsx，预览并保存。普通附件不自动解析。
3. 保存装箱单和全部扫码揽收后自动生成草稿，先后顺序不限。进入商业发票及报关资料，勾选 **仅看草稿**。进出口编码分开核对。候选只覆盖部分商品，请核实用途、材质、法定单位及当地完整税号。
4. 选择相同航班及主单的订单，点击 **导出报关草稿汇总表**。最多100单。先看 Review，再核对分供应商和币种的汇总、发票、箱单和两国申报项目。版本改变后需重新选择。未向海关申报。
5. 在月结的 **开票与缴税准备** 中按客户及币种汇总有效销售对账单，或按申报类型核对全体客户。中国按月或按季须核实纳税人资格。税额、抵扣、预缴和实际截止日期由经办人确认。冲销、退款、调整和其他币种单独复核。系统不自动开票、申报或扣款。

## English

1. In the order packing panel, choose **Vendor form**. Select domestic delivery or a route between China, Korea and the United States. Send only the workbook for that order. The vendor form omits recipient details. The standard order form can contain them.
2. Use one row per box and one per item. For international shipments include currency, unit price, product description, composition, origin and terms. The customer previews and saves the dedicated .xlsx on the same order. Generic attachments are excluded.
3. A draft appears when every box has a pickup scan and the packing list is saved, in either order. Open customs documents and choose **Drafts only**. Check export and import codes separately. Offline suggestions cover a limited set of products. Verify local tariff lines, use, materials and units.
4. Select up to 100 orders on the same flight and master, then **Export combined customs drafts**. Check Review, currency and vendor totals, invoice lines, packing list and national worksheets. Reselect changed orders. No customs filing occurs.
5. In settlements, open **Tax invoice and payment preparation**. Monthly review covers one customer and currency. Period review covers all customers in that currency. Confirm the assigned filing frequency, local tax, credits, prepayments and actual deadlines. Review adjustments and other currencies separately. US coverage is limited to standard quarterly sales tax reviews in California and New York. No invoice is officially issued and no return or payment is sent.

## Sources

아래 기관 안내를 참고해 검토 항목을 구성했습니다. 신고 서식 원본과 관할별 전산 제출 규격은 각각 해당 기관에서 확인하세요.

| 대상 | 기준과 확인 경로 |
| --- | --- |
| 한국 통관 | 관세청 [수출 절차](https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=818&mi=2820)와 [수입 절차](https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=817&mi=2819), [CLIP 면 티셔츠 사례](https://unipass.customs.go.kr/clip/prlstclsfsrch/openULS0203003S.do?rrdcNo=0072019004652) |
| 중국 통관 | 해관총서 [进出口货物申报](https://online.customs.gov.cn/static/pages/guides/000629002001/000629002001.html)과 [공식 조회](https://online.customs.gov.cn/static/pages/mySearch.html), [면 티셔츠 세목 사례](https://m.mof.gov.cn/zcfb/202603/P020260326610286964491.pdf#page=92) |
| 미국 통관 | [CBP Entry Summary](https://www.help.cbp.gov/s/article/Article-1643?language=en_US), [상업송장 검토 기준](https://www.ecfr.gov/current/title-19/chapter-I/part-141/subpart-F/section-141.86), [수출 AES](https://www.census.gov/help/topics/faq.what-is-the-aes-filing-process.html), [Schedule B 검색](https://www.census.gov/help/topics/faq.how-do-i-classify-my-product-locate-the-hs-number-and-export.html)과 [HTSUS](https://hts.usitc.gov/search?query=610910) |
| HS 기본 분류 | 세계관세기구 [플라스틱](https://www.wcoomd.org/-/media/wco/public/global/pdf/topics/nomenclature/instruments-and-tools/hs-nomenclature-2022/2022/0739_2022e#page=9), [골판지](https://www.wcoomd.org/-/media/wco/public/global/pdf/topics/nomenclature/instruments-and-tools/hs-nomenclature-2022/2022/1048_2022e.pdf?la=en#page=8), [테리 타월](https://www.wcoomd.org/-/media/wco/public/global/pdf/topics/nomenclature/instruments-and-tools/hs-nomenclature-2022/2022/1163_2022e.pdf?la=en#page=2) |
| 한국 부가세 | 국세청 [월합계 등 발급기한](https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?nttSn=1330704)과 [신고 주기](https://t.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7693&mi=2272)를 참고합니다. 월합계 특례는 해당 요건을 충족할 때 다음 달 10일을 기준으로 봅니다. 분기·반기 신고의 기본 기한은 종료 다음 달 25일입니다. |
| 중국 증치세 | 국가세무총국 [수전발표 기재항목](https://fgk.chinatax.gov.cn/zcfgk/c100012/c5236067/content.html)과 [월·분기 신고 대상과 기한](https://tianjin.chinatax.gov.cn/11200000000/0300/030005/20260212160216850.shtml)을 확인합니다. 월·분기 종료 후 15일을 기본값으로 사용합니다. |
| 미국 판매세 | [캘리포니아](https://cdtfa.ca.gov/taxes-and-fees/sales-use-tax-returns-filing-dates.htm)는 일반 분기 종료 다음 달 말일, [뉴욕](https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/filing_requirements_for_sales_and_use_tax_returns.htm)은 3·6·9·12월에 시작하는 분기 종료 후 20일을 적용합니다. [선납 대상](https://cdtfa.ca.gov/services/make-a-prepayment.htm)과 [배송료 처리](https://cdtfa.ca.gov/formspubs/pub100/applying-sales-tax.htm)는 별도 확인하세요. |
