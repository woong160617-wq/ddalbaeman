import assert from 'node:assert/strict';
export async function testRegistration({
  request,
  mf,
  users,
  db,
  hub,
  merchant,
}) {
  let checks = 0;
  const equal = (a, b) => {
    assert.deepEqual(a, b);
    checks++;
  };
  const base = {
    role: 'merchant',
    name: '가입 화주',
    company: '가입 시험 공장',
    country: 'KR',
    phone: '+82 10-9999-0000',
    address: '시험 주소',
    businessNumber: 'test-001',
    vehicle: '',
    note: '가상 가입 신청',
    consent: true,
  };
  await request(null, '/api/registration', 'POST', base, 401);
  await request('new-shipper', '/api/workspace', 'GET', undefined, 403);
  const empty = await request('new-shipper', '/api/registration');
  equal(empty.member, null);
  equal(empty.application, null);
  await request(
    'new-shipper',
    '/api/registration',
    'POST',
    { ...base, consent: false },
    400,
  );
  await request(
    'new-shipper',
    '/api/registration',
    'POST',
    { ...base, role: 'owner' },
    400,
  );
  await request('new-shipper', '/api/registration', 'POST', {
    ...base,
    userId: users.admin,
    email: 'forged@example.test',
    status: 'approved',
    partnerId: merchant,
  });
  const applied = await request('new-shipper', '/api/registration');
  equal(applied.application.email, 'new-shipper@example.test');
  equal(applied.application.userId, 'new-shipper');
  equal(applied.application.status, 'pending');
  equal(applied.application.partnerId, null);
  await request('new-shipper', '/api/workspace', 'GET', undefined, 403);
  await request('new-shipper', '/api/registration', 'POST', base, 409);
  await request('merchant', '/api/registrations', 'GET', undefined, 403);
  await request('driver', '/api/members', 'GET', undefined, 403);
  await request(
    'new-shipper',
    '/api/registrations/new-shipper',
    'PATCH',
    { approve: true, revision: applied.application.revision, hubId: hub },
    403,
  );
  await request(
    'admin',
    '/api/registrations/new-shipper',
    'PATCH',
    { approve: true, revision: 'wrong', hubId: hub },
    409,
  );
  await request(
    'admin',
    '/api/registrations/new-shipper',
    'PATCH',
    { approve: true, revision: applied.application.revision, hubId: 'missing' },
    400,
  );
  const rejection = {
    approve: false,
    revision: applied.application.revision,
    reason: '연락처 확인 필요',
  };
  await request(
    'admin',
    '/api/registrations/new-shipper',
    'PATCH',
    { ...rejection, reason: '' },
    400,
  );
  await request('admin', '/api/registrations/new-shipper', 'PATCH', rejection);
  equal(
    (await request('new-shipper', '/api/registration')).application.status,
    'rejected',
  );
  await request('new-shipper', '/api/registration', 'POST', {
    ...base,
    name: '수정 화주',
  });
  const revised = (await request('new-shipper', '/api/registration'))
    .application;
  equal(revised.name, '수정 화주');
  equal(revised.status, 'pending');
  const approve = { approve: true, revision: revised.revision, hubId: hub };
  const race = await Promise.all(
    [1, 2].map(async () => {
      const r = await mf.dispatchFetch(
        'https://test.local/api/registrations/new-shipper',
        {
          method: 'PATCH',
          headers: {
            'oai-authenticated-user-id': users.admin,
            'oai-authenticated-user-email': 'owner@example.test',
            'content-type': 'application/json',
          },
          body: JSON.stringify(approve),
        },
      );
      await r.text();
      return r.status;
    }),
  );
  equal(
    race.sort((a, b) => a - b),
    [200, 409],
  );
  const joined = await request('new-shipper', '/api/workspace');
  equal(joined.member.role, 'merchant');
  equal(joined.partners.length, 1);
  equal(joined.partners[0].name, base.company);
  equal(joined.partners[0].hubId, hub);
  equal(
    (
      await db
        .prepare('SELECT COUNT(*) n FROM partners WHERE name=?')
        .bind(base.company)
        .first()
    ).n,
    1,
  );
  await request('new-shipper', '/api/registration', 'POST', base, 409);
  await request(
    'new-driver',
    '/api/registration',
    'POST',
    { ...base, role: 'driver', company: '', vehicle: '' },
    400,
  );
  await request('new-driver', '/api/registration', 'POST', {
    ...base,
    role: 'driver',
    company: '',
    vehicle: '1톤 시험차량',
  });
  const driverApply = (await request('new-driver', '/api/registration'))
    .application;
  await request(
    'admin',
    '/api/registrations/new-driver',
    'PATCH',
    { approve: true, revision: driverApply.revision, partnerId: merchant },
    400,
  );
  await request('admin', '/api/registrations/new-driver', 'PATCH', {
    approve: true,
    revision: driverApply.revision,
    hubId: hub,
    capacity: 25,
  });
  const driverJoined = await request('new-driver', '/api/workspace');
  equal(driverJoined.member.role, 'driver');
  equal(driverJoined.partners[0].available, 0);
  equal(driverJoined.partners[0].capacity, 25);
  await request('new-manager', '/api/registration', 'POST', {
    ...base,
    role: 'admin',
    company: '관리팀',
  });
  const adminApply = (await request('new-manager', '/api/registration'))
    .application;
  await request('new-manager', '/api/members', 'GET', undefined, 403);
  await request(
    'admin',
    '/api/registrations/new-manager',
    'PATCH',
    { approve: true, revision: adminApply.revision },
    400,
  );
  await request('admin', '/api/registrations/new-manager', 'PATCH', {
    approve: true,
    revision: adminApply.revision,
    confirmAdmin: true,
  });
  equal((await request('new-manager', '/api/workspace')).member.role, 'admin');
  await request(
    'new-manager',
    '/api/directory/members',
    'POST',
    { id: 'new-manager', active: false },
    403,
  );
  await request('admin', '/api/directory/members', 'POST', {
    id: 'new-manager',
    active: false,
  });
  await request('new-manager', '/api/workspace', 'GET', undefined, 403);
  await request('admin', '/api/directory/members', 'POST', {
    id: 'new-shipper',
    active: false,
  });
  await request('new-shipper', '/api/workspace', 'GET', undefined, 403);
  await request('admin', '/api/directory/members', 'POST', {
    id: 'new-shipper',
    active: true,
  });
  await request('new-shipper', '/api/workspace');
  const directory = await request(
    'admin',
    '/api/members?role=merchant&q=' + encodeURIComponent('수정 화주'),
  );
  equal(directory.total, 1);
  equal(directory.members[0].partnerName, base.company);
  equal(directory.members[0].orderCount, 0);
  await request('new-colleague', '/api/registration', 'POST', base);
  const colleagueApply = (await request('new-colleague', '/api/registration'))
    .application;
  await request('admin', '/api/registrations/new-colleague', 'PATCH', {
    approve: true,
    revision: colleagueApply.revision,
    partnerId: merchant,
  });
  equal(
    (await request('new-colleague', '/api/workspace')).member.partnerId,
    merchant,
  );
  await request('new-invited', '/api/registration', 'POST', base);
  const invite = await request('admin', '/api/invites', 'POST', {
    partnerId: merchant,
  });
  await request('new-invited', '/api/invites', 'POST', {
    action: 'accept',
    token: invite.token,
  });
  equal(
    (await request('new-invited', '/api/registration')).application.status,
    'approved',
  );
  equal(
    (await request('admin', '/api/registrations?status=pending')).pending,
    0,
  );
  return checks;
}
