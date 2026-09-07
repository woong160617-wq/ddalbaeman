import { locales } from './locale-registry.js';
import { createTranslator } from './locale-engine.js';
const saved = document.cookie.match(/(?:^|;\s*)ddalbae-locale=([^;]*)/)?.[1];
let locale = Object.hasOwn(locales, saved) ? saved : 'ko';
let translator = createTranslator();
const loaded = new Map([['ko', {}]]);
async function load(code) {
  if (!loaded.has(code)) {
    const response = await fetch('/locales/' + code + '.json');
    if (!response.ok) throw Error('Language pack unavailable');
    loaded.set(code, await response.json());
  }
  return loaded.get(code);
}
let initialFailure = false;
try {
  translator = createTranslator(await load(locale));
} catch {
  initialFailure = true;
  locale = 'ko';
}
export const tr = (value, vars) => translator(value, vars);
export function installLanguage() {
  const nodes = [],
    walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    if (
      /[가-힣]/.test(n.textContent) &&
      !['SCRIPT', 'STYLE'].includes(n.parentElement.tagName)
    )
      nodes.push([n, n.textContent]);
  }
  const title = document.title.trim();
  const wrapper = document.createElement('div'),
    label = document.createElement('label'),
    select = document.createElement('select'),
    status = document.createElement('p');
  select.id = 'offline-language';
  label.htmlFor = select.id;
  status.setAttribute('role', 'status');
  for (const [code, info] of Object.entries(locales)) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = info.name;
    option.lang = info.tag;
    select.append(option);
  }
  wrapper.append(label, select, status);
  document.querySelector('main').prepend(wrapper);
  const update = () => {
    select.value = locale;
    label.textContent = locales[locale].label;
    document.documentElement.lang = locales[locale].tag;
    document.title = tr(title);
    for (const [node, value] of nodes) {
      const trimmed = value.trim().replace(/\s+/g, ' ');
      const translated = tr(trimmed);
      node.textContent = value.replace(/\S[\s\S]*\S|\S/, () => translated);
    }
  };
  select.onchange = async () => {
    const next = select.value;
    if (!Object.hasOwn(locales, next)) return;
    select.disabled = true;
    status.textContent = tr('언어팩을 불러오고 있습니다.');
    try {
      const messages = await load(next);
      locale = next;
      translator = createTranslator(messages);
      document.cookie =
        'ddalbae-locale=' + locale + '; Path=/; Max-Age=31536000; SameSite=Lax';
      status.textContent = '';
      update();
      window.dispatchEvent(new Event('localechange'));
    } catch {
      select.value = locale;
      status.textContent = tr(
        '언어팩을 불러오지 못했습니다. 연결을 확인하고 다시 선택하세요.',
      );
    } finally {
      select.disabled = false;
    }
  };
  update();
  if (initialFailure)
    status.textContent = tr(
      '언어팩을 불러오지 못했습니다. 연결을 확인하고 다시 선택하세요.',
    );
}
