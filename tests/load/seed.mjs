const uuid = () => crypto.randomUUID();
async function insertRows(db, table, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  await db
    .prepare(
      `INSERT INTO ${table} (${keys.join(',')}) SELECT ${keys.map((k) => `json_extract(value,'$.${k}')`).join(',')} FROM json_each(?)`,
    )
    .bind(JSON.stringify(rows))
    .run();
}
export async function loadSeeder(db) {
  const hubId = uuid(),
    stamp = new Date().toISOString();
  await insertRows(db, 'hubs', [
    {
      id: hubId,
      name: 'LOAD TEST ONLY',
      company: '가상 특송',
      address: '시험 주소',
      phone: '01000000000',
      cutoff: '23:59',
      timezone: 'Asia/Seoul',
      active: 1,
    },
  ]);
  await insertRows(db, 'members', [
    {
      id: 'load-admin',
      name: '가상 부하 관리자',
      email: 'load-admin@example.test',
      role: 'admin',
      partnerId: null,
      active: 1,
    },
  ]);
  const merchants = [];
  async function grow(target) {
    for (let start = merchants.length; start < target; start += 10) {
      const partnerRows = [],
        memberRows = [],
        customerRows = [],
        orderRows = [];
      for (let i = start; i < Math.min(start + 10, target); i++) {
        const partnerId = uuid(),
          userId = `load-merchant-${String(i).padStart(4, '0')}`;
        const entity = {
          id: partnerId,
          userId,
          name: `가상 화주 ${i}`,
          orderId: '',
        };
        partnerRows.push({
          id: partnerId,
          kind: 'merchant',
          name: entity.name,
          phone: '01000000000',
          address: '한국 중국 가상 픽업 주소',
          hubId,
          vehicle: '',
          capacity: 100,
          available: 1,
          active: 1,
        });
        memberRows.push({
          id: userId,
          name: entity.name,
          email: `${userId}@example.test`,
          role: 'merchant',
          partnerId,
          active: 1,
        });
        customerRows.push(
          ...Array.from({ length: 10 }, (_, j) => ({
            id: uuid(),
            merchantId: partnerId,
            name: `가상 고객 ${j}`,
            phone: `0100000${String(j).padStart(4, '0')}`,
            address: '가상 수취 주소',
            updatedAt: stamp,
          })),
        );
        const orders = Array.from({ length: 50 }, (_, j) => ({
          id: uuid(),
          reference: `LOAD-${i}-${j}`,
          merchantId: partnerId,
          merchantName: entity.name,
          customerName: `가상 고객 ${j % 10}`,
          customerPhone: '01000000000',
          customerAddress: '가상 수취 주소',
          pickupAddress: '서울 가상 픽업 주소',
          pickupPhone: '01000000000',
          hubId,
          driverId: null,
          status: j < 40 ? 'received' : 'pending',
          resumeStatus: null,
          boxes: 2,
          weight: 3.5,
          items: '가상 화물',
          notes: 'LOAD TEST ONLY',
          deadline: new Date(Date.now() + 86400000).toISOString(),
          pickupAt: stamp,
          fee: 30000,
          currency: 'KRW',
          qrToken: uuid(),
          createdAt: stamp,
          updatedAt: stamp,
          pickedCount: j < 40 ? 2 : 0,
          receivedCount: j < 40 ? 2 : 0,
          issue: '',
          lastMutation: uuid(),
        }));
        entity.orderId = orders[0].id;
        orderRows.push(...orders);
        merchants.push(entity);
      }
      await insertRows(db, 'partners', partnerRows);
      await insertRows(db, 'members', memberRows);
      await insertRows(db, 'customers', customerRows);
      await insertRows(db, 'orders', orderRows);
    }
    return merchants;
  }
  function order(merchant) {
    return {
      requestId: uuid(),
      merchantId: merchant.id,
      customerName: '부하 시험 신규 고객',
      customerPhone: '01099990000',
      customerAddress: '부하 시험 주소',
      pickupAddress: '부하 시험 출고지',
      pickupPhone: '01000000000',
      hubId,
      boxes: 1,
      weight: 1,
      items: '부하 시험 화물',
      notes: 'LOAD TEST ONLY',
      deadline: new Date(Date.now() + 86400000).toISOString(),
      pickupAt: new Date().toISOString(),
      fee: 30000,
      currency: 'KRW',
      saveCustomer: true,
    };
  }
  return { grow, merchants, order };
}
