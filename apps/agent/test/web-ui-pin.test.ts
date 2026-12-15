import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTelegramButtonUrl } from '../src/common/helpers/is-telegram-button-url';
import { toInline } from '../src/telegram/services/telegram-bot/helpers/build-menu-keyboard';
import { webUiPinLinks } from '../src/web-ui/helpers/web-ui-pin-links';
import { webUiPinText } from '../src/web-ui/helpers/web-ui-pin-text';
import type { WebUiAddress } from '../src/web-ui/types/web-ui-snapshot.types';

test('Telegram URL buttons accept HTTP(S) addresses outside loopback', () => {
  for (const url of ['https://example.com', 'http://192.168.1.2:3000', 'https://127.example.com']) {
    assert.equal(isTelegramButtonUrl(url), true, url);
  }
  for (const url of [
    'http://LOCALHOST.:3000', 'https://127.255.255.254', 'http://127.1', 'http://[0:0:0:0:0:0:0:1]',
    'ftp://example.com', 'tg://resolve?domain=example', '/relative',
  ]) {
    assert.equal(isTelegramButtonUrl(url), false, url);
  }
});

const lan: WebUiAddress = {
  id: 'lan', entry: 'local', label: 'LAN & Wi-Fi', symbol: 'wifi',
  url: 'http://192.168.1.2:3000', up: true, note: '', version: '1.2.3',
};
const offline = { ...lan, label: 'Offline', url: null, up: false, note: 'No network' };
const loopback = { ...lan, label: 'Loopback', url: 'http://localhost:3000' };

test('pin links carry every available address in order, including text fallbacks', () => {
  assert.deepEqual(webUiPinLinks([lan, offline, loopback]), [
    { label: lan.label, url: lan.url },
    { label: loopback.label, url: loopback.url },
  ]);
});

test('pin text keeps versions, unavailable notes and loopback links', () => {
  const html = webUiPinText([lan, offline, loopback]);
  assert.match(html, /• <b>LAN &amp; Wi-Fi<\/b> · <code>1\.2\.3<\/code>/);
  assert.match(html, /• <b>Offline<\/b> — <i>No network<\/i>/);
  assert.match(html, /<a href="http:\/\/localhost:3000">localhost:3000<\/a>/);
  assert.ok(!html.includes(lan.url!));
});

test('a bot menu URL button opens the address directly', () => {
  const [link] = webUiPinLinks([lan]);
  assert.deepEqual(toInline('web-ui', '', link), { text: lan.label, url: lan.url });
});
