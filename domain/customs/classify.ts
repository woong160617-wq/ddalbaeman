// Deliberately small, offline shortlist. A tariff heading is not a classification ruling.
export function hsLookup(country: string, exporting: boolean, code = '') {
  if (country === 'KR')
    return (
      'https://unipass.customs.go.kr/clip/hsinfosrch/openULS0201007Q.do?cntyCd=KR&searchVal=' +
      encodeURIComponent(code)
    );
  if (country === 'CN')
    return 'https://online.customs.gov.cn/static/pages/mySearch.html';
  return exporting
    ? 'https://www.census.gov/foreign-trade/schedules/b/'
    : 'https://hts.usitc.gov/search?query=' + encodeURIComponent(code);
}
export function candidates(
  description: string,
  material: string,
  country: string,
  exporting: boolean,
) {
  const name = description.normalize('NFKC').toLowerCase(),
    m = material.normalize('NFKC').toLowerCase();
  if (!['KR', 'CN', 'US'].includes(country) || !m.trim() || !name.trim())
    return [];
  const codes: string[] = [];
  function add(base: string, kr = '', cn = '', us = '') {
    const exact =
      country === 'KR' ? kr : country === 'CN' ? cn : exporting ? '' : us;
    if (exact) codes.push(exact);
    codes.push(base);
  }
  const cotton =
    /(cotton|순면|(?:^|[\s%])면(?:$|[\s\d])|棉)/.test(m) &&
    !/(poly|폴리|혼방|混纺|涤|spandex|wool|nylon|나일론|亚麻|린넨|모달|viscose|silk|lycra|氨纶|레이온|麻|羊毛)/.test(
      m,
    ) &&
    !(m.match(/[\d.]+\s*%/g) || []).some((v) => Number.parseFloat(v) !== 100);
  if (
    cotton &&
    /티셔츠|t[- ]?shirts?\b|t恤/.test(name) &&
    !/polo|카라|梭织|우븐|woven|폴로|부직포|无纺/.test(name + ' ' + m)
  )
    add('610910', '6109101000', '61091000', '61091000');
  if (
    cotton &&
    /towel|수건|타월|毛巾|浴巾/.test(name) &&
    /테리|terry|毛圈/.test(m + ' ' + name)
  )
    add('630260', '', /bath towel|목욕|浴巾/.test(name) ? '63026010' : '');
  if (
    /접시|식탁용|주방용|식기|tableware|plate\b|kitchenware|餐具|厨房用具|餐盘/.test(
      name,
    ) &&
    /플라스틱|plastic|塑料|聚丙烯|\bpp\b/.test(m)
  )
    add('392410', '', '39241000');
  if (
    /box|carton|상자|박스|纸箱|纸盒/.test(name) &&
    /골판지|corrugated (paper|cardboard)|瓦楞纸/.test(m) &&
    !/non[- ]?corrugated|非瓦楞/.test(m)
  )
    add('481910', '', '48191000', '48191000');
  if (/handbag|핸드백|手提包/.test(name)) {
    if (
      /genuine leather|천연가죽|牛皮|真皮/.test(m) &&
      !/合成|인조|synthetic|faux/.test(m)
    )
      add('420221');
    if (/textile|canvas|캔버스|帆布|纺织/.test(m)) add('420222');
  }
  return [...new Set(codes)];
}
