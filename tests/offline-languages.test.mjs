import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { locales } from '../public/locale-registry.js';
test('offline language modules load local packs and preserve user text', async () => {
  for (const code of Object.keys(locales)) {
    globalThis.document = { cookie: 'ddalbae-locale=' + code };
    globalThis.fetch = async (url) => {
      if (typeof url !== 'string') throw Error('Expected a language pack URL');
      assert.equal(url, '/locales/' + code + '.json');
      return Response.json(JSON.parse(fs.readFileSync('public' + url, 'utf8')));
    };
    const { tr } = await import('../public/offline-i18n.js?language=' + code);
    const pack = JSON.parse(
      fs.readFileSync('public/locales/' + code + '.json', 'utf8'),
    );
    assert.equal(tr('기사'), pack['기사']);
    const userText = 'Москва 上海 가나다 {4}';
    assert.equal(tr(userText), userText);
    assert.ok(tr('{0} 금액', { 0: userText }).includes(userText));
  }
  globalThis.document = { cookie: 'ddalbae-locale=unsupported' };
  globalThis.fetch = async () => {
    throw Error('Unsupported language must not trigger a request');
  };
  const unknown = await import('../public/offline-i18n.js?invalid');
  assert.equal(unknown.tr('기사'), '기사');
  globalThis.document = { cookie: 'ddalbae-locale=en' };
  const failed = await import('../public/offline-i18n.js?failure');
  assert.equal(failed.tr('기사'), '기사');
});
test('offline cache contains all seven packs and never handles API requests or cross-origin files', async () => {
  const handlers = {},
    assets = [];
  const context = {
    URL,
    Response,
    self: {
      location: { origin: 'https://test.local' },
      addEventListener: (event, cb) => {
        handlers[event] = cb;
      },
      skipWaiting: async () => {},
    },
    caches: {
      open: async () => ({
        addAll: async (paths) => {
          assets.push(...paths);
        },
      }),
    },
  };
  vm.runInNewContext(
    fs.readFileSync('public/service-worker.js', 'utf8'),
    context,
  );
  let install = Promise.resolve();
  handlers.install({
    waitUntil: (p) => {
      install = p;
    },
  });
  await install;
  for (const code of Object.keys(locales))
    assert.ok(assets.includes('/locales/' + code + '.json'));
  assert.ok(assets.includes('/locale-engine.js'));
  for (const url of [
    'https://test.local/api/orders',
    'https://external.test/locales/en.json',
  ])
    handlers.fetch({
      request: { url, method: 'GET', mode: 'cors' },
      respondWith: () => {
        assert.fail(
          'Private or external response must not enter the generic offline cache',
        );
      },
    });
});
