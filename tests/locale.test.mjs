import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLanguage, translator } from '../adapters/shared/locale.js';
import messages from '../adapters/shared/en.js';
import background from '../adapters/shared/background-en.js';
import injected from '../adapters/shared/injected-en.js';

test('explicit language overrides the browser, Chinese variants use Simplified Chinese', () => {
  assert.equal(resolveLanguage('en', 'zh-CN'), 'en');
  assert.equal(resolveLanguage('zh-CN', 'en-US'), 'zh-CN');
  for (const locale of ['zh', 'zh-TW', 'zh_Hans', 'zh-Hant-HK']) assert.equal(resolveLanguage('auto', locale), 'zh-CN');
  for (const locale of ['en-US', 'fr', 'ja']) assert.equal(resolveLanguage('unsupported', locale), 'en');
});

test('switching language during startup wins over a stale read and leaves arguments intact', async () => {
  const { tr, watchLanguage } = translator(messages);
  let changed;
  const ready = watchLanguage({ i18n: { getUILanguage: () => 'zh-CN' }, storage: {
    local: { get: async () => ({ emaoLanguage: 'auto' }) }, onChanged: { addListener: fn => { changed = fn; } },
  } });
  changed({ emaoLanguage: { newValue: 'en' } }, 'local');
  await ready;
  assert.equal(tr('预览 {0}', '设置 $& {0}'), 'Preview 设置 $& {0}');
  assert.equal(tr('关闭|toggle'), 'Off');
  changed({ emaoLanguage: {} }, 'local');
  assert.equal(tr('关闭|toggle'), '关闭');
});

test('English catalogs preserve all substitution slots', () => {
  const slots = text => [...text.matchAll(/\{\d+\}/g)].map(m => m[0]).sort();
  for (const pack of [messages, background, injected]) for (const [key, value] of Object.entries(pack)) {
    assert.deepEqual(slots(value), slots(key), key);
    assert.doesNotMatch(value, /\p{Script=Han}/u);
  }
});
