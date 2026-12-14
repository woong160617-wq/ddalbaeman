import assert from 'node:assert/strict';
export async function testRemeasurements({
  request,
  db,
  base,
  hub,
  driver,
  mf,
  users,
}) {
  let checks = 0;
  const eq = (a, b) => {
      assert.deepEqual(a, b);
      checks++;
    },
    uuid = () => crypto.randomUUID();
  const utc = (h) =>
    new Date(
      Math.floor((Date.now() + h * 3600000) / 60000) * 60000,
    ).toISOString();
  const merchantId = (await request('merchant', '/api/workspace')).member
    .partnerId;
  const day = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Seoul',
    }).format(new Date()),
    period = day.slice(0, 7);
  const fid = (
    await request('admin', '/api/flights', 'POST', {
      requestId: uuid(),
      code: 'MSR202',
      airline: '실측 시험',
      origin: 'CAN',
      destination: 'ICN',
      departureAt: utc(8),
      arrivalAt: utc(10),
      cutoffAt: utc(6),
      timezone: 'Asia/Shanghai',
      hubId: hub,
      status: 'open',
      note: '',
    })
  ).id;
  const flight = async () =>
    (await request('admin', '/api/flights?q=MSR202')).flights[0];
  const policy = {
    basis: 'actual',
    divisor: 5000,
    aggregation: 'shipment',
    roundingKg: 0.01,
  };
  for (const currency of ['KRW', 'CNY', 'USD', 'VND']) {
    const cents = ['CNY', 'USD'].includes(currency) ? 100 : 1;
    await request('admin', `/api/flights/${fid}/rates`, 'POST', {
      flightRevision: (await flight()).revision,
      revision: '',
      currency,
      merchantUnit: 'kg',
      merchantRate: 100 / cents,
      driverUnit: 'kg',
      driverRate: 10 / cents,
      weightRules: {
        version: 1,
        name: '접수 기준',
        validFrom: null,
        validUntil: null,
        merchant: policy,
        driver: policy,
      },
      tariffRules: {
        version: 1,
        merchant: {
          minimumAmount: 900,
          fuelMode: 'separate',
          periods: [
            {
              label: '현재 접수',
              validFrom: utc(-1),
              validUntil: utc(2),
              basisPoints: 1000,
              source: '내부 시험',
            },
          ],
        },
        driver: { minimumAmount: 0, fuelMode: 'included', periods: [] },
      },
    });
    await request('admin', `/api/flights/${fid}/contracts`, 'POST', {
      requestId: uuid(),
      flightRevision: (await flight()).revision,
      merchantId,
      currency,
      name: '실측 구간 계약',
      validFrom: utc(-1),
      validUntil: utc(2),
      unit: 'kg',
      tiers: [
        { upTo: 10, unitPrice: 100 },
        { upTo: null, unitPrice: 80 },
      ],
      active: 1,
    });
  }
  const raw = async (who, url, method = 'GET', body, headers = {}) =>
    // Direct Worker binding avoids the local HTTP proxy resetting a still-uploading
    // 5 MB body after the Worker has already correctly returned an early 413.
    (typeof body==='string' && body.length>5*1024*1024 ? (await mf.getWorker()).fetch.bind(await mf.getWorker()) : mf.dispatchFetch.bind(mf))('https://test.local' + url, {
      method,
      headers: {
        ...(who
          ? {
              'oai-authenticated-user-id': users[who],
              'oai-authenticated-user-email': users[who] + '@example.test',
            }
          : {}),
        ...headers,
      },
      ...(body ? { body } : {}),
    });
  const parallelJson = (who, url, method, data) =>
    raw(who, url, method, JSON.stringify(data), {
      'content-type': 'application/json',
    });
  const make = async (currency = 'KRW', receive = true) => {
    const f = (await request('merchant', '/api/flights?q=MSR202')).flights[0],
      r = f.rates.find((r) => r.currency === currency);
    const oid = (
      await request('merchant', '/api/orders', 'POST', {
        ...base,
        requestId: uuid(),
        currency,
        flightId: fid,
        flightRevision: f.revision,
        rateRevision: r.revision,
        contractId: r.contract.id,
        contractRevision: r.contract.revision,
        quotedAmount: 1100,
        weight: 10,
        boxes: 1,
        deadline: f.cutoffAt,
        saveCustomer: false,
      })
    ).id;
    if (receive) {
      await request('admin', `/api/orders/${oid}`, 'PATCH', {
        action: 'assign',
        driverId: driver,
      });
      const o = (await request('driver', `/api/orders/${oid}`)).order;
      await request('driver', '/api/scan', 'POST', {
        code: `DBM:${o.qrToken}:1`,
        stage: 'pickup',
      });
      await request('driver', `/api/orders/${oid}`, 'PATCH', {
        action: 'arrive',
      });
      await request('admin', '/api/scan', 'POST', {
        code: `DBM:${o.qrToken}:1`,
        stage: 'receive',
        hubId: hub,
      });
    }
    return oid;
  };
  const path = (oid) => `/api/orders/${oid}/remeasurements`;
  const info = (oid) => request('merchant', path(oid));
  const evidence = async (oid) => {
    const r = await raw(
      'admin',
      path(oid) + '/evidence?name=scale.pdf',
      'POST',
      '%PDF-1.7\nscale proof\n%%EOF',
      { 'content-type': 'application/pdf' },
    );
    eq(r.status, 200);
    return (await r.json()).id;
  };
  const proposal = async (oid, weight, file) => {
    const draft = {
        weight,
        measurements: [],
        reason: '계근표와 포장 실중량 확인',
      },
      p = await request('admin', path(oid), 'POST', {
        ...draft,
        action: 'preview',
      });
    return {
      ...draft,
      requestId: uuid(),
      baseId: p.baseId,
      orderRevision: p.orderRevision,
      expectedDelta: p.delta,
      evidenceIds: [file],
    };
  };
  const review = async (oid, p, approve = true, who = 'merchant') =>
    request(who, path(oid), 'PATCH', {
      reviewId: p.requestId,
      approve,
      expectedDelta: p.expectedDelta,
      reason: approve ? '증빙 확인 후 동의' : '재계근 요청',
    });
  const issue = async (oid, currency = 'KRW') =>
    (
      await request('merchant', '/api/settlements', 'POST', {
        requestId: uuid(),
        currency,
        period: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
          .format(
            new Date(
              (
                await request('merchant', `/api/orders/${oid}`)
              ).order.deadline,
            ),
          )
          .slice(0, 7),
        mode: 'per_order',
        dueDate: day,
        orderIds: [oid],
      })
    ).id;
  const oid = await make(),
    file = await evidence(oid),
    original = await db
      .prepare('SELECT * FROM order_flights WHERE orderId=?')
      .bind(oid)
      .first();
  for (const who of ['other', 'driver', null])
    await request(who, path(oid), 'GET', undefined, who ? 403 : 401);
  await request('driver', '/api/remeasurements', 'GET', undefined, 403);
  const p = await proposal(oid, 20, file);
  eq(p.expectedDelta, 660);
  await request('merchant', path(oid), 'POST', p, 403);
  await request('admin', path(oid), 'POST', { ...p, expectedDelta: 1 }, 409);
  await request('admin', path(oid), 'POST', { ...p, evidenceIds: [] }, 400);
  await request(
    'admin',
    path(oid),
    'POST',
    { ...p, evidenceIds: [uuid()] },
    400,
  );
  await request('admin', path(oid), 'POST', p);
  await request('admin', path(oid), 'POST', p);
  await request('admin', path(oid), 'POST', { ...p, requestId: uuid() }, 409);
  eq((await info(oid)).reviews.length, 1);
  eq((await info(oid)).current.charge.amount, 1100);
  await request(
    'merchant',
    '/api/settlements',
    'POST',
    {
      requestId: uuid(),
      currency: 'KRW',
      period,
      mode: 'per_order',
      dueDate: day,
      orderIds: [oid],
    },
    409,
  );
  await request(
    'other',
    path(oid),
    'PATCH',
    {
      reviewId: p.requestId,
      approve: true,
      expectedDelta: p.expectedDelta,
      reason: '침입',
    },
    403,
  );
  await request(
    'merchant',
    path(oid),
    'PATCH',
    { reviewId: p.requestId, approve: true, expectedDelta: 0, reason: '변조' },
    409,
  );
  await review(oid, p);
  await review(oid, p);
  await request(
    'merchant',
    path(oid),
    'PATCH',
    {
      reviewId: p.requestId,
      approve: false,
      expectedDelta: p.expectedDelta,
      reason: '이미 승인됨',
    },
    409,
  );
  eq((await info(oid)).current.charge.amount, 1760);
  eq((await info(oid)).adjustments.length, 0);
  eq(
    await db
      .prepare('SELECT * FROM order_flights WHERE orderId=?')
      .bind(oid)
      .first(),
    original,
  );
  const current = (await request('merchant', `/api/orders/${oid}`)).order;
  eq(current.weight, 10);
  eq(current.fee, 1760);
  eq(current.flight.merchant.remeasurement.measuredKg, 20);
  const driverView = (await request('driver', `/api/orders/${oid}`)).order;
  eq(driverView.fee, 100);
  eq(driverView.flight.merchant, undefined);
  const iid = await issue(oid),
    invoice = await request('merchant', `/api/billing/${iid}`);
  eq(invoice.invoice.total, 1760);
  eq(JSON.parse(invoice.lines[0].calculation).remeasurement.id, p.requestId);
  await request('admin', `/api/billing/${iid}/payments`, 'POST', {
    requestId: uuid(),
    amount: 1760,
    reference: 'paid-original',
    method: 'bank',
    memo: '전액 입금',
  });
  const reportBefore = await request(
      'admin',
      `/api/billing/report?period=${period}`,
    ),
    beforeRow = reportBefore.rows.find((r) => r.currency === 'KRW');
  const credit = await proposal(oid, 5, file);
  eq(credit.expectedDelta, -770);
  await request('admin', path(oid), 'POST', credit);
  await review(oid, credit);
  let d = await info(oid);
  eq(d.adjustments[0].amount, -770);
  eq(d.adjustments[0].settled, 0);
  eq((await request('merchant', `/api/billing/${iid}`)).invoice.paid, 1760);
  eq(
    (
      await request('merchant', '/api/settlements', 'POST', {
        requestId: iid,
        currency: 'KRW',
        period: invoice.invoice.period,
        mode: 'per_order',
        dueDate: day,
        orderIds: [oid],
      })
    ).id,
    iid,
  );
  eq((await request('merchant', `/api/billing/${iid}`)).invoice.total, 1760);
  const reportAfter = await request(
      'admin',
      `/api/billing/report?period=${period}`,
    ),
    afterRow = reportAfter.rows.find((r) => r.currency === 'KRW');
  eq(afterRow.revenue, beforeRow.revenue - 770);
  eq(afterRow.payable, beforeRow.payable + 770);
  eq(afterRow.refundDue, 770);
  const settlement = await request(
      'merchant',
      `/api/settlements?period=${period}&currency=KRW&flightId=${fid}`,
    ),
    line = settlement.lines.find((l) => l.orderId === oid);
  eq(line.amount, 990);
  eq(line.calculation.amount, 1760);
  eq(line.adjustmentAmount, -770);
  const refund = {
    requestId: uuid(),
    adjustmentId: credit.requestId,
    revision: d.adjustments[0].lastMutation,
    amount: 300,
    reference: 'refund-300',
    memo: '외부 환급 확인',
  };
  await request('merchant', path(oid) + '/payments', 'POST', refund, 403);
  await request('admin', path(oid) + '/payments', 'POST', refund);
  await request('admin', path(oid) + '/payments', 'POST', refund);
  d = await info(oid);
  eq(d.adjustments[0].settled, 300);
  eq(d.payments.length, 1);
  await request(
    'admin',
    path(oid) + '/payments',
    'POST',
    {
      ...refund,
      requestId: uuid(),
      revision: d.adjustments[0].lastMutation,
      amount: 471,
    },
    409,
  );
  const remaining = {
    ...refund,
    requestId: uuid(),
    revision: d.adjustments[0].lastMutation,
    amount: 470,
    reference: 'refund-470',
  };
  const paymentRace = await Promise.all([
    parallelJson('admin', path(oid) + '/payments', 'POST', remaining),
    parallelJson('admin', path(oid) + '/payments', 'POST', {
      ...remaining,
      requestId: uuid(),
    }),
  ]);
  eq(
    paymentRace.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  eq((await info(oid)).adjustments[0].settled, 770);
  const debit = await proposal(oid, 20, file);
  eq(debit.expectedDelta, 770);
  await request('admin', path(oid), 'POST', debit);
  await review(oid, debit, true, 'admin');
  d = await info(oid);
  const a = d.adjustments.find((a) => a.id === debit.requestId);
  eq(a.amount, 770);
  await request('admin', path(oid) + '/payments', 'POST', {
    requestId: uuid(),
    adjustmentId: a.id,
    revision: a.lastMutation,
    amount: 770,
    reference: 'extra-770',
    memo: '추가 입금 확인',
  });
  const rejected = await proposal(oid, 15, file);
  await request('admin', path(oid), 'POST', rejected);
  await review(oid, rejected, false);
  eq((await info(oid)).current.charge.amount, 1760);
  const finalRow = (
    await request('admin', `/api/billing/report?period=${period}`)
  ).rows.find((r) => r.currency === 'KRW');
  eq(finalRow.revenue, beforeRow.revenue);
  eq(finalRow.refunded, 770);
  eq(finalRow.refundDue, 0);
  eq(finalRow.collected, beforeRow.collected + 770);
  eq(
    (await request('other', '/api/remeasurements?status=all')).rows.some(
      (r) => r.orderId === oid,
    ),
    false,
  );
  eq((await raw('other', path(oid) + `/evidence?fileId=${file}`)).status, 403);
  const downloaded = await raw(
    'merchant',
    path(oid) + `/evidence?fileId=${file}`,
  );
  eq(downloaded.status, 200);
  eq(await downloaded.text(), '%PDF-1.7\nscale proof\n%%EOF');
  eq(
    (
      await raw(
        'admin',
        path(oid) + '/evidence?name=bad.png',
        'POST',
        'not png',
      )
    ).status,
    400,
  );
  eq(
    (
      await raw(
        'admin',
        path(oid) + '/evidence?name=bad.pdf',
        'POST',
        '%PDF-1.7',
        { origin: 'https://other.local' },
      )
    ).status,
    403,
  );
  eq(
    (
      await raw(
        'admin',
        path(oid) + '/evidence?name=big.pdf',
        'POST',
        'x'.repeat(5 * 1024 * 1024 + 1),
        { 'content-length': String(5 * 1024 * 1024 + 1) },
      )
    ).status,
    413,
  );
  const pendingOrder = await make('KRW', false);
  eq(
    (
      await raw(
        'admin',
        path(pendingOrder) + '/evidence?name=x.pdf',
        'POST',
        '%PDF-1.7',
      )
    ).status,
    409,
  );
  for (const currency of ['CNY', 'USD', 'VND']) {
    const orderId = await make(currency),
      proof = await evidence(orderId),
      invoiceId = await issue(orderId, currency);
    const req = await proposal(orderId, 5, proof);
    eq(req.expectedDelta, -110);
    await request('admin', path(orderId), 'POST', req);
    await review(orderId, req);
    const view = await info(orderId);
    eq(view.current.charge.amount, 990);
    eq(view.adjustments[0].currency, currency);
    eq(view.adjustments[0].amount, -110);
    await request(
      'admin',
      `/api/billing/${invoiceId}`,
      'PATCH',
      { reason: '차액 원본 취소 방지' },
      409,
    );
    const cents = ['CNY', 'USD'].includes(currency) ? 100 : 1;
    await request('admin', path(orderId) + '/payments', 'POST', {
      requestId: uuid(),
      adjustmentId: req.requestId,
      revision: view.adjustments[0].lastMutation,
      amount: 110 / cents,
      reference: currency + '-refund',
      memo: '환급 완료',
    });
    eq((await info(orderId)).adjustments[0].settled, 110);
    const foreign = await proposal(oid, 6, proof);
    await request('admin', path(oid), 'POST', foreign, 400);
  }
  // Approving against a concurrently cancelled original invoice must never orphan a credit.
  const raceId = await make(),
    raceFile = await evidence(raceId),
    raceInvoice = await issue(raceId),
    race = await proposal(raceId, 5, raceFile);
  const creations=await Promise.all([parallelJson('admin',path(raceId),'POST',race),parallelJson('admin',path(raceId),'POST',{...race,requestId:uuid()})]);
  eq(creations.map(r=>r.status).sort((a,b)=>a-b),[200,409]);
  race.requestId=(await creations.find(r=>r.status===200).json()).id;
  eq((await info(raceId)).reviews.length,1);
  const outcomes = await Promise.all([
    parallelJson('merchant', path(raceId), 'PATCH', {
      reviewId: race.requestId,
      approve: true,
      expectedDelta: race.expectedDelta,
      reason: '동시 검토',
    }),
    parallelJson('admin', `/api/billing/${raceInvoice}`, 'PATCH', {
      reason: '동시 취소',
    }),
  ]);
  // Concurrent requests can also execute serially. If cancellation commits
  // before review reads the invoice, approval correctly uses the unbilled path.
  const [approval, cancellation] = outcomes.map((r) => r.status);
  const state = await info(raceId),
    originalInvoice = await request('merchant', `/api/billing/${raceInvoice}`);
  if (originalInvoice.invoice.status === 'void') {
    eq(cancellation, 200);
    eq(state.adjustments.length, 0);
    if (approval === 409) {
      eq(state.reviews[0].status, 'pending');
      await review(raceId, race);
    } else {
      eq(approval, 200);
      eq(state.reviews[0].status, 'approved');
    }
    const approved = await info(raceId);
    eq(approved.current.charge.amount, 990);
    eq(approved.adjustments.length, 0);
  } else {
    eq([approval, cancellation], [200, 409]);
    eq(originalInvoice.invoice.status, 'issued');
    eq(state.reviews[0].status, 'approved');
    eq(state.adjustments.length, 1);
    eq(state.adjustments[0].invoiceId, raceInvoice);
    eq(state.adjustments[0].amount, -110);
  }
  {
    const voidFirst = await make();
    const proof = await evidence(voidFirst);
    const invoice = await issue(voidFirst);
    const pending = await proposal(voidFirst, 5, proof);
    await request('admin', path(voidFirst), 'POST', pending);
    await request('admin', `/api/billing/${invoice}`, 'PATCH', {reason:'승인 전 취소'});
    await review(voidFirst, pending);
    const unbilled = await info(voidFirst);
    eq(unbilled.reviews[0].status, 'approved');
    eq(unbilled.current.charge.amount, 990);
    eq(unbilled.adjustments.length, 0);
  }
  return checks;
}
